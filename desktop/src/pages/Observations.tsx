import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Plus, Search, Eye, Clock, MapPin, Users } from "lucide-react";

import { api, ApiError } from "../lib/api";
import type { Observation } from "../lib/types";
import { Input } from "../components/ui/input";
import { Button } from "../components/ui/button";
import { useAppStore } from "../lib/store";

/**
 * Observations list. Newest first. Filters: free text, child.
 *
 * Observations are raw capture; the list is dense and functional. The
 * highlighted action is "new observation" because the common flow is
 * jot-and-save, not browse-and-edit.
 */
export function ObservationsPage() {
  const { authorName } = useAppStore();
  const [items, setItems] = useState<Observation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [childFilter, setChildFilter] = useState("");

  useEffect(() => {
    const t = setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const rows = await api.listObservations({
          author: authorName || undefined,
          q: query || undefined,
          child: childFilter || undefined,
        });
        setItems(rows);
      } catch (err) {
        setError(err instanceof ApiError ? err.detail ?? err.message : String(err));
      } finally {
        setLoading(false);
      }
    }, 150);
    return () => clearTimeout(t);
  }, [authorName, query, childFilter]);

  return (
    <div className="mx-auto w-full max-w-4xl px-6 py-8">
      <header className="flex items-start justify-between gap-4 mb-6">
        <div>
          <h1 className="font-serif text-2xl text-foreground">Observations</h1>
          <p className="text-sm text-muted-foreground mt-1 max-w-2xl">
            Quick capture of what you saw during the day. No framework tags,
            no analysis. When you're ready to think an observation through,
            promote it to a reflection in one click.
          </p>
        </div>
        <Link to="/observations/new">
          <Button className="gap-2 shrink-0">
            <Plus className="h-4 w-4" />
            New observation
          </Button>
        </Link>
      </header>

      <div className="flex flex-wrap items-center gap-2 mb-5">
        <div className="relative flex-1 min-w-48">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by body or setting..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="pl-9"
          />
        </div>
        <Input
          placeholder="Filter by child name..."
          value={childFilter}
          onChange={(e) => setChildFilter(e.target.value)}
          className="w-48"
        />
      </div>

      {error && (
        <div className="p-3 mb-4 rounded-md border border-low/40 bg-low/10 text-sm text-low">
          {error}
        </div>
      )}

      {loading && items.length === 0 ? (
        <div className="p-8 text-center text-sm text-muted-foreground">Loading...</div>
      ) : items.length === 0 ? (
        <EmptyState hasFilters={query.length > 0 || childFilter.length > 0} />
      ) : (
        <ul className="space-y-2">
          {items.map((o) => (
            <li key={o.id}>
              <ObservationRow observation={o} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ObservationRow({ observation: o }: { observation: Observation }) {
  const preview = o.body.length > 180 ? o.body.slice(0, 177) + "..." : o.body;
  return (
    <Link
      to={`/observations/${o.id}`}
      className="block rounded-lg border border-border p-4 hover:bg-accent/30 transition-colors"
    >
      <div className="flex items-start gap-3">
        <Eye className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1 flex-wrap">
            <span>{o.observed_on}</span>
            {o.setting && (
              <>
                <span>&middot;</span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3 w-3" />
                  {o.setting}
                </span>
              </>
            )}
            {typeof o.duration_minutes === "number" && (
              <>
                <span>&middot;</span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3 w-3" />
                  {o.duration_minutes} min
                </span>
              </>
            )}
            {o.children.length > 0 && (
              <>
                <span>&middot;</span>
                <span className="inline-flex items-center gap-1">
                  <Users className="h-3 w-3" />
                  {o.children.join(", ")}
                </span>
              </>
            )}
          </div>
          <div className="text-sm text-foreground whitespace-pre-wrap">{preview}</div>
        </div>
      </div>
    </Link>
  );
}

function EmptyState({ hasFilters }: { hasFilters: boolean }) {
  return (
    <div className="rounded-lg border border-dashed border-border p-10 text-center">
      <Eye className="h-10 w-10 mx-auto text-muted-foreground mb-3" />
      <div className="font-medium text-foreground">
        {hasFilters ? "Nothing matches those filters" : "No observations yet"}
      </div>
      <div className="text-sm text-muted-foreground mt-1 max-w-sm mx-auto">
        {hasFilters
          ? "Try clearing the filters or the search term."
          : "Start with a quick note on anything you noticed today. You can flesh it out, link children, or promote it to a reflection later."}
      </div>
      {!hasFilters && (
        <Link to="/observations/new">
          <Button className="mt-4 gap-2">
            <Plus className="h-4 w-4" />
            Capture your first observation
          </Button>
        </Link>
      )}
    </div>
  );
}
