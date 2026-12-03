import { useState } from "react";
import type { Citation } from "../lib/types";

/**
 * A citation collapses to a compact pill showing the reference and its
 * similarity score, and expands to reveal the retrieved chunk text. The
 * UI never has to make a second request to show source text; it was
 * returned with the answer.
 */
export function CitationCard({ citation, defaultOpen = false }: {
  citation: Citation;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const sim = Math.round(citation.similarity * 100);
  const hasContent = citation.content.length > 0;

  const simColour =
    sim >= 80
      ? "bg-high/15 text-high"
      : sim >= 65
        ? "bg-medium/15 text-medium"
        : sim === 0
          ? "bg-ink-100 dark:bg-ink-800 text-ink-500"
          : "bg-low/15 text-low";

  return (
    <div className="border border-ink-200 dark:border-ink-800 rounded-lg bg-ink-50 dark:bg-ink-900/40">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        disabled={!hasContent}
        className="w-full flex items-center gap-3 px-3 py-2 text-left disabled:cursor-not-allowed"
        aria-expanded={open}
      >
        <span className="font-serif text-sm font-medium text-ink-800 dark:text-ink-100 truncate">
          {citation.reference}
        </span>
        {citation.jurisdiction && (
          <span className="text-[10px] uppercase tracking-wide text-ink-500 dark:text-ink-400 px-1.5 py-0.5 border border-ink-200 dark:border-ink-800 rounded">
            {citation.jurisdiction}
          </span>
        )}
        <span className={`ml-auto text-xs px-2 py-0.5 rounded-full font-mono ${simColour}`}>
          {sim === 0 && !hasContent ? "no match" : `${sim}% match`}
        </span>
        {hasContent && (
          <span className="text-ink-400 dark:text-ink-500 w-5 text-right" aria-hidden>
            {open ? "–" : "+"}
          </span>
        )}
      </button>
      {open && hasContent && (
        <div className="px-3 pb-3">
          <pre className="text-xs font-mono whitespace-pre-wrap text-ink-700 dark:text-ink-300 leading-relaxed bg-white dark:bg-ink-950/50 p-3 rounded border border-ink-200 dark:border-ink-800 max-h-80 overflow-auto">
            {citation.content}
          </pre>
        </div>
      )}
    </div>
  );
}
