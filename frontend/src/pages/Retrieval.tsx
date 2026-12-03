import { useState } from "react";
import { api, ApiError } from "../lib/api";
import { JURISDICTIONS, type Jurisdiction, type RetrievalDebugResponse } from "../lib/types";
import { useAppStore } from "../lib/store";

/**
 * Retrieval debugger. Shows every candidate above k with its cosine
 * similarity and whether the floor would keep it. This is the first
 * screen anyone building on top of a RAG system actually wants, and
 * exposing it signals that the system's reasoning is inspectable rather
 * than hidden.
 */
export function RetrievalPage() {
  const { jurisdiction: storedJur } = useAppStore();
  const [text, setText] = useState("");
  const [jurisdiction, setJurisdiction] = useState<Jurisdiction | "ANY">(storedJur ?? "ANY");
  const [k, setK] = useState(12);
  const [floor, setFloor] = useState(0.55);
  const [result, setResult] = useState<RetrievalDebugResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const search = async () => {
    if (!text.trim() || loading) return;
    setLoading(true);
    setError(null);
    try {
      setResult(await api.retrievalDebug({
        text: text.trim(),
        jurisdiction: jurisdiction === "ANY" ? null : jurisdiction,
        k,
        min_similarity: floor,
      }));
    } catch (err) {
      setError(err instanceof ApiError ? err.detail ?? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6">
      <header className="space-y-1">
        <h1 className="font-serif text-3xl text-ink-900 dark:text-ink-50">Retrieval debugger</h1>
        <p className="text-sm text-ink-500 dark:text-ink-400">
          See which chunks the embedding query pulled back, how similar they
          were, and which would be dropped at the current floor. Tune the
          floor and k to feel where the signal ends.
        </p>
      </header>

      <form
        className="grid gap-3 sm:grid-cols-[1fr_auto_auto_auto_auto] items-end"
        onSubmit={(e) => { e.preventDefault(); search(); }}
      >
        <label className="flex flex-col gap-1 min-w-0">
          <span className="text-xs text-ink-500">Question</span>
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="ratio for under twos"
            className="px-3 py-2 rounded-md border border-ink-200 dark:border-ink-700 bg-white dark:bg-ink-900"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs text-ink-500">Jurisdiction</span>
          <select
            value={jurisdiction}
            onChange={(e) => setJurisdiction(e.target.value as Jurisdiction | "ANY")}
            className="px-3 py-2 rounded-md border border-ink-200 dark:border-ink-700 bg-white dark:bg-ink-900"
          >
            <option value="ANY">Any</option>
            {JURISDICTIONS.map((j) => (
              <option key={j.code} value={j.code}>{j.code}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs text-ink-500">k</span>
          <input
            type="number"
            min={1}
            max={30}
            value={k}
            onChange={(e) => setK(Math.max(1, Math.min(30, Number(e.target.value) || 12)))}
            className="w-16 px-2 py-2 rounded-md border border-ink-200 dark:border-ink-700 bg-white dark:bg-ink-900 tabular-nums"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs text-ink-500">Floor</span>
          <input
            type="number"
            min={0}
            max={1}
            step={0.05}
            value={floor}
            onChange={(e) => setFloor(Math.max(0, Math.min(1, Number(e.target.value) || 0)))}
            className="w-20 px-2 py-2 rounded-md border border-ink-200 dark:border-ink-700 bg-white dark:bg-ink-900 tabular-nums"
          />
        </label>
        <button
          type="submit"
          disabled={!text.trim() || loading}
          className="px-4 py-2 rounded-md bg-ink-800 dark:bg-ink-100 text-ink-50 dark:text-ink-900 text-sm disabled:opacity-40"
        >
          {loading ? "Searching…" : "Search"}
        </button>
      </form>

      {error && (
        <div role="alert" className="p-3 text-sm border border-low/40 bg-low/10 text-low rounded-lg">
          {error}
        </div>
      )}

      {result && (
        <section className="space-y-3">
          <div className="text-xs text-ink-500 dark:text-ink-400">
            {result.candidates.length} candidates ·{" "}
            {result.candidates.filter((c) => c.kept).length} would be kept
            · floor {result.floor.toFixed(2)}
          </div>
          <ol className="space-y-2">
            {result.candidates.map((c, i) => (
              <li
                key={`${c.reference}-${i}`}
                className={`p-3 rounded-lg border ${
                  c.kept
                    ? "border-high/30 bg-high/5"
                    : "border-ink-200 dark:border-ink-800 opacity-60"
                }`}
              >
                <div className="flex items-baseline gap-3 flex-wrap">
                  <span className="font-mono text-xs text-ink-500 w-6 text-right">{i + 1}.</span>
                  <span className="font-serif text-sm font-medium">{c.reference}</span>
                  {c.jurisdiction && (
                    <span className="text-[10px] uppercase tracking-wide px-1.5 py-0.5 border border-ink-200 dark:border-ink-700 rounded">
                      {c.jurisdiction}
                    </span>
                  )}
                  <SimilarityBar value={c.similarity} floor={result.floor} />
                  <span className="ml-auto text-xs font-mono text-ink-500 tabular-nums">
                    {c.similarity.toFixed(3)}
                  </span>
                </div>
                <details className="mt-2 text-xs text-ink-600 dark:text-ink-400">
                  <summary className="cursor-pointer">Content</summary>
                  <pre className="mt-2 whitespace-pre-wrap font-mono text-xs leading-relaxed p-3 bg-white dark:bg-ink-950/50 rounded border border-ink-200 dark:border-ink-800 max-h-60 overflow-auto">
                    {c.content}
                  </pre>
                </details>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}

function SimilarityBar({ value, floor }: { value: number; floor: number }) {
  const pct = Math.max(0, Math.min(1, value)) * 100;
  const floorPct = Math.max(0, Math.min(1, floor)) * 100;
  return (
    <div className="relative flex-1 min-w-24 h-2 rounded bg-ink-100 dark:bg-ink-800 overflow-hidden">
      <div
        className={`h-full ${value >= floor ? "bg-high" : "bg-ink-400 dark:bg-ink-600"}`}
        style={{ width: `${pct}%` }}
      />
      <div
        className="absolute inset-y-0 w-px bg-medium"
        style={{ left: `${floorPct}%` }}
        title={`Floor: ${floor.toFixed(2)}`}
      />
    </div>
  );
}
