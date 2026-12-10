import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Sparkles,
  Loader2,
  Search,
  ChevronDown,
  ChevronRight,
  X,
  ExternalLink,
  Info,
  Target,
} from "lucide-react";

import { api, ApiError } from "../lib/api";
import {
  QIP_QUALITY_AREAS,
  type QipSuggestion,
  type QipCoverageGap,
  type QipSuggestResponse,
} from "../lib/types";
import { Button } from "./ui/button";
import { useAppStore } from "../lib/store";

/**
 * Pattern-surfacing assist panel.
 *
 * Deliberate design choices:
 * - No scan on mount. Scanning uses a model call; it only happens when
 *   the educator asks for it, so the panel is silent until they click Scan.
 * - Recency slider defaults to 60 days. Users can widen or narrow in
 *   four steps (30 / 60 / 90 / 180) so the control reads as a choice
 *   between "last month" and "last six months" rather than a number entry.
 * - Reasons are quoted snippets with reflection ID links, not AI prose.
 *   The quote IS the reason.
 * - Coverage gaps are shown as a muted secondary section at the bottom,
 *   not as proposed goals. Finger-wagging would hurt uptake.
 * - Dismissal is per-suggestion with no undo in-session (reappears on
 *   next scan only if a different pattern surfaces).
 */

const RECENCY_OPTIONS = [30, 60, 90, 180] as const;

type Props = {
  /** Optional override. By default the panel scans reflections authored
   * by the name the educator set in the reflections flow (persisted in
   * the app store as authorName). */
  author?: string;
};

export function QipSuggestionsPanel({ author: authorOverride }: Props) {
  const { authorName } = useAppStore();
  const author = authorOverride ?? authorName;
  const [open, setOpen] = useState(false);
  const [recency, setRecency] = useState<number>(60);
  const [scanning, setScanning] = useState(false);
  const [result, setResult] = useState<QipSuggestResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dismissedLocally, setDismissedLocally] = useState<Set<string>>(
    new Set(),
  );

  const scan = async () => {
    if (!author) {
      setError(
        "Set your name in Reflections first so the assist knows which reflections to scan.",
      );
      return;
    }
    setScanning(true);
    setError(null);
    try {
      const resp = await api.suggestQipGoals({
        author,
        recency_days: recency,
      });
      setResult(resp);
      setDismissedLocally(new Set());
    } catch (err) {
      setError(err instanceof ApiError ? err.detail ?? err.message : String(err));
    } finally {
      setScanning(false);
    }
  };

  const handleDismiss = async (s: QipSuggestion) => {
    if (!author) return;
    // Optimistic: hide immediately, then write server-side so it stays dismissed
    setDismissedLocally((prev) => new Set(prev).add(s.fingerprint));
    try {
      await api.dismissQipSuggestion({
        fingerprint: s.fingerprint,
        author,
        suggestion_title: s.title,
        suggestion_qa: s.quality_area,
        suggestion_kind: s.kind,
        cited_reflection_ids: s.cited_reflection_ids,
      });
    } catch {
      // Silent: the local hide already happened; the suggestion will come
      // back on next scan if the server didn't record it, which is fine.
    }
  };

  const visibleSuggestions =
    result?.suggestions.filter((s) => !dismissedLocally.has(s.fingerprint)) ?? [];
  const hasScanned = result !== null;

  return (
    <section className="rounded-lg border border-border mb-6">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between p-4 text-left hover:bg-accent/30 transition-colors"
      >
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="h-4 w-4 text-foreground shrink-0" />
          <div className="min-w-0">
            <div className="font-medium text-foreground">Suggestions from your reflections</div>
            <div className="text-xs text-muted-foreground mt-0.5">
              {hasScanned
                ? `${visibleSuggestions.length} suggestion${visibleSuggestions.length === 1 ? "" : "s"} from ${result!.reflections_analyzed} reflection${result!.reflections_analyzed === 1 ? "" : "s"}`
                : "Scan recent reflections for candidate QIP goals. The assist suggests, you decide."}
            </div>
          </div>
        </div>
        {open ? (
          <ChevronDown className="h-4 w-4 text-muted-foreground shrink-0" />
        ) : (
          <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
        )}
      </button>

      {open && (
        <div className="px-4 pb-4 border-t border-border pt-4 space-y-4">
          <ScanControls
            recency={recency}
            onRecencyChange={setRecency}
            scanning={scanning}
            onScan={scan}
          />

          <EthicalBanner />

          {error && (
            <div className="p-3 rounded-md border border-low/40 bg-low/10 text-sm text-low">
              {error}
            </div>
          )}

          {scanning && !result && (
            <div className="p-8 text-center text-sm text-muted-foreground flex items-center justify-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              Reading your reflections...
            </div>
          )}

          {hasScanned && !scanning && (
            <>
              {visibleSuggestions.length === 0 ? (
                <EmptySuggestions
                  reflectionsAnalyzed={result!.reflections_analyzed}
                />
              ) : (
                <ul className="space-y-3">
                  {visibleSuggestions.map((s) => (
                    <li key={s.fingerprint}>
                      <SuggestionCard
                        suggestion={s}
                        onDismiss={() => handleDismiss(s)}
                      />
                    </li>
                  ))}
                </ul>
              )}

              {result!.coverage_gaps.length > 0 && (
                <CoverageGapsSection gaps={result!.coverage_gaps} />
              )}

              <WindowCaption
                windowStart={result!.window_start}
                windowEnd={result!.window_end}
                count={result!.reflections_analyzed}
              />
            </>
          )}
        </div>
      )}
    </section>
  );
}

function ScanControls({
  recency,
  onRecencyChange,
  scanning,
  onScan,
}: {
  recency: number;
  onRecencyChange: (v: number) => void;
  scanning: boolean;
  onScan: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="inline-flex rounded-md border border-border bg-background p-1">
        {RECENCY_OPTIONS.map((days) => (
          <button
            key={days}
            type="button"
            onClick={() => onRecencyChange(days)}
            disabled={scanning}
            className={`px-3 py-1 text-xs rounded transition-colors ${
              recency === days
                ? "bg-accent text-accent-foreground font-medium"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {days === 30
              ? "Last month"
              : days === 60
              ? "Last 2 months"
              : days === 90
              ? "Last 3 months"
              : "Last 6 months"}
          </button>
        ))}
      </div>
      <Button
        size="sm"
        onClick={onScan}
        disabled={scanning}
        className="gap-1.5"
      >
        {scanning ? (
          <>
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Scanning...
          </>
        ) : (
          <>
            <Search className="h-3.5 w-3.5" />
            Scan
          </>
        )}
      </Button>
    </div>
  );
}

function EthicalBanner() {
  return (
    <div className="text-xs text-muted-foreground flex items-start gap-1.5 pb-1">
      <Info className="h-3 w-3 mt-0.5 shrink-0" />
      <span>
        The assist suggests candidate goals and shows which reflections prompted
        each. It never writes the goal statement, strategies or success
        measure. Those stay your own words.
      </span>
    </div>
  );
}

function SuggestionCard({
  suggestion: s,
  onDismiss,
}: {
  suggestion: QipSuggestion;
  onDismiss: () => void;
}) {
  const navigate = useNavigate();
  const qa = QIP_QUALITY_AREAS.find((q) => q.id === s.quality_area);

  const useAsDraft = () => {
    navigate("/qip/new", {
      state: {
        prefill: {
          title: s.title,
          quality_area: s.quality_area,
          kind: s.kind,
        },
        fromSuggestion: {
          fingerprint: s.fingerprint,
          pattern_summary: s.pattern_summary,
          cited_reflection_ids: s.cited_reflection_ids,
          reasons: s.reasons,
          framework_tags: s.framework_tags,
        },
      },
    });
  };

  const KindIcon = s.kind === "strength" ? Sparkles : Target;

  return (
    <article className="rounded-lg border border-border p-4 space-y-3">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1">
            <KindIcon className="h-3.5 w-3.5" />
            <span className="capitalize">{s.kind}</span>
            <span>&middot;</span>
            <span>QA{s.quality_area}{qa ? ` ${qa.label}` : ""}</span>
          </div>
          <h3 className="font-medium text-foreground">{s.title}</h3>
          <p className="text-sm text-muted-foreground mt-1">{s.pattern_summary}</p>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="text-muted-foreground hover:text-low shrink-0"
          aria-label="Dismiss suggestion"
          title="Dismiss. Won't come back unless a different pattern surfaces."
        >
          <X className="h-4 w-4" />
        </button>
      </header>

      <div className="space-y-2">
        <div className="text-xs uppercase tracking-wide text-muted-foreground">
          Why
        </div>
        <ul className="space-y-1.5">
          {s.reasons.map((r, i) => (
            <li
              key={i}
              className="text-sm text-foreground pl-3 border-l-2 border-accent"
            >
              <div className="italic">"{r.quote}"</div>
              <a
                href={`/reflections/${r.reflection_id}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground mt-0.5"
                onClick={(e) => {
                  // Use the router inside the app window rather than tauri's new tab
                  e.preventDefault();
                  window.location.assign(`/reflections/${r.reflection_id}`);
                }}
              >
                Reflection #{r.reflection_id} &middot; {r.reflection_date}
                <ExternalLink className="h-3 w-3" />
              </a>
            </li>
          ))}
        </ul>
      </div>

      <div className="flex items-center justify-end">
        <Button size="sm" variant="ghost" onClick={useAsDraft}>
          Use as draft
        </Button>
      </div>
    </article>
  );
}

function EmptySuggestions({ reflectionsAnalyzed }: { reflectionsAnalyzed: number }) {
  if (reflectionsAnalyzed < 3) {
    return (
      <div className="rounded-md border border-dashed border-border p-6 text-center">
        <div className="text-sm text-foreground">
          Not enough reflections in the window to spot a pattern.
        </div>
        <div className="text-xs text-muted-foreground mt-1">
          Keep writing reflections. Three is the minimum for a credible pattern claim.
        </div>
      </div>
    );
  }
  return (
    <div className="rounded-md border border-dashed border-border p-6 text-center">
      <div className="text-sm text-foreground">
        No credible patterns surfaced this time.
      </div>
      <div className="text-xs text-muted-foreground mt-1">
        That's a legitimate result, not a failure. Try widening the window or
        scanning again after a few more reflections.
      </div>
    </div>
  );
}

function CoverageGapsSection({ gaps }: { gaps: QipCoverageGap[] }) {
  return (
    <div className="pt-3 border-t border-border/60">
      <div className="text-xs uppercase tracking-wide text-muted-foreground mb-2">
        Thin coverage
      </div>
      <div className="flex flex-wrap gap-1.5">
        {gaps.map((g) => {
          const qa = QIP_QUALITY_AREAS.find((q) => q.id === g.quality_area);
          return (
            <span
              key={g.quality_area}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-accent/30 text-xs text-muted-foreground"
              title={g.note}
            >
              QA{g.quality_area}
              {qa ? ` ${qa.label}` : ""}
              <span className="text-foreground/70">({g.reflection_count})</span>
            </span>
          );
        })}
      </div>
      <p className="text-xs text-muted-foreground mt-2">
        QAs with few or no reflections in the window. Not proposed goals, just
        awareness of where your current record is thin.
      </p>
    </div>
  );
}

function WindowCaption({
  windowStart,
  windowEnd,
  count,
}: {
  windowStart: string;
  windowEnd: string;
  count: number;
}) {
  return (
    <div className="text-xs text-muted-foreground pt-1">
      Scanned {count} reflection{count === 1 ? "" : "s"} between {windowStart} and {windowEnd}.
    </div>
  );
}
