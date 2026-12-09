import { useEffect, useMemo, useState } from "react";
import { api, ApiError } from "../lib/api";
import {
  JURISDICTIONS,
  type Jurisdiction,
  type RatioMode,
  type RatioResponse,
} from "../lib/types";
import { useAppStore } from "../lib/store";

/**
 * Ratio calculator. Pure calculation, no model call. A director on the
 * floor can get an answer in two taps rather than waiting on a sentence.
 *
 * Two modes under Regulation 123:
 * - Per-room (default, safe): each age band standalone, ceiled then
 *   summed. Matches dedicated age-grouped rooms.
 * - Service-wide: fractional educators summed, ceiled once. Only safe
 *   for genuine mixed-age settings (Reg 123(2)).
 */
export function RatioPage() {
  const { jurisdiction: storedJur } = useAppStore();
  const [jurisdiction, setJurisdiction] = useState<Jurisdiction>(storedJur ?? "NSW");
  const [mode, setMode] = useState<RatioMode>("per_room");
  const [under24, setUnder24] = useState(4);
  const [toddler, setToddler] = useState(0);
  const [preschool, setPreschool] = useState(0);
  const [result, setResult] = useState<RatioResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const payload = useMemo(() => ({
    under_24_months: under24,
    over_24_under_36_months: toddler,
    over_36_months_preschool_and_under: preschool,
    jurisdiction,
    mode,
  }), [under24, toddler, preschool, jurisdiction, mode]);

  useEffect(() => {
    const t = setTimeout(async () => {
      setError(null);
      try {
        setResult(await api.ratio(payload));
      } catch (err) {
        setError(err instanceof ApiError ? err.detail ?? err.message : String(err));
      }
    }, 150);
    return () => clearTimeout(t);
  }, [payload]);

  const alternateLabel = mode === "per_room" ? "service-wide" : "per-room";

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6">
      <header className="space-y-1">
        <h1 className="font-serif text-3xl text-ink-900 dark:text-ink-50">
          Ratio calculator
        </h1>
        <p className="text-sm text-ink-500 dark:text-ink-400">
          Educator-to-child ratios under Regulation 123 and the Chapter 7
          variations that apply in your jurisdiction.
        </p>
      </header>

      <div>
        <div className="text-xs uppercase tracking-wide text-ink-500 dark:text-ink-400 mb-2">
          Calculation
        </div>
        <div className="inline-flex rounded-lg border border-ink-200 dark:border-ink-700 bg-white dark:bg-ink-900 p-1">
          <ModeOption active={mode === "per_room"} onClick={() => setMode("per_room")} label="Per room" />
          <ModeOption active={mode === "service_wide"} onClick={() => setMode("service_wide")} label="Service-wide" />
        </div>
        <p className="mt-2 text-xs text-ink-500 dark:text-ink-400 max-w-xl">
          {mode === "per_room"
            ? "Each age band ceiled to a whole educator, then summed. Safer for services that staff rooms by age, because 0.4 of an educator cannot physically share two rooms."
            : "Fractional educators summed across bands then ceiled once. Permitted under Regulation 123(2) for genuine mixed-age settings where supervision is maintained at all times."}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-[1fr_auto] items-end">
        <label className="flex flex-col gap-1">
          <span className="text-xs uppercase tracking-wide text-ink-500">Jurisdiction</span>
          <select
            value={jurisdiction}
            onChange={(e) => setJurisdiction(e.target.value as Jurisdiction)}
            className="px-3 py-2 rounded-md border border-ink-200 dark:border-ink-700 bg-white dark:bg-ink-900"
          >
            {JURISDICTIONS.map((j) => (
              <option key={j.code} value={j.code}>{j.code} - {j.label}</option>
            ))}
          </select>
        </label>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Counter label="Birth to under 24 months" value={under24} onChange={setUnder24} />
        <Counter label="24 to under 36 months" value={toddler} onChange={setToddler} />
        <Counter label="36 months to preschool" value={preschool} onChange={setPreschool} />
      </div>

      {error && (
        <div role="alert" className="p-3 text-sm border border-low/40 bg-low/10 text-low rounded-lg">
          {error}
        </div>
      )}

      {result && (
        <section className="space-y-4 p-5 rounded-lg bg-ink-100 dark:bg-ink-800/50 border border-ink-200 dark:border-ink-700">
          <div className="flex items-start justify-between gap-6 flex-wrap">
            <div>
              <div className="text-xs uppercase tracking-wide text-ink-500 dark:text-ink-400">
                Minimum educators required
              </div>
              <div className="font-serif text-5xl sm:text-6xl text-ink-900 dark:text-ink-50 mt-1 tabular-nums">
                {result.educators_required}
              </div>
            </div>
            {result.alternate_mode_educators_required !== result.educators_required && (
              <div className="text-right">
                <div className="text-xs uppercase tracking-wide text-ink-500 dark:text-ink-400">
                  In {alternateLabel} mode
                </div>
                <div className="font-serif text-3xl text-ink-500 dark:text-ink-400 mt-1 tabular-nums">
                  {result.alternate_mode_educators_required}
                </div>
              </div>
            )}
          </div>

          {result.breakdown.length > 0 && (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-ink-500 dark:text-ink-400">
                  <th className="text-left font-normal pb-1">Band</th>
                  <th className="text-right font-normal pb-1">Children</th>
                  <th className="text-right font-normal pb-1">Ratio</th>
                  <th className="text-right font-normal pb-1">
                    {mode === "per_room" ? "Ceiled" : "Exact"}
                  </th>
                </tr>
              </thead>
              <tbody>
                {result.breakdown.map((row) => (
                  <tr key={row.label} className="border-t border-ink-200 dark:border-ink-700">
                    <td className="py-2 pr-2">
                      {row.label}
                      <div className="text-xs text-ink-500 dark:text-ink-400">{row.regulation}</div>
                    </td>
                    <td className="py-2 text-right tabular-nums">{row.children}</td>
                    <td className="py-2 text-right tabular-nums">{row.ratio}</td>
                    <td className="py-2 text-right tabular-nums">
                      {mode === "per_room"
                        ? Math.ceil(row.educators_required).toFixed(0)
                        : row.educators_required.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {result.notes.length > 0 && (
            <ul className="text-xs text-ink-600 dark:text-ink-300 space-y-1 list-disc pl-5">
              {result.notes.map((n, i) => <li key={i}>{n}</li>)}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

function ModeOption({ active, onClick, label }: {
  active: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`px-3 py-1.5 text-sm rounded transition-colors ${
        active
          ? "bg-ink-800 dark:bg-ink-100 text-ink-50 dark:text-ink-900"
          : "text-ink-600 dark:text-ink-400 hover:bg-ink-100 dark:hover:bg-ink-800"
      }`}
    >
      {label}
    </button>
  );
}

function Counter({ label, value, onChange }: {
  label: string;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className="p-3 rounded-lg border border-ink-200 dark:border-ink-700">
      <div className="text-xs text-ink-500 dark:text-ink-400 mb-2">{label}</div>
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onChange(Math.max(0, value - 1))}
          disabled={value === 0}
          className="w-9 h-9 rounded-full border border-ink-200 dark:border-ink-700 text-lg disabled:opacity-30 hover:bg-ink-100 dark:hover:bg-ink-800"
          aria-label={`Decrease ${label}`}
        >
          −
        </button>
        <input
          type="number"
          inputMode="numeric"
          min={0}
          max={200}
          value={value}
          onChange={(e) => onChange(Math.max(0, Math.min(200, Number(e.target.value) || 0)))}
          className="w-14 text-center text-2xl font-serif bg-transparent border-none focus:ring-0 p-0 tabular-nums"
          aria-label={label}
        />
        <button
          type="button"
          onClick={() => onChange(value + 1)}
          className="w-9 h-9 rounded-full border border-ink-200 dark:border-ink-700 text-lg hover:bg-ink-100 dark:hover:bg-ink-800"
          aria-label={`Increase ${label}`}
        >
          +
        </button>
      </div>
    </div>
  );
}
