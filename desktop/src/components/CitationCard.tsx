import { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { cn } from "../lib/utils";
import type { Citation } from "../lib/types";

/**
 * Collapsed to a compact row, expands to reveal the retrieved chunk text
 * in place. No round trip; the text came back with the answer.
 */
export function CitationCard({ citation }: { citation: Citation }) {
  const [open, setOpen] = useState(false);
  const sim = Math.round(citation.similarity * 100);
  const hasContent = citation.content.length > 0;

  const simColour =
    sim >= 80
      ? "bg-high/15 text-high"
      : sim >= 65
        ? "bg-medium/15 text-medium"
        : sim === 0
          ? "bg-muted text-muted-foreground"
          : "bg-low/15 text-low";

  return (
    <div className="rounded-md border border-border bg-card">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        disabled={!hasContent}
        className="flex w-full items-center gap-3 px-3 py-2 text-left disabled:cursor-not-allowed"
        aria-expanded={open}
      >
        {hasContent ? (
          open ? (
            <ChevronDown className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
          )
        ) : (
          <span className="w-3.5 shrink-0" />
        )}
        <span className="font-serif text-sm font-medium text-foreground truncate selectable">
          {citation.reference}
        </span>
        {citation.jurisdiction && (
          <span className="rounded border border-border px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-muted-foreground">
            {citation.jurisdiction}
          </span>
        )}
        <span
          className={cn("ml-auto rounded-full px-2 py-0.5 font-mono text-[11px]", simColour)}
        >
          {sim === 0 && !hasContent ? "no match" : `${sim}% match`}
        </span>
      </button>

      {open && hasContent && (
        <div className="px-3 pb-3">
          <pre className="max-h-80 overflow-auto rounded border border-border bg-background p-3 font-mono text-xs leading-relaxed text-foreground/80 selectable whitespace-pre-wrap">
            {citation.content}
          </pre>
        </div>
      )}
    </div>
  );
}
