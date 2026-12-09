import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Download, NotebookPen, Plus, Search, Users, User, Brain, X } from "lucide-react";

import { api, ApiError } from "../lib/api";
import type { Reflection, ReflectionKind } from "../lib/types";
import { Input } from "../components/ui/input";
import { Button } from "../components/ui/button";

/**
 * Reflections list.
 *
 * Primary interface for the journal. Shows the newest-reflected-on
 * entries first, with a search field and a kind filter. Each row
 * previews the body; clicking opens the detail/edit page.
 */
export function ReflectionsPage() {
  const [reflections, setReflections] = useState<Reflection[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [kindFilter, setKindFilter] = useState<ReflectionKind | "all">("all");
  const [query, setQuery] = useState("");
  const [childFilter, setChildFilter] = useState("");

  useEffect(() => {
    const t = setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const rows = await api.listReflections({
          kind: kindFilter === "all" ? undefined : kindFilter,
          q: query || undefined,
          child: childFilter || undefined,
        });
        setReflections(rows);
      } catch (err) {
        setError(err instanceof ApiError ? err.detail ?? err.message : String(err));
      } finally {
        setLoading(false);
      }
    }, 150);
    return () => clearTimeout(t);
  }, [kindFilter, query, childFilter]);

  // Child suggestions pulled from the first few reflections' children lists,
  // so a returning user can one-click filter by a name they've used before.
  const suggestedChildren = Array.from(
    new Set(reflections.flatMap((r) => r.children)),
  ).slice(0, 8);

  return (
    <div className="mx-auto w-full max-w-3xl px-6 py-8">
      <header className="flex items-center justify-between mb-6">
        <div>
          <h1 className="font-serif text-2xl text-foreground">Reflections</h1>
          <p className="text-sm text-muted-foreground mt-1">
            A journal of your pedagogical thinking. Low-friction entries that
            can grow into decisions and QIP goals.
          </p>
        </div>
        <Link to="/reflections/new">
          <Button className="gap-2">
            <Plus className="h-4 w-4" />
            New reflection
          </Button>
        </Link>
      </header>

      <div className="flex items-center gap-2 mb-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search title or body..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="pl-9"
          />
        </div>
        <KindFilter value={kindFilter} onChange={setKindFilter} />
      </div>

      <ChildFilterBar
        value={childFilter}
        onChange={setChildFilter}
        suggestions={suggestedChildren}
      />

      {error && (
        <div className="p-3 mb-4 rounded-md border border-low/40 bg-low/10 text-sm text-low">
          {error}
        </div>
      )}

      {loading && reflections.length === 0 ? (
        <div className="p-8 text-center text-sm text-muted-foreground">Loading...</div>
      ) : reflections.length === 0 ? (
        <EmptyState hasFilters={kindFilter !== "all" || query.length > 0} />
      ) : (
        <ul className="space-y-2">
          {reflections.map((r) => (
            <li key={r.id}>
              <ReflectionRow reflection={r} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ChildFilterBar({
  value,
  onChange,
  suggestions,
}: {
  value: string;
  onChange: (v: string) => void;
  suggestions: string[];
}) {
  // Suggestions that aren't the currently selected value, so the active
  // filter doesn't show up twice.
  const chips = suggestions.filter((s) => s.toLowerCase() !== value.toLowerCase());

  return (
    <div className="mb-4 flex flex-wrap items-center gap-2 rounded-md border border-dashed border-border bg-muted/20 px-3 py-2">
      <span className="text-xs text-muted-foreground">Child:</span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="all children"
        className="h-7 min-w-32 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange("")}
          className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-0.5"
        >
          <X className="h-3 w-3" />
          clear
        </button>
      )}
      {chips.length > 0 && !value && (
        <>
          <span className="text-xs text-muted-foreground">quick:</span>
          {chips.map((name) => (
            <button
              key={name}
              type="button"
              onClick={() => onChange(name)}
              className="rounded-full border border-border bg-background px-2 py-0.5 text-xs text-foreground hover:bg-accent"
            >
              {name}
            </button>
          ))}
        </>
      )}
      {value && (
        <a
          href={api.portfolioExportUrl(value)}
          target="_blank"
          rel="noreferrer"
          className="ml-auto inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-3 py-1 text-xs hover:bg-accent"
          title={`Export ${value}'s learning portfolio as PDF`}
        >
          <Download className="h-3 w-3" />
          Export {value}'s portfolio
        </a>
      )}
    </div>
  );
}

function KindFilter({
  value,
  onChange,
}: {
  value: ReflectionKind | "all";
  onChange: (v: ReflectionKind | "all") => void;
}) {
  const options: Array<{ v: ReflectionKind | "all"; label: string }> = [
    { v: "all", label: "All" },
    { v: "individual", label: "Individual" },
    { v: "team", label: "Team" },
    { v: "critical", label: "Critical" },
  ];
  return (
    <div className="inline-flex rounded-md border border-border bg-background p-1">
      {options.map((o) => (
        <button
          key={o.v}
          type="button"
          onClick={() => onChange(o.v)}
          className={`px-3 py-1 text-xs rounded transition-colors ${
            value === o.v
              ? "bg-accent text-accent-foreground font-medium"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function KindIcon({ kind }: { kind: ReflectionKind }) {
  const Icon = kind === "team" ? Users : kind === "critical" ? Brain : User;
  return <Icon className="h-3.5 w-3.5" />;
}

function ReflectionRow({ reflection: r }: { reflection: Reflection }) {
  const preview = r.title || r.body.split("\n")[0].slice(0, 120);
  const tagCount =
    r.nqs_quality_areas.length +
    r.nqs_elements.length +
    r.eylf_outcomes.length +
    r.mtop_outcomes.length +
    r.veyldf_outcomes.length;

  return (
    <Link
      to={`/reflections/${r.id}`}
      className="block rounded-lg border border-border p-4 hover:bg-accent/30 transition-colors"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1">
            <span>{formatDate(r.reflected_on)}</span>
            <span>&middot;</span>
            <span className="inline-flex items-center gap-1 capitalize">
              <KindIcon kind={r.kind} />
              {r.kind}
            </span>
            {r.mood && (
              <>
                <span>&middot;</span>
                <span className="italic">{r.mood}</span>
              </>
            )}
          </div>
          <div className="font-medium text-foreground truncate">{preview}</div>
          {!r.title && r.body.length > 120 && (
            <div className="text-xs text-muted-foreground mt-1 line-clamp-1">
              {r.body.slice(0, 180)}...
            </div>
          )}
        </div>
        <div className="text-right text-xs text-muted-foreground shrink-0">
          {r.children.length > 0 && (
            <div className="truncate max-w-32 text-foreground/80">
              {r.children.join(", ")}
            </div>
          )}
          {tagCount > 0 && <div>{tagCount} tag{tagCount === 1 ? "" : "s"}</div>}
          {r.jurisdiction && <div className="mt-0.5">{r.jurisdiction}</div>}
        </div>
      </div>
    </Link>
  );
}

function EmptyState({ hasFilters }: { hasFilters: boolean }) {
  return (
    <div className="rounded-lg border border-dashed border-border p-10 text-center">
      <NotebookPen className="h-10 w-10 mx-auto text-muted-foreground mb-3" />
      <div className="font-medium text-foreground">
        {hasFilters ? "No reflections match those filters" : "No reflections yet"}
      </div>
      <div className="text-sm text-muted-foreground mt-1 max-w-sm mx-auto">
        {hasFilters
          ? "Try clearing the filter or search term."
          : "A reflection can be as short as a sentence. You can tag it with frameworks later."}
      </div>
      {!hasFilters && (
        <Link to="/reflections/new">
          <Button className="mt-4 gap-2">
            <Plus className="h-4 w-4" />
            Write your first reflection
          </Button>
        </Link>
      )}
    </div>
  );
}

function formatDate(iso: string): string {
  // yyyy-mm-dd -> e.g. "9 Dec 2026"
  const [y, m, d] = iso.split("-").map(Number);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${d} ${months[(m || 1) - 1]} ${y}`;
}
