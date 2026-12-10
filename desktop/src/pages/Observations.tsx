import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { api, ApiError } from "../lib/api";
import type { Observation } from "../lib/types";
import { Input } from "../components/ui/input";
import { Button } from "../components/ui/button";
import { useAppStore } from "../lib/store";
import { PageShell } from "../components/PageShell";
import { EmptyState } from "../components/EmptyState";
import {
  AddIcon,
  ChildrenIcon,
  DurationIcon,
  ObservationIcon,
  SearchIcon,
  SettingIcon,
} from "../lib/icons";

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

  const hasFilters = query.length > 0 || childFilter.length > 0;

  return (
    <PageShell
      title="Observations"
      subtitle="Quick capture of what you saw. Promote to a reflection when you're ready to think it through."
      actions={
        <Link to="/observations/new">
          <Button className="gap-2">
            <AddIcon className="h-4 w-4" />
            New observation
          </Button>
        </Link>
      }
    >
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <div className="relative flex-1 min-w-48">
          <SearchIcon className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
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
        hasFilters ? (
          <EmptyState
            icon={ObservationIcon}
            title="Nothing matches those filters"
            message="Try clearing the search term or the child filter."
          />
        ) : (
          <EmptyState
            icon={ObservationIcon}
            title="No observations yet"
            message="Start with a short note on anything you noticed today. You can add children, flesh it out, or promote it to a reflection later."
            action={
              <Link to="/observations/new">
                <Button className="gap-2">
                  <AddIcon className="h-4 w-4" />
                  Capture your first observation
                </Button>
              </Link>
            }
          />
        )
      ) : (
        <ul className="space-y-1.5">
          {items.map((o) => (
            <li key={o.id}>
              <ObservationRow observation={o} />
            </li>
          ))}
        </ul>
      )}
    </PageShell>
  );
}

function ObservationRow({ observation: o }: { observation: Observation }) {
  const preview = o.body.length > 180 ? o.body.slice(0, 177) + "..." : o.body;
  return (
    <Link
      to={`/observations/${o.id}`}
      className="block rounded-md border border-border p-3 hover:bg-accent/30 transition-colors"
    >
      <div className="flex items-start gap-2.5">
        <ObservationIcon className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-0.5 flex-wrap">
            <span>{o.observed_on}</span>
            {o.setting && (
              <>
                <span>&middot;</span>
                <span className="inline-flex items-center gap-1">
                  <SettingIcon className="h-3 w-3" />
                  {o.setting}
                </span>
              </>
            )}
            {typeof o.duration_minutes === "number" && (
              <>
                <span>&middot;</span>
                <span className="inline-flex items-center gap-1">
                  <DurationIcon className="h-3 w-3" />
                  {o.duration_minutes} min
                </span>
              </>
            )}
            {o.children.length > 0 && (
              <>
                <span>&middot;</span>
                <span className="inline-flex items-center gap-1">
                  <ChildrenIcon className="h-3 w-3" />
                  {o.children.join(", ")}
                </span>
              </>
            )}
          </div>
          <div className="text-sm text-foreground whitespace-pre-wrap leading-snug">{preview}</div>
        </div>
      </div>
    </Link>
  );
}
