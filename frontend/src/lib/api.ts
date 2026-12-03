// Small fetch wrapper with a sane error shape and a streaming helper.
// No external HTTP client: fetch is enough, and keeping deps lean makes
// the bundle small and the code easier to read.

import type {
  ComplianceAnswer,
  Citation,
  EvalRun,
  EvalRunDetail,
  HealthResponse,
  Jurisdiction,
  Question,
  RatioRequest,
  RatioResponse,
  RetrievalDebugResponse,
  StatsResponse,
} from "./types";

const API_BASE =
  (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, "") ??
  "/api";

console.log("[api.ts] module loaded, API_BASE:", API_BASE);

export class ApiError extends Error {
  status: number;
  detail?: string;
  retryAfter?: number;

  constructor(message: string, status: number, detail?: string, retryAfter?: number) {
    super(message);
    this.status = status;
    this.detail = detail;
    this.retryAfter = retryAfter;
  }
}

async function request<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });

  if (!response.ok) {
    const text = await response.text();
    let detail = text;
    try {
      const parsed = JSON.parse(text);
      detail = parsed.detail ?? text;
    } catch {
      /* non-JSON error body */
    }
    const retryAfter = response.headers.get("retry-after");
    throw new ApiError(
      `${response.status} ${response.statusText}`,
      response.status,
      detail,
      retryAfter ? Number(retryAfter) : undefined,
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

export const api = {
  health: () => request<HealthResponse>("/health"),
  stats: () => request<StatsResponse>("/stats"),

  ask: (question: Question) =>
    request<ComplianceAnswer>("/ask", {
      method: "POST",
      body: JSON.stringify(question),
    }),

  ratio: (payload: RatioRequest) =>
    request<RatioResponse>("/ratio", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  retrievalDebug: (payload: {
    text: string;
    jurisdiction?: Jurisdiction | null;
    k?: number;
    min_similarity?: number;
  }) =>
    request<RetrievalDebugResponse>("/retrieval/debug", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  evalRuns: () => request<EvalRun[]>("/evals"),
  latestEvalRun: () => request<EvalRunDetail>("/evals/latest"),
};

// --- Streaming ---
//
// EventSource doesn't support POST, so we use fetch + a ReadableStream
// reader to parse the SSE frames by hand. Not much code, and the
// callback shape matches what the UI actually needs.

export type StreamEvent =
  | { type: "status"; stage: string }
  | { type: "citations"; citations: Citation[]; rewritten_query: string | null; jurisdiction: Jurisdiction | null }
  | { type: "answer"; delta: string }
  | { type: "complete"; answer: ComplianceAnswer }
  | { type: "error"; message: string };

export async function askStreaming(
  question: Question,
  onEvent: (event: StreamEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const response = await fetch(`${API_BASE}/ask/stream`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
    body: JSON.stringify(question),
    signal,
  });

  if (!response.ok || !response.body) {
    throw new ApiError(
      `${response.status} ${response.statusText}`,
      response.status,
      await response.text().catch(() => ""),
    );
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    // Normalise CRLF to LF so the separator search works regardless of
    // whether the server emitted \n\n or \r\n\r\n between events.
    buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");

    let separatorIndex = buffer.indexOf("\n\n");
    while (separatorIndex !== -1) {
      const frame = buffer.slice(0, separatorIndex);
      buffer = buffer.slice(separatorIndex + 2);

      let eventType = "message";
      const dataLines: string[] = [];
      for (const line of frame.split("\n")) {
        if (line.startsWith("event:")) {
          eventType = line.slice(6).trim();
        } else if (line.startsWith("data:")) {
          dataLines.push(line.slice(5).trimStart());
        }
      }
      if (dataLines.length > 0) {
        try {
          const data = JSON.parse(dataLines.join("\n"));
          dispatch(eventType, data, onEvent);
        } catch (err) {
          console.warn("failed to parse SSE frame", err, frame);
        }
      }

      separatorIndex = buffer.indexOf("\n\n");
    }
  }
}

function dispatch(
  eventType: string,
  data: Record<string, unknown>,
  onEvent: (event: StreamEvent) => void,
) {
  switch (eventType) {
    case "status":
      onEvent({ type: "status", stage: String(data.stage ?? "") });
      return;
    case "citations":
      onEvent({
        type: "citations",
        citations: (data.citations as Citation[]) ?? [],
        rewritten_query: (data.rewritten_query as string | null) ?? null,
        jurisdiction: (data.jurisdiction as Jurisdiction | null) ?? null,
      });
      return;
    case "answer":
      onEvent({ type: "answer", delta: String(data.delta ?? "") });
      return;
    case "complete":
      onEvent({ type: "complete", answer: data as unknown as ComplianceAnswer });
      return;
    case "error":
      onEvent({ type: "error", message: String(data.message ?? "unknown error") });
      return;
    default:
      console.warn("unknown SSE event", eventType, data);
  }
}
