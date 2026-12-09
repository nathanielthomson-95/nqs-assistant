import { useCallback, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Send, Loader2, StopCircle, Sparkles } from "lucide-react";
import { Textarea } from "../components/ui/textarea";
import { Button } from "../components/ui/button";
import { Kbd } from "../components/ui/kbd";
import { ConfidenceBadge } from "../components/ConfidenceBadge";
import { CitationCard } from "../components/CitationCard";
import { Separator } from "../components/ui/separator";
import { askStreaming, type StreamEvent } from "../lib/api";
import type { Citation, ComplianceAnswer, Jurisdiction } from "../lib/types";
import { useAppStore } from "../lib/store";

/**
 * The home screen.
 *
 * Single input on the floor of the main area. Streaming reveal: status,
 * then citations as soon as retrieval finishes, then the headline and
 * body as they arrive from the model.
 */
export function AskPage() {
  const { jurisdiction } = useAppStore();
  const [question, setQuestion] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [citations, setCitations] = useState<Citation[]>([]);
  const [streamText, setStreamText] = useState("");
  const [answer, setAnswer] = useState<ComplianceAnswer | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [inFlight, setInFlight] = useState(false);
  const [effectiveJurisdiction, setEffectiveJurisdiction] = useState<Jurisdiction | null>(
    jurisdiction,
  );
  const abortRef = useRef<AbortController | null>(null);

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
          { text: question.trim(), jurisdiction: jurisdiction ?? undefined },
          (event: StreamEvent) => {
            switch (event.type) {
              case "status":
                setStatus(event.stage);
                return;
              case "citations":
                setCitations(event.citations);
                setEffectiveJurisdiction(event.jurisdiction);
                return;
              case "answer":
                setStreamText((prev) => prev + event.delta);
                return;
              case "complete":
                setAnswer(event.answer);
                setStatus(null);
                return;
              case "error":
                setError(event.message);
                setStatus(null);
                return;
            }
          },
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
    [question, inFlight, jurisdiction],
  );

  const cancel = () => {
    abortRef.current?.abort();
    setInFlight(false);
    setStatus(null);
  };

  return (
    <div className="mx-auto w-full max-w-3xl px-6 py-8">
      {/* Header */}
      <div className="mb-6 flex items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl leading-tight text-foreground">Ask Precedent</h1>
          <p className="text-sm text-muted-foreground">
            Plain-language compliance and curriculum questions, cited to the
            Regulations, NQS and EYLF.
          </p>
        </div>
        {!jurisdiction && (
          <Link
            to="/settings"
            className="text-xs text-muted-foreground hover:text-foreground underline underline-offset-2"
          >
            Set your jurisdiction
          </Link>
        )}
      </div>

      {/* Input */}
      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="relative">
          <Textarea
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === "Enter") handleSubmit();
            }}
            rows={3}
            disabled={inFlight}
            placeholder="What is the educator to child ratio for children under two?"
            className="text-base pr-16"
          />
          <div className="absolute bottom-2 right-2 flex items-center gap-2">
            <Kbd>Ctrl ↵</Kbd>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="submit"
            disabled={!question.trim() || inFlight}
            variant="gum"
            size="sm"
          >
            {inFlight ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Thinking
              </>
            ) : (
              <>
                <Send className="h-3.5 w-3.5" />
                Ask
              </>
            )}
          </Button>
          {inFlight && (
            <Button type="button" variant="ghost" size="sm" onClick={cancel}>
              <StopCircle className="h-3.5 w-3.5" />
              Cancel
            </Button>
          )}
        </div>
      </form>

      {/* Suggestions when idle */}
      {!answer && !inFlight && !error && citations.length === 0 && (
        <div className="mt-10">
          <div className="mb-3 flex items-center gap-2 text-xs text-muted-foreground">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Try one of these</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {EXAMPLES.map((ex) => (
              <button
                key={ex}
                type="button"
                onClick={() => setQuestion(ex)}
                className="rounded-full border border-border bg-background px-3 py-1.5 text-xs text-foreground hover:bg-accent text-left"
              >
                {ex}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Progress and results */}
      {(status || citations.length > 0 || streamText || answer || error) && (
        <section className="mt-8 space-y-6" aria-live="polite">
          {status && !answer && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <span className="h-1.5 w-1.5 rounded-full bg-gum animate-pulse-dot" />
              {STATUS_LABELS[status] ?? status}
            </div>
          )}

          {citations.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-[11px] uppercase tracking-wider text-muted-foreground">
                <span>Sources</span>
                {effectiveJurisdiction && (
                  <span className="rounded border border-border bg-background px-1.5 py-0.5 font-medium normal-case tracking-normal text-foreground">
                    filtered for {effectiveJurisdiction}
                  </span>
                )}
              </div>
              <div className="grid gap-2">
                {citations.map((c, i) => (
                  <CitationCard key={`${c.reference}-${i}`} citation={c} />
                ))}
              </div>
            </div>
          )}

          {answer ? (
            <article className="space-y-3 selectable">
              <h2 className="font-serif text-2xl leading-snug text-foreground">
                {answer.headline}
              </h2>
              <div className="flex flex-wrap gap-2">
                <ConfidenceBadge level={answer.confidence} />
                {answer.jurisdiction && (
                  <span className="rounded-full border border-border px-2 py-0.5 text-[11px] text-muted-foreground">
                    Applies to {answer.jurisdiction}
                  </span>
                )}
              </div>
              <p className="text-base leading-relaxed text-foreground/90">{answer.answer}</p>
              {answer.caveat && (
                <>
                  <Separator />
                  <aside className="text-sm italic text-muted-foreground border-l-2 border-medium pl-3">
                    {answer.caveat}
                  </aside>
                </>
              )}
            </article>
          ) : streamText ? (
            <div className="text-base leading-relaxed text-foreground/90 selectable">
              {extractAnswer(streamText) || (
                <span className="text-muted-foreground">Writing the answer...</span>
              )}
              {inFlight && (
                <span className="ml-1 inline-block h-4 w-1 align-middle bg-gum animate-pulse-dot" />
              )}
            </div>
          ) : null}

          {error && (
            <div
              role="alert"
              className="rounded-md border border-low/40 bg-low/10 p-4 text-sm text-low"
            >
              {error}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

const EXAMPLES = [
  "What is the educator to child ratio for children under two?",
  "How quickly must I notify a serious incident?",
  "How much unencumbered indoor space does each child need?",
  "What qualifications must educators hold for first aid?",
  "How long must we keep an incident, injury, trauma or illness record?",
];

const STATUS_LABELS: Record<string, string> = {
  retrieving: "Finding the relevant regulations...",
  rewriting: "Rephrasing the question for better retrieval...",
  generating: "Writing the answer...",
};

/** Peek at the partial JSON mid-stream to show something readable. */
function extractAnswer(raw: string): string {
  const cleaned = raw.replace(/^```(?:json)?/, "").replace(/```$/, "");
  const answer = cleaned.match(/"answer"\s*:\s*"([^"]*)"?/);
  if (answer) return answer[1];
  const headline = cleaned.match(/"headline"\s*:\s*"([^"]*)"?/);
  if (headline) return headline[1];
  return "";
}
