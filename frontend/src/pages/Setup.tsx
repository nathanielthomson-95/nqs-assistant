import { useNavigate } from "react-router-dom";
import { JURISDICTIONS, type Jurisdiction } from "../lib/types";
import { useAppStore } from "../lib/store";

/**
 * One-time setup: pick your jurisdiction. Shown on first visit, and
 * reachable from the header pill to change it later. Kept short and
 * explicit about what the choice does.
 */
export function SetupPage() {
  const { jurisdiction, setJurisdiction } = useAppStore();
  const navigate = useNavigate();

  const pick = (j: Jurisdiction) => {
    setJurisdiction(j);
    navigate("/");
  };

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-8 sm:py-14">
      <h1 className="font-serif text-3xl sm:text-4xl mb-3 text-ink-900 dark:text-ink-50">
        Which state or territory?
      </h1>
      <p className="text-ink-600 dark:text-ink-300 mb-6 leading-relaxed">
        Ratios, qualifications and some notification timeframes differ between
        jurisdictions, because Chapter 7 of the National Regulations carries
        state-specific transitional provisions. Picking one tells the
        retriever which variations are in scope and which to ignore.
      </p>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        {JURISDICTIONS.map((j) => {
          const selected = jurisdiction === j.code;
          return (
            <button
              key={j.code}
              type="button"
              onClick={() => pick(j.code)}
              className={`p-3 rounded-lg border text-left transition-colors ${
                selected
                  ? "border-gum-500 bg-gum-500/10 text-ink-900 dark:text-ink-50"
                  : "border-ink-200 dark:border-ink-700 hover:border-ink-400 dark:hover:border-ink-500"
              }`}
              aria-pressed={selected}
            >
              <div className="font-serif text-lg">{j.code}</div>
              <div className="text-xs text-ink-500 dark:text-ink-400">{j.label}</div>
            </button>
          );
        })}
      </div>

      <div className="mt-8 text-sm text-ink-500 dark:text-ink-400">
        <p>You can change this any time from the header. Not setting one
        means answers draw only from the base regulations, which is often
        enough but may miss state-specific overrides.</p>
      </div>
    </div>
  );
}
