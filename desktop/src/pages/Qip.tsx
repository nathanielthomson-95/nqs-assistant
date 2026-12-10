import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Plus, Search, Target, Sparkles, CheckCircle2, CircleDashed, ArrowRight, Wand2 } from "lucide-react";

import { api, ApiError } from "../lib/api";
import {
  QIP_QUALITY_AREAS,
  isGoalComplete,
  type QipGoal,
  type QipKind,
  type QipStatus,
} from "../lib/types";
import { Input } from "../components/ui/input";
import { Button } from "../components/ui/button";
import { QipSuggestionsPanel } from "../components/QipSuggestionsPanel";

/**
 * QIP list. The headline is grouped by Quality Area because that's how
 * ACECQA assessors read it and how directors think about it. Filters
 * stack across kind, status and free text.
 */
const WIZARD_AUTOREDIRECT_KEY = "precedent.qipWizard.autoredirectDone";

export function QipPage() {
  const navigate = useNavigate();
  const [goals, setGoals] = useState<QipGoal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [kindFilter, setKindFilter] = useState<QipKind | "all">("all");
  const [statusFilter, setStatusFilter] = useState<QipStatus | "all">("all");
  const [query, setQuery] = useState("");

  // Auto-open the wizard the first time a user with no goals lands here.
  // Dismissed in session via sessionStorage so they can skip and look
  // around without being bounced to the wizard again.
  useEffect(() => {
    if (loading) return;
    const alreadyRedirected = sessionStorage.getItem(WIZARD_AUTOREDIRECT_KEY);
    if (!alreadyRedirected && goals.length === 0 && kindFilter === "all" && statusFilter === "all" && !query) {
      sessionStorage.setItem(WIZARD_AUTOREDIRECT_KEY, "1");
      navigate("/qip/wizard", { replace: false });
    }
  }, [loading, goals.length, kindFilter, statusFilter, query, navigate]);

  useEffect(() => {
    const t = setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const rows = await api.listQipGoals({
          kind: kindFilter === "all" ? undefined : kindFilter,
          status: statusFilter === "all" ? undefined : statusFilter,
          q: query || undefined,
        });
        setGoals(rows);
      } catch (err) {
        setError(err instanceof ApiError ? err.detail ?? err.message : String(err));
      } finally {
        setLoading(false);
      }
    }, 150);
    return () => clearTimeout(t);
  }, [kindFilter, statusFilter, query]);

  const grouped = QIP_QUALITY_AREAS.map((qa) => ({
    qa,
    goals: goals.filter((g) => g.quality_area === qa.id),
  })).filter((bucket) => bucket.goals.length > 0);

  return (
    <div className="mx-auto w-full max-w-4xl px-6 py-8">
      <header className="flex items-start justify-between gap-4 mb-6">
        <div>
          <h1 className="font-serif text-2xl text-foreground">Quality Improvement Plan</h1>
          <p className="text-sm text-muted-foreground mt-1 max-w-2xl">
            Celebrate your strengths and plan your improvements, one entry
            per goal. Grouped by Quality Area, the way an A&R assessor reads it.
            You don't need a goal in every QA, and you can add fields as you go.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Link to="/qip/wizard">
            <Button variant="ghost" className="gap-2">
              <Wand2 className="h-4 w-4" />
              Open wizard
            </Button>
          </Link>
          <Link to="/qip/new">
            <Button className="gap-2">
              <Plus className="h-4 w-4" />
              New entry
            </Button>
          </Link>
        </div>
      </header>

      <QipSuggestionsPanel />

      <div className="flex flex-wrap items-center gap-2 mb-5">
        <div className="relative flex-1 min-w-48">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by title or body..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="pl-9"
          />
        </div>
        <SegmentedFilter
          value={kindFilter}
          onChange={setKindFilter}
          options={[
            { v: "all", label: "All" },
            { v: "strength", label: "Strengths" },
            { v: "improvement", label: "Improvements" },
          ]}
        />
        <SegmentedFilter
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { v: "all", label: "Any status" },
            { v: "active", label: "Active" },
            { v: "proposed", label: "Proposed" },
            { v: "achieved", label: "Achieved" },
          ]}
        />
      </div>

      {error && (
        <div className="p-3 mb-4 rounded-md border border-low/40 bg-low/10 text-sm text-low">
          {error}
        </div>
      )}

      {loading && goals.length === 0 ? (
        <div className="p-8 text-center text-sm text-muted-foreground">Loading...</div>
      ) : goals.length === 0 ? (
        <EmptyState hasFilters={kindFilter !== "all" || statusFilter !== "all" || query.length > 0} />
      ) : (
        <div className="space-y-8">
          {grouped.map(({ qa, goals: bucket }) => (
            <section key={qa.id}>
              <h2 className="font-serif text-lg text-foreground mb-1">
                QA{qa.id} &middot; {qa.label}
              </h2>
              <div className="text-xs text-muted-foreground mb-2">
                {bucket.length} {bucket.length === 1 ? "entry" : "entries"}
              </div>
              <ul className="space-y-2">
                {bucket.map((g) => (
                  <li key={g.id}>
                    <GoalRow goal={g} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

function SegmentedFilter<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { v: T; label: string }[];
}) {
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

function GoalRow({ goal: g }: { goal: QipGoal }) {
  const KindIcon = g.kind === "strength" ? Sparkles : Target;
  const StatusIcon =
    g.status === "achieved" ? CheckCircle2 :
    g.status === "active" ? Target :
    g.status === "carried_forward" ? ArrowRight :
    CircleDashed;
  const complete = isGoalComplete(g);

  return (
    <Link
      to={`/qip/${g.id}`}
      className="block rounded-lg border border-border p-4 hover:bg-accent/30 transition-colors"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1">
            <span
              className={`inline-block w-2 h-2 rounded-full shrink-0 ${
                complete ? "bg-high" : "bg-low"
              }`}
              title={complete ? "Complete" : "Draft - body fields missing"}
              aria-label={complete ? "Complete" : "Draft"}
            />
            <KindIcon className="h-3.5 w-3.5" />
            <span className="capitalize">{g.kind}</span>
            <span>&middot;</span>
            <StatusIcon className="h-3.5 w-3.5" />
            <span className="capitalize">{g.status.replace(/_/g, " ")}</span>
            {g.timeframe_text && (
              <>
                <span>&middot;</span>
                <span>{g.timeframe_text}</span>
              </>
            )}
          </div>
          <div className="font-medium text-foreground truncate">{g.title}</div>
          {g.goal_statement && (
            <div className="text-xs text-muted-foreground mt-1 line-clamp-2">
              {g.goal_statement}
            </div>
          )}
        </div>
        <div className="text-right text-xs text-muted-foreground shrink-0 space-y-0.5">
          {g.exceeding_themes.length > 0 && (
            <div className="text-foreground/80">
              {g.exceeding_themes.length} Exceeding theme{g.exceeding_themes.length === 1 ? "" : "s"}
            </div>
          )}
          {g.progress_notes.length > 0 && (
            <div>{g.progress_notes.length} update{g.progress_notes.length === 1 ? "" : "s"}</div>
          )}
          {g.evidence.length > 0 && (
            <div>{g.evidence.length} evidence item{g.evidence.length === 1 ? "" : "s"}</div>
          )}
        </div>
      </div>
    </Link>
  );
}

function EmptyState({ hasFilters }: { hasFilters: boolean }) {
  return (
    <div className="rounded-lg border border-dashed border-border p-10 text-center">
      <Target className="h-10 w-10 mx-auto text-muted-foreground mb-3" />
      <div className="font-medium text-foreground">
        {hasFilters ? "Nothing matches those filters" : "No QIP entries yet"}
      </div>
      <div className="text-sm text-muted-foreground mt-1 max-w-sm mx-auto">
        {hasFilters
          ? "Try clearing the filters or the search term."
          : "An entry can be a strength you want to celebrate or an area you're working on. Start with just a title and QA; you can add the rest as you go."}
      </div>
      {!hasFilters && (
        <Link to="/qip/new">
          <Button className="mt-4 gap-2">
            <Plus className="h-4 w-4" />
            Add your first entry
          </Button>
        </Link>
      )}
    </div>
  );
}
