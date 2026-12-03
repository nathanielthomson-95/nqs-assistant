import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { askStreaming, type StreamEvent } from "../lib/api";
import type { Citation, ComplianceAnswer, Jurisdiction } from "../lib/types";
import { useAppStore } from "../lib/store";
import { ConfidenceBadge } from "../components/ConfidenceBadge";
import { CitationCard } from "../components/CitationCard";

/**
 * The main ask page.
 *
 * The flow is designed for a director on a phone, standing in a room:
 * big input, a one-tap send, a quick jurisdiction pill at the top, and
 * progressive reveal so the UI never looks frozen while the model works.
 *
 * SSE events arrive in this order: status(retrieving) -> citations ->
 * status(generating) -> answer(deltas) -> complete. The UI renders
 * citations as soon as they land so the reader can glance at them while
 * the body of the answer streams in.
 */
export function AskPage() {
  const { jurisdiction, rewriteByDefault } = useAppStore();
  const [question, setQuestion] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [citations, setCitations] = useState<Citation[]>([]);
  const [streamText, setStreamText] = useState("");
  const [answer, setAnswer] = useState<ComplianceAnswer | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [inFlight, setInFlight] = useState(false);
  const [rewrite, setRewrite] = useState(rewriteByDefault);
  const [effectiveJurisdiction, setEffectiveJurisdiction] = useState<Jurisdiction | null>(jurisdiction);
  const abortRef = useRef<AbortController | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => setEffectiveJurisdiction(jurisdiction), [jurisdiction]);

  const reset = () => {
    setStatus(null);
    setCitations([]);
    setStreamText("");
    setAnswer(null);
    setError(null);
  };

  const handleSubmit = useCallback(
    async (e?: React.FormEvent) => {
      e?.preventDefault();
      if (!question.trim() || inFlight) return;
      reset();
      setInFlight(true);
      abortRef.current = new AbortController();

      try {
        await askStreaming(
          {
            text: question.trim(),
            jurisdiction: jurisdiction ?? undefined,
            rewrite,
          },
          (event: StreamEvent) => handleEvent(event, {
            setStatus, setCitations, setStreamText, setAnswer, setError,
            setEffectiveJurisdiction,
          }),
          abortRef.current.signal,
        );
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          setError(err instanceof Error ? err.message : "Request failed.");
        }
      } finally {
        setInFlight(false);
      }
    },
    [question, inFlight, jurisdiction, rewrite],
  );

  const cancel = () => {
    abortRef.current?.abort();
    setInFlight(false);
    setStatus(null);
  };

  const example = (text: string) => {
    setQuestion(text);
    textareaRef.current?.focus();
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-10">
      {!jurisdiction && (
        <div className="mb-6 p-3 text-sm bg-gum-500/10 border border-gum-500/30 rounded-lg text-ink-800 dark:text-ink-200">
          No jurisdiction set. Answers will not apply Chapter 7 variations.{" "}
          <Link to="/setup" className="underline">
            Set one now
          </Link>
          .
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3">
        <label htmlFor="question" className="sr-only">
          Your compliance question
        </label>
        <div className="relative">
          <textarea
            id="question"
            ref={textareaRef}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === "Enter") handleSubmit();
            }}
            rows={3}
            placeholder="What is the ratio for children under two?"
            className="w-full px-4 py-3 text-base rounded-lg border border-ink-200 dark:border-ink-700 bg-white dark:bg-ink-900 placeholder-ink-400 focus:border-gum-500 focus:ring-0 resize-none"
            disabled={inFlight}
          />
          <div className="absolute bottom-2 right-2 text-[10px] text-ink-400">
            ⌘/Ctrl + ↵
          </div>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <button
            type="submit"
            disabled={!question.trim() || inFlight}
            className="px-4 py-2 rounded-lg bg-ink-800 dark:bg-ink-100 text-ink-50 dark:text-ink-900 text-sm font-medium disabled:opacity-40 disabled:cursor-not-allowed hover:bg-ink-900 dark:hover:bg-white"
          >
            {inFlight ? "Thinking…" : "Ask"}
          </button>
          {inFlight && (
            <button
              type="button"
              onClick={cancel}
              className="px-3 py-2 rounded-lg text-sm text-ink-600 dark:text-ink-300 hover:bg-ink-100 dark:hover:bg-ink-800"
            >
              Cancel
            </button>
          )}
          <label className="ml-auto flex items-center gap-2 text-xs text-ink-500 dark:text-ink-400 cursor-pointer">
            <input
              type="checkbox"
              checked={rewrite}
              onChange={(e) => setRewrite(e.target.checked)}
              className="rounded border-ink-300"
            />
            Expand the query first
            <span
              className="w-4 h-4 rounded-full border border-ink-300 dark:border-ink-600 text-[10px] grid place-items-center cursor-help"
              title="Uses one extra model call to rephrase the question in the regulations' vocabulary before retrieval. Helps on plain-language wording."
              aria-label="More information"
            >
              ?
            </span>
          </label>
        </div>
      </form>

      {!answer && !inFlight && !error && (
        <div className="mt-8">
          <p className="text-sm text-ink-500 dark:text-ink-400 mb-3">Try one of these:</p>
          <div className="flex flex-wrap gap-2">
            {EXAMPLES.map((ex) => (
              <button
                key={ex}
                type="button"
                onClick={() => example(ex)}
                className="text-xs px-3 py-1.5 rounded-full border border-ink-200 dark:border-ink-700 hover:bg-ink-100 dark:hover:bg-ink-800 text-left"
              >
                {ex}
              </button>
            ))}
          </div>
        </div>
      )}

      {(status || streamText || citations.length > 0 || answer || error) && (
        <section
          className="mt-8 space-y-6"
          aria-live="polite"
          aria-atomic="false"
        >
          {status && !answer && (
            <div className="flex items-center gap-2 text-sm text-ink-500 dark:text-ink-400">
              <span className="w-1.5 h-1.5 rounded-full bg-gum-500 pulse-dot" />
              {STATUS_LABELS[status] ?? status}
            </div>
          )}

          {citations.length > 0 && (
            <div className="space-y-2">
              <h2 className="text-xs uppercase tracking-wide text-ink-500 dark:text-ink-400">
                Sources
                {effectiveJurisdiction && (
                  <span className="ml-2 px-1.5 py-0.5 rounded bg-ink-100 dark:bg-ink-800 text-ink-600 dark:text-ink-300 font-medium normal-case tracking-normal">
                    filtered for {effectiveJurisdiction}
                  </span>
                )}
              </h2>
              <div className="grid gap-2">
                {citations.map((c, i) => (
                  <CitationCard key={`${c.reference}-${i}`} citation={c} defaultOpen={i === 0 && citations.length === 1} />
                ))}
              </div>
            </div>
          )}

          <AnswerBlock
            streamText={streamText}
            answer={answer}
            inFlight={inFlight}
          />

          {error && (
            <div role="alert" className="p-4 rounded-lg border border-low/40 bg-low/10 text-low text-sm">
              {error}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

const EXAMPLES = [
  "What is the ratio for children under two?",
  "How much unencumbered indoor space does a child need?",
  "Do I need to notify a serious incident, and how quickly?",
  "What qualifications must educators hold for first aid?",
  "How long must we keep an incident record?",
];

const STATUS_LABELS: Record<string, string> = {
  retrieving: "Finding the relevant regulations…",
  rewriting: "Rephrasing the question for better retrieval…",
  generating: "Writing the answer…",
};

// --- Streaming event dispatcher ---

interface Handlers {
  setStatus: (s: string | null) => void;
  setCitations: (c: Citation[]) => void;
  setStreamText: (updater: (prev: string) => string) => void;
  setAnswer: (a: ComplianceAnswer | null) => void;
  setError: (e: string | null) => void;
  setEffectiveJurisdiction: (j: Jurisdiction | null) => void;
}

function handleEvent(event: StreamEvent, h: Handlers) {
  switch (event.type) {
    case "status":
      h.setStatus(event.stage);
      return;
    case "citations":
      h.setCitations(event.citations);
      h.setEffectiveJurisdiction(event.jurisdiction);
      return;
    case "answer":
      h.setStreamText((prev) => prev + event.delta);
      return;
    case "complete":
      h.setAnswer(event.answer);
      h.setStatus(null);
      return;
    case "error":
      h.setError(event.message);
      h.setStatus(null);
      return;
  }
}

// --- Rendered answer block ---

function AnswerBlock({
  streamText,
  answer,
  inFlight,
}: {
  streamText: string;
  answer: ComplianceAnswer | null;
  inFlight: boolean;
}) {
  if (answer) {
    return (
      <article className="space-y-3">
        <h1 className="font-serif text-2xl sm:text-3xl leading-snug text-ink-900 dark:text-ink-50">
          {answer.headline}
        </h1>
        <div className="flex gap-2">
          <ConfidenceBadge level={answer.confidence} />
          {answer.jurisdiction && (
            <span className="text-xs px-2 py-0.5 rounded-full border border-ink-200 dark:border-ink-700 text-ink-600 dark:text-ink-300">
              Applies to {answer.jurisdiction}
            </span>
          )}
        </div>
        <p className="text-base sm:text-lg text-ink-800 dark:text-ink-200 leading-relaxed prose-reading">
          {answer.answer}
        </p>
        {answer.caveat && (
          <aside className="text-sm text-ink-600 dark:text-ink-400 border-l-2 border-medium pl-3 italic">
            {answer.caveat}
          </aside>
        )}
      </article>
    );
  }

  if (streamText) {
    // While streaming we don't yet have the structured fields; just show
    // the raw text as it arrives. The JSON fences are hidden so the
    // reader sees the content taking shape, not the wire format.
    const visible = extractAnswerFromStream(streamText);
    return (
      <div className="text-base sm:text-lg text-ink-800 dark:text-ink-200 leading-relaxed prose-reading">
        {visible || <span className="text-ink-400">…</span>}
        {inFlight && <span className="inline-block w-2 h-5 ml-1 bg-gum-500 align-text-bottom pulse-dot" />}
      </div>
    );
  }

  return null;
}

/** Peek at the partial JSON mid-stream to show whatever's readable.
 * The model returns `{"headline": "...", "answer": "..."}`. We pull out
 * the answer field if it's started, else the headline, else nothing. */
function extractAnswerFromStream(raw: string): string {
  const cleaned = raw.replace(/^```(?:json)?/, "").replace(/```$/, "");
  const answerMatch = cleaned.match(/"answer"\s*:\s*"([^"]*)"?/);
  if (answerMatch) return answerMatch[1];
  const headlineMatch = cleaned.match(/"headline"\s*:\s*"([^"]*)"?/);
  if (headlineMatch) return headlineMatch[1];
  return "";
}
