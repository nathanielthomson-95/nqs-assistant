import { useEffect, useState } from "react";
import { api, ApiError } from "../lib/api";
import type { EvalRun, EvalRunDetail } from "../lib/types";

/**
 * Eval dashboard.
 *
 * Shows the recorded run history as a sparkline and the latest run's per-
 * case detail. The point of showing this on the live app is to say: the
 * numbers in the README are not static claims, they are the output of a
 * suite you can inspect.
 */
export function EvalsPage() {
  const [runs, setRuns] = useState<EvalRun[] | null>(null);
  const [latest, setLatest] = useState<EvalRunDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        setRuns(await api.evalRuns());
        try {
          setLatest(await api.latestEvalRun());
        } catch (err) {
          if (!(err instanceof ApiError) || err.status !== 404) throw err;
        }
      } catch (err) {
        setError(err instanceof ApiError ? err.detail ?? err.message : String(err));
      }
    })();
  }, []);

  if (error) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10">
        <div role="alert" className="p-3 text-sm border border-low/40 bg-low/10 text-low rounded-lg">
          {error}
        </div>
      </div>
    );
  }

  if (!runs) {
    return <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 text-ink-500">Loading…</div>;
  }

  const latestRun = runs[0];
  const points = [...runs].reverse(); // oldest first for a left-to-right sparkline

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-8">
      <header className="space-y-1">
        <h1 className="font-serif text-3xl text-ink-900 dark:text-ink-50">Evaluation</h1>
        <p className="text-sm text-ink-500 dark:text-ink-400">
          Every change to retrieval is scored against a fixed question set
          with expected answers verified against the source PDF, not the
          system's own output. The suite is now saturated; harder cases
          are deferred.
        </p>
      </header>

      {runs.length === 0 ? (
        <div className="p-5 rounded-lg border border-ink-200 dark:border-ink-800 text-sm text-ink-500 dark:text-ink-400">
          No eval runs recorded yet. Run <code className="font-mono">python -m evals.run</code>{" "}
          with <code className="font-mono">--record</code> to populate this view.
        </div>
      ) : (
        <>
          <section className="p-5 rounded-lg border border-ink-200 dark:border-ink-800 bg-ink-50 dark:bg-ink-900/40">
            <div className="flex items-baseline gap-4 flex-wrap">
              <div>
                <div className="text-xs uppercase tracking-wide text-ink-500">Latest</div>
                <div className="font-serif text-5xl text-ink-900 dark:text-ink-50">
                  {latestRun.passed}
                  <span className="text-ink-400">/{latestRun.total}</span>
                </div>
                <div className="text-sm text-ink-500 dark:text-ink-400 mt-1">
                  {new Date(latestRun.ran_at).toLocaleString()} · {(latestRun.pass_rate * 100).toFixed(0)}%
                </div>
              </div>
              <div className="ml-auto">
                <Sparkline runs={points} />
              </div>
            </div>
          </section>

          {latest && (
            <section className="space-y-2">
              <h2 className="text-xs uppercase tracking-wide text-ink-500">Per-case detail</h2>
              <ul className="space-y-1">
                {latest.cases.map((c, i) => (
                  <li
                    key={i}
                    className={`p-2 rounded border text-sm ${
                      c.passed
                        ? "border-high/20 bg-high/5"
                        : "border-low/30 bg-low/5"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <span className={c.passed ? "text-high" : "text-low"} aria-hidden>
                        {c.passed ? "✓" : "✗"}
                      </span>
                      <span className="flex-1">{c.question}</span>
                      <span className="text-xs text-ink-500 font-mono">{c.detail}</span>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}

function Sparkline({ runs }: { runs: EvalRun[] }) {
  if (runs.length < 2) return null;
  const width = 180;
  const height = 48;
  const padding = 4;
  const w = width - padding * 2;
  const h = height - padding * 2;
  const points = runs.map((r, i) => {
    const x = padding + (runs.length === 1 ? w / 2 : (i / (runs.length - 1)) * w);
    const y = padding + (1 - r.pass_rate) * h;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={`Trend of pass rates across ${runs.length} runs`}
    >
      <polyline
        points={points}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="text-gum-500"
      />
      <line
        x1={padding} x2={width - padding}
        y1={padding} y2={padding}
        stroke="currentColor" strokeDasharray="2 3"
        className="text-ink-300 dark:text-ink-700"
      />
    </svg>
  );
}
