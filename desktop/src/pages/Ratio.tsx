import { useEffect, useMemo, useState } from "react";
import { Minus, Plus, Home, Building2 } from "lucide-react";
import { api, ApiError } from "../lib/api";
import {
  JURISDICTIONS,
  type Jurisdiction,
  type RatioMode,
  type RatioResponse,
} from "../lib/types";
import { useAppStore } from "../lib/store";
import { Button } from "../components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../components/ui/select";
import { cn } from "../lib/utils";

/**
 * Ratio calculator. Pure calculation, no model call.
 *
 * Two modes under Regulation 123:
 * - Per-room (default, safe): each age band standalone, ceiled, summed.
 *   Matches how most centres physically staff rooms.
 * - Service-wide: shared educators across bands, ceiled once. Only safe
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

  const payload = useMemo(
    () => ({
      under_24_months: under24,
      over_24_under_36_months: toddler,
      over_36_months_preschool_and_under: preschool,
      jurisdiction,
      mode,
    }),
    [under24, toddler, preschool, jurisdiction, mode],
  );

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

  const alternateMode: RatioMode = mode === "per_room" ? "service_wide" : "per_room";

  return (
    <div className="mx-auto w-full max-w-3xl px-6 py-8 space-y-6">
      <div>
        <h1 className="font-serif text-2xl text-foreground">Ratio calculator</h1>
        <p className="text-sm text-muted-foreground">
          Educator-to-child ratios under Regulation 123 and the Chapter 7
          variations that apply in your jurisdiction.
        </p>
      </div>

      {/* Mode toggle */}
      <div>
        <div className="mb-2 text-[11px] uppercase tracking-wider text-muted-foreground">
          Calculation
        </div>
        <div className="inline-flex rounded-md border border-border bg-card p-1">
          <ModeOption
            active={mode === "per_room"}
            onClick={() => setMode("per_room")}
            icon={Home}
            label="Per room"
          />
          <ModeOption
            active={mode === "service_wide"}
            onClick={() => setMode("service_wide")}
            icon={Building2}
            label="Service-wide"
          />
        </div>
        <p className="mt-2 text-xs text-muted-foreground max-w-xl">
          {mode === "per_room" ? (
            <>
              Each age band ceiled to a whole educator, then summed. Safer for
              services that staff rooms by age, because 0.4 of an educator cannot
              physically share two rooms.
            </>
          ) : (
            <>
              Fractional educators summed across bands then ceiled once.
              Permitted under Regulation 123(2) for genuine mixed-age settings
              where supervision is maintained at all times.
            </>
          )}
        </p>
      </div>

      {/* Jurisdiction */}
      <div className="flex items-end gap-4">
        <label className="flex flex-col gap-1 w-56">
          <span className="text-[11px] uppercase tracking-wider text-muted-foreground">
            Jurisdiction
          </span>
          <Select
            value={jurisdiction}
            onValueChange={(v) => setJurisdiction(v as Jurisdiction)}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {JURISDICTIONS.map((j) => (
                <SelectItem key={j.code} value={j.code}>
                  {j.code} &mdash; {j.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </label>
      </div>

      {/* Counters */}
      <div className="grid gap-3 sm:grid-cols-3">
        <Counter
          label="Birth to under 24 months"
          value={under24}
          onChange={setUnder24}
        />
        <Counter
          label="24 to under 36 months"
          value={toddler}
          onChange={setToddler}
        />
        <Counter
          label="36 months to preschool"
          value={preschool}
          onChange={setPreschool}
        />
      </div>

      {error && (
        <div role="alert" className="rounded-md border border-low/40 bg-low/10 p-3 text-sm text-low">
          {error}
        </div>
      )}

      {result && (
        <section className="rounded-lg border border-border bg-card p-6 space-y-5">
          <div className="flex items-start justify-between gap-6">
            <div>
              <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
                Minimum educators required
              </div>
              <div className="mt-1 font-serif text-6xl text-foreground tabular-nums">
                {result.educators_required}
              </div>
            </div>
            {result.alternate_mode_educators_required !== result.educators_required && (
              <div className="text-right">
                <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
                  In {alternateMode === "per_room" ? "per-room" : "service-wide"} mode
                </div>
                <div className="mt-1 font-serif text-3xl text-muted-foreground tabular-nums">
                  {result.alternate_mode_educators_required}
                </div>
              </div>
            )}
          </div>

          {result.breakdown.length > 0 && (
            <table className="w-full text-sm">
              <thead className="text-muted-foreground">
                <tr>
                  <th className="pb-1 text-left font-normal">Band</th>
                  <th className="pb-1 text-right font-normal">Children</th>
                  <th className="pb-1 text-right font-normal">Ratio</th>
                  <th className="pb-1 text-right font-normal">
                    {mode === "per_room" ? "Ceiled" : "Exact"}
                  </th>
                </tr>
              </thead>
              <tbody>
                {result.breakdown.map((row) => (
                  <tr key={row.label} className="border-t border-border">
                    <td className="py-2 pr-2">
                      <div className="text-foreground">{row.label}</div>
                      <div className="text-xs text-muted-foreground">{row.regulation}</div>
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
            <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">
              {result.notes.map((n, i) => (
                <li key={i}>{n}</li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

function ModeOption({
  active,
  onClick,
  icon: Icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ComponentType<{ className?: string }>;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-2 rounded px-3 py-1.5 text-sm transition-colors",
        active
          ? "bg-primary text-primary-foreground"
          : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
      )}
    >
      <Icon className="h-3.5 w-3.5" />
      {label}
    </button>
  );
}

function Counter({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className="rounded-md border border-border bg-card p-3">
      <div className="mb-2 text-xs text-muted-foreground">{label}</div>
      <div className="flex items-center justify-between gap-2">
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={() => onChange(Math.max(0, value - 1))}
          disabled={value === 0}
          aria-label={`Decrease ${label}`}
        >
          <Minus className="h-4 w-4" />
        </Button>
        <input
          type="number"
          inputMode="numeric"
          min={0}
          max={200}
          value={value}
          onChange={(e) =>
            onChange(Math.max(0, Math.min(200, Number(e.target.value) || 0)))
          }
          className="w-14 bg-transparent text-center font-serif text-2xl tabular-nums focus:outline-none"
          aria-label={label}
        />
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={() => onChange(value + 1)}
          aria-label={`Increase ${label}`}
        >
          <Plus className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
