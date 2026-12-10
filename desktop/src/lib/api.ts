/**
 * API client for Precedent.
 *
 * In this v1 shell the desktop app points at the live Fly API. When the
 * local backend lands (Phase 2+) we'll swap the base URL to the bundled
 * sidecar via a Tauri command and the rest of this file won't need to change.
 */

import type {
  ChunksBulkRequest,
  ChunksBulkResponse,
  Citation,
  ComplianceAnswer,
  ContentManifest,
  ContentVersion,
  Frameworks,
  HealthResponse,
  Jurisdiction,
  Question,
  RatioRequest,
  RatioResponse,
  Reflection,
  ReflectionAssistResult,
  ReflectionCreate,
  ReflectionKind,
  ReflectionUpdate,
  Observation,
  ObservationCreate,
  ObservationPromoteRequest,
  ObservationUpdate,
  QipDismissSuggestion,
  QipGoal,
  QipGoalCreate,
  QipGoalUpdate,
  QipKind,
  QipQualityArea,
  QipStatus,
  QipSuggestRequest,
  QipSuggestResponse,
} from "./types";

const DEFAULT_API_BASE = "https://nqs-api.fly.dev";

export function apiBase(): string {
  // Allow override via a window global the Tauri side can inject, falls
  // back to the shipping Fly API.
  const override = (window as unknown as { __PRECEDENT_API__?: string }).__PRECEDENT_API__;
  return (override ?? DEFAULT_API_BASE).replace(/\/$/, "");
}

export class ApiError extends Error {
  status: number;
  detail?: string;
  constructor(message: string, status: number, detail?: string) {
    super(message);
    this.status = status;
    this.detail = detail;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${apiBase()}${path}`, {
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
    throw new ApiError(`${response.status} ${response.statusText}`, response.status, detail);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export const api = {
  health: () => request<HealthResponse>("/health"),
  ask: (payload: Question) =>
    request<ComplianceAnswer>("/ask", { method: "POST", body: JSON.stringify(payload) }),
  ratio: (payload: RatioRequest) =>
    request<RatioResponse>("/ratio", { method: "POST", body: JSON.stringify(payload) }),

  contentVersion: () => request<ContentVersion>("/content/version"),
  contentManifest: () => request<ContentManifest>("/content/manifest"),
  contentChunks: (payload: ChunksBulkRequest) =>
    request<ChunksBulkResponse>("/content/chunks", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  frameworks: () => request<Frameworks>("/frameworks"),

  listReflections: (params: {
    limit?: number;
    offset?: number;
    kind?: ReflectionKind;
    jurisdiction?: Jurisdiction;
    author?: string;
    q?: string;
    child?: string;
  } = {}) => {
    const search = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && v !== "") search.set(k, String(v));
    }
    const qs = search.toString();
    return request<Reflection[]>(`/reflections${qs ? `?${qs}` : ""}`);
  },
  getReflection: (id: number) => request<Reflection>(`/reflections/${id}`),
  createReflection: (payload: ReflectionCreate) =>
    request<Reflection>("/reflections", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateReflection: (id: number, payload: ReflectionUpdate) =>
    request<Reflection>(`/reflections/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteReflection: (id: number) =>
    request<void>(`/reflections/${id}`, { method: "DELETE" }),

  assistReflection: (payload: { body: string; title?: string | null }) =>
    request<ReflectionAssistResult>("/reflections/assist", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  /** URL for the single-reflection PDF export. Use as an <a href> so the
   * webview triggers a download / opens in the system PDF viewer. */
  reflectionExportUrl: (id: number) => `${apiBase()}/reflections/${id}/export`,

  /** URL for a per-child portfolio PDF. */
  portfolioExportUrl: (child: string) =>
    `${apiBase()}/reflections/export/portfolio?child=${encodeURIComponent(child)}`,

  // --- QIP ---
  listQipGoals: (params: {
    quality_area?: QipQualityArea;
    kind?: QipKind;
    status?: QipStatus;
    centre_id?: number;
    author?: string;
    q?: string;
    limit?: number;
    offset?: number;
  } = {}) => {
    const search = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && v !== "") search.set(k, String(v));
    }
    const qs = search.toString();
    return request<QipGoal[]>(`/qip/goals${qs ? `?${qs}` : ""}`);
  },
  getQipGoal: (id: number) => request<QipGoal>(`/qip/goals/${id}`),
  createQipGoal: (payload: QipGoalCreate) =>
    request<QipGoal>("/qip/goals", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateQipGoal: (id: number, payload: QipGoalUpdate) =>
    request<QipGoal>(`/qip/goals/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteQipGoal: (id: number) =>
    request<void>(`/qip/goals/${id}`, { method: "DELETE" }),

  suggestQipGoals: (payload: QipSuggestRequest) =>
    request<QipSuggestResponse>("/qip/suggest", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  dismissQipSuggestion: (payload: QipDismissSuggestion) =>
    request<void>("/qip/suggestions/dismiss", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // --- Observations ---
  listObservations: (params: {
    author?: string;
    centre_id?: number;
    child?: string;
    q?: string;
    limit?: number;
    offset?: number;
  } = {}) => {
    const search = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && v !== "") search.set(k, String(v));
    }
    const qs = search.toString();
    return request<Observation[]>(`/observations${qs ? `?${qs}` : ""}`);
  },
  getObservation: (id: number) => request<Observation>(`/observations/${id}`),
  createObservation: (payload: ObservationCreate) =>
    request<Observation>("/observations", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateObservation: (id: number, payload: ObservationUpdate) =>
    request<Observation>(`/observations/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteObservation: (id: number) =>
    request<void>(`/observations/${id}`, { method: "DELETE" }),
  promoteObservation: (id: number, payload: ObservationPromoteRequest = {}) =>
    request<import("./types").Reflection>(`/observations/${id}/promote`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
};

// --- Streaming ---
//
// Server-sent events for /ask/stream. EventSource doesn't support POST, so
// we do fetch + ReadableStream and parse SSE frames by hand. Same pattern
// as the web client. Normalises CRLF to LF before looking for the
// event separator, otherwise the parser hangs on Windows-origin servers.

export type StreamEvent =
  | { type: "status"; stage: string }
  | {
      type: "citations";
      citations: Citation[];
      rewritten_query: string | null;
      jurisdiction: Jurisdiction | null;
    }
  | { type: "answer"; delta: string }
  | { type: "complete"; answer: ComplianceAnswer }
  | { type: "error"; message: string };

export async function askStreaming(
  payload: Question,
  onEvent: (event: StreamEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const response = await fetch(`${apiBase()}/ask/stream`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
    body: JSON.stringify(payload),
    signal,
  });
  if (!response.ok || !response.body) {
    const text = await response.text().catch(() => "");
    throw new ApiError(`${response.status} ${response.statusText}`, response.status, text);
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");
    let separator = buffer.indexOf("\n\n");
    while (separator !== -1) {
      const frame = buffer.slice(0, separator);
      buffer = buffer.slice(separator + 2);
      let eventType = "message";
      const dataLines: string[] = [];
      for (const line of frame.split("\n")) {
        if (line.startsWith("event:")) eventType = line.slice(6).trim();
        else if (line.startsWith("data:")) dataLines.push(line.slice(5).trimStart());
      }
      if (dataLines.length > 0) {
        try {
          const data = JSON.parse(dataLines.join("\n"));
          dispatch(eventType, data, onEvent);
        } catch (err) {
          console.warn("failed to parse SSE frame", err, frame);
        }
      }
      separator = buffer.indexOf("\n\n");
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
  }
}
