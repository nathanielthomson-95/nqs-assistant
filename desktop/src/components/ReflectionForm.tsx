import { useEffect, useState } from "react";
import { Sparkles, Loader2, Plus, X, ChevronDown, ChevronRight } from "lucide-react";

import { api, ApiError } from "../lib/api";
import { useAppStore } from "../lib/store";
import { JURISDICTIONS, type Frameworks, type FrameworkItem, type Jurisdiction, type Reflection, type ReflectionAssistResult, type ReflectionAttachment, type ReflectionCreate, type ReflectionKind } from "../lib/types";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Textarea } from "./ui/textarea";

/**
 * The reflection form.
 *
 * Shared between /reflections/new (create) and /reflections/:id (edit).
 * All framework tags are toggleable chips sourced from the /frameworks
 * endpoint; NQS Elements open in a collapsible panel because there are
 * 40 of them and most reflections touch 0-2.
 *
 * "Suggest links" calls POST /reflections/assist with the current body
 * and title. Returned suggestions appear in-line with "Add" buttons so
 * the educator stays in control: nothing is auto-applied.
 */
export interface ReflectionFormProps {
  initial: ReflectionCreate | Reflection;
  onSubmit: (payload: ReflectionCreate) => void;
  submitLabel: React.ReactNode;
  submitDisabled?: boolean;
}

export function ReflectionForm({
  initial,
  onSubmit,
  submitLabel,
  submitDisabled,
}: ReflectionFormProps) {
  const { authorName, setAuthorName } = useAppStore();

  // State mirrors ReflectionCreate shape so we can submit as-is.
  const [title, setTitle] = useState(initial.title ?? "");
  const [body, setBody] = useState(initial.body ?? "");
  const [kind, setKind] = useState<ReflectionKind>(initial.kind ?? "individual");
  const [author, setAuthor] = useState(initial.author ?? authorName ?? "");
  const [jurisdiction, setJurisdiction] = useState<Jurisdiction | null>(
    initial.jurisdiction ?? null,
  );
  const [reflectedOn, setReflectedOn] = useState(
    initial.reflected_on ?? today(),
  );
  const [mood, setMood] = useState(initial.mood ?? "");
  const [tagsText, setTagsText] = useState((initial.tags ?? []).join(", "));
  const [children, setChildren] = useState<string[]>(initial.children ?? []);
  const [nqsQAs, setNqsQAs] = useState<Set<string>>(new Set(initial.nqs_quality_areas ?? []));
  const [nqsElements, setNqsElements] = useState<Set<string>>(new Set(initial.nqs_elements ?? []));
  const [eylf, setEylf] = useState<Set<string>>(new Set(initial.eylf_outcomes ?? []));
  const [mtop, setMtop] = useState<Set<string>>(new Set(initial.mtop_outcomes ?? []));
  const [veyldf, setVeyldf] = useState<Set<string>>(new Set(initial.veyldf_outcomes ?? []));
  const [attachments, setAttachments] = useState<ReflectionAttachment[]>(
    initial.attachments ?? [],
  );

  const [frameworks, setFrameworks] = useState<Frameworks | null>(null);
  const [frameworksError, setFrameworksError] = useState<string | null>(null);
  const [elementsOpen, setElementsOpen] = useState(false);

  // Assist state
  const [assisting, setAssisting] = useState(false);
  const [assistResult, setAssistResult] = useState<ReflectionAssistResult | null>(null);
  const [assistError, setAssistError] = useState<string | null>(null);

  useEffect(() => {
    api
      .frameworks()
      .then(setFrameworks)
      .catch((err) =>
        setFrameworksError(
          err instanceof ApiError ? err.detail ?? err.message : String(err),
        ),
      );
  }, []);

  // Persist the author name once it's typed, so next time it pre-fills.
  useEffect(() => {
    if (author && author !== authorName) {
      setAuthorName(author);
    }
  }, [author, authorName, setAuthorName]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const payload: ReflectionCreate = {
      title: title.trim() || null,
      body: body.trim(),
      kind,
      author: author.trim(),
      jurisdiction,
      reflected_on: reflectedOn,
      mood: mood.trim() || null,
      tags: tagsText
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
      children,
      nqs_quality_areas: Array.from(nqsQAs),
      nqs_elements: Array.from(nqsElements),
      eylf_outcomes: Array.from(eylf),
      mtop_outcomes: Array.from(mtop),
      veyldf_outcomes: Array.from(veyldf),
      attachments,
      is_private: true,
    };
    onSubmit(payload);
  };

  const onSuggest = async () => {
    if (body.trim().length < 20) {
      setAssistError("Write a bit more first (at least 20 characters) and I'll suggest tags.");
      return;
    }
    setAssisting(true);
    setAssistError(null);
    try {
      const result = await api.assistReflection({
        body: body.trim(),
        title: title.trim() || null,
      });
      setAssistResult(result);
    } catch (err) {
      setAssistError(
        err instanceof ApiError ? err.detail ?? err.message : String(err),
      );
    } finally {
      setAssisting(false);
    }
  };

  const applyAllSuggestions = () => {
    if (!assistResult) return;
    if (assistResult.suggested_kind) setKind(assistResult.suggested_kind);
    setNqsQAs((s) => withMany(s, assistResult.nqs_quality_areas.map((x) => x.id)));
    setNqsElements((s) => withMany(s, assistResult.nqs_elements.map((x) => x.id)));
    setEylf((s) => withMany(s, assistResult.eylf_outcomes.map((x) => x.id)));
    setMtop((s) => withMany(s, assistResult.mtop_outcomes.map((x) => x.id)));
    setVeyldf((s) => withMany(s, assistResult.veyldf_outcomes.map((x) => x.id)));
    setAssistResult(null);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div>
        <Label>Title (optional)</Label>
        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="A short heading, or leave blank"
        />
      </div>

      <div>
        <Label>Reflection</Label>
        <Textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="What did you notice? What surprised you? What might change?"
          className="min-h-48 leading-relaxed"
          required
        />
        <div className="flex items-center justify-between mt-2">
          <p className="text-xs text-muted-foreground">
            Precedent will not write your reflection for you. It can only
            suggest tags based on what you wrote.
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onSuggest}
            disabled={assisting || body.trim().length < 20}
            className="gap-2"
          >
            {assisting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            {assisting ? "Thinking..." : "Suggest links"}
          </Button>
        </div>
        {assistError && (
          <div className="mt-2 text-xs text-low">{assistError}</div>
        )}
      </div>

      {assistResult && (
        <AssistPanel
          result={assistResult}
          onApplyAll={applyAllSuggestions}
          onDismiss={() => setAssistResult(null)}
          onAddQA={(id) => setNqsQAs((s) => withOne(s, id))}
          onAddElement={(id) => setNqsElements((s) => withOne(s, id))}
          onAddEylf={(id) => setEylf((s) => withOne(s, id))}
          onAddMtop={(id) => setMtop((s) => withOne(s, id))}
          onAddVeyldf={(id) => setVeyldf((s) => withOne(s, id))}
          onApplyKind={(k) => setKind(k)}
        />
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <Label>Date</Label>
          <Input
            type="date"
            value={reflectedOn ?? ""}
            onChange={(e) => setReflectedOn(e.target.value)}
          />
        </div>
        <div>
          <Label>Kind</Label>
          <KindSelect value={kind} onChange={setKind} />
        </div>
        <div>
          <Label>Mood (optional)</Label>
          <Input
            value={mood}
            onChange={(e) => setMood(e.target.value)}
            placeholder="curious, uncertain, hopeful..."
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label>Your name</Label>
          <Input
            value={author}
            onChange={(e) => setAuthor(e.target.value)}
            required
            placeholder="e.g. Nathan T."
          />
        </div>
        <div>
          <Label>Jurisdiction (optional)</Label>
          <JurisdictionSelect
            value={jurisdiction}
            onChange={setJurisdiction}
          />
        </div>
      </div>

      {frameworksError ? (
        <div className="text-xs text-low">
          Could not load framework tags: {frameworksError}
        </div>
      ) : frameworks ? (
        <section className="space-y-5">
          <ChipGroup
            label="NQS Quality Areas"
            items={frameworks.nqs_quality_areas}
            selected={nqsQAs}
            onToggle={(id) => setNqsQAs((s) => toggle(s, id))}
          />

          <div>
            <button
              type="button"
              onClick={() => setElementsOpen((o) => !o)}
              className="flex items-center gap-1 text-xs uppercase tracking-wider text-muted-foreground hover:text-foreground"
            >
              {elementsOpen ? (
                <ChevronDown className="h-3 w-3" />
              ) : (
                <ChevronRight className="h-3 w-3" />
              )}
              NQS Elements ({nqsElements.size} selected)
            </button>
            {elementsOpen && (
              <div className="mt-2">
                <ChipGroup
                  label=""
                  items={frameworks.nqs_elements}
                  selected={nqsElements}
                  onToggle={(id) => setNqsElements((s) => toggle(s, id))}
                  compact
                />
              </div>
            )}
          </div>

          <ChipGroup
            label="EYLF Outcomes"
            items={frameworks.eylf_outcomes}
            selected={eylf}
            onToggle={(id) => setEylf((s) => toggle(s, id))}
          />
          <ChipGroup
            label="MTOP Outcomes (school age care)"
            items={frameworks.mtop_outcomes}
            selected={mtop}
            onToggle={(id) => setMtop((s) => toggle(s, id))}
          />
          <ChipGroup
            label="VEYLDF Outcomes (Victoria)"
            items={frameworks.veyldf_outcomes}
            selected={veyldf}
            onToggle={(id) => setVeyldf((s) => toggle(s, id))}
          />
        </section>
      ) : (
        <div className="text-xs text-muted-foreground">Loading frameworks...</div>
      )}

      <ChildrenInput value={children} onChange={setChildren} />

      <div>
        <Label>Free-form tags (comma-separated)</Label>
        <Input
          value={tagsText}
          onChange={(e) => setTagsText(e.target.value)}
          placeholder="transitions, under-3s, nap-time"
        />
      </div>

      <AttachmentsSection value={attachments} onChange={setAttachments} />

      <div className="pt-2">
        <Button type="submit" disabled={submitDisabled} className="w-full sm:w-auto">
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}

// --- Sub-components ---

function Label({ children }: { children: React.ReactNode }) {
  return <div className="text-xs uppercase tracking-wider text-muted-foreground mb-1.5">{children}</div>;
}

function KindSelect({
  value,
  onChange,
}: {
  value: ReflectionKind;
  onChange: (v: ReflectionKind) => void;
}) {
  const options: Array<{ v: ReflectionKind; label: string }> = [
    { v: "individual", label: "Individual" },
    { v: "team", label: "Team" },
    { v: "critical", label: "Critical" },
  ];
  return (
    <div className="inline-flex w-full rounded-md border border-border bg-background p-1">
      {options.map((o) => (
        <button
          key={o.v}
          type="button"
          onClick={() => onChange(o.v)}
          className={`flex-1 px-2 py-1 text-sm rounded transition-colors ${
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

function JurisdictionSelect({
  value,
  onChange,
}: {
  value: Jurisdiction | null;
  onChange: (v: Jurisdiction | null) => void;
}) {
  return (
    <select
      value={value ?? ""}
      onChange={(e) => onChange((e.target.value || null) as Jurisdiction | null)}
      className="w-full h-9 rounded-md border border-border bg-background px-3 text-sm"
    >
      <option value="">Not set</option>
      {JURISDICTIONS.map((j) => (
        <option key={j.code} value={j.code}>
          {j.code} - {j.label}
        </option>
      ))}
    </select>
  );
}

function ChipGroup({
  label,
  items,
  selected,
  onToggle,
  compact,
}: {
  label: string;
  items: FrameworkItem[];
  selected: Set<string>;
  onToggle: (id: string) => void;
  compact?: boolean;
}) {
  return (
    <div>
      {label && (
        <div className="text-xs uppercase tracking-wider text-muted-foreground mb-1.5">
          {label}
        </div>
      )}
      <div className="flex flex-wrap gap-1.5">
        {items.map((item) => {
          const active = selected.has(item.id);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onToggle(item.id)}
              title={item.description}
              className={`rounded-full border px-2.5 py-1 text-xs transition-colors ${
                active
                  ? "bg-foreground text-background border-foreground"
                  : "bg-background text-foreground border-border hover:bg-accent"
              } ${compact ? "font-mono" : ""}`}
            >
              {compact ? item.id : `${item.id} · ${item.label}`}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function AssistPanel({
  result,
  onApplyAll,
  onDismiss,
  onAddQA,
  onAddElement,
  onAddEylf,
  onAddMtop,
  onAddVeyldf,
  onApplyKind,
}: {
  result: ReflectionAssistResult;
  onApplyAll: () => void;
  onDismiss: () => void;
  onAddQA: (id: string) => void;
  onAddElement: (id: string) => void;
  onAddEylf: (id: string) => void;
  onAddMtop: (id: string) => void;
  onAddVeyldf: (id: string) => void;
  onApplyKind: (k: ReflectionKind) => void;
}) {
  const anySuggestions =
    (result.nqs_quality_areas.length +
      result.nqs_elements.length +
      result.eylf_outcomes.length +
      result.mtop_outcomes.length +
      result.veyldf_outcomes.length +
      (result.suggested_kind ? 1 : 0)) > 0;

  return (
    <div className="rounded-lg border border-dashed border-border bg-muted/30 p-4 space-y-3">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="text-sm font-medium flex items-center gap-2">
            <Sparkles className="h-4 w-4" />
            Suggestions
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Review each one. Accept what fits; reject what doesn't.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {anySuggestions && (
            <Button type="button" variant="outline" size="sm" onClick={onApplyAll}>
              Accept all
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onDismiss}
            className="gap-1"
          >
            <X className="h-3.5 w-3.5" />
            Dismiss
          </Button>
        </div>
      </div>

      {result.error ? (
        <div className="text-sm text-low">{result.error}</div>
      ) : !anySuggestions ? (
        <div className="text-sm text-muted-foreground">
          No confident suggestions. Try adding more detail about what you noticed and why it mattered.
        </div>
      ) : null}

      {result.suggested_kind && (
        <SuggestionRow
          label="Reflection kind"
          id={result.suggested_kind}
          name={result.suggested_kind}
          reason="This reading of the text fits the kind."
          onAdd={() => onApplyKind(result.suggested_kind as ReflectionKind)}
        />
      )}

      {result.nqs_quality_areas.map((s) => (
        <SuggestionRow key={`qa-${s.id}`} label="NQS Quality Area" id={s.id} name={s.label} reason={s.reason} onAdd={() => onAddQA(s.id)} />
      ))}
      {result.nqs_elements.map((s) => (
        <SuggestionRow key={`el-${s.id}`} label="NQS Element" id={s.id} name={s.label} reason={s.reason} onAdd={() => onAddElement(s.id)} />
      ))}
      {result.eylf_outcomes.map((s) => (
        <SuggestionRow key={`e-${s.id}`} label="EYLF Outcome" id={s.id} name={s.label} reason={s.reason} onAdd={() => onAddEylf(s.id)} />
      ))}
      {result.mtop_outcomes.map((s) => (
        <SuggestionRow key={`m-${s.id}`} label="MTOP Outcome" id={s.id} name={s.label} reason={s.reason} onAdd={() => onAddMtop(s.id)} />
      ))}
      {result.veyldf_outcomes.map((s) => (
        <SuggestionRow key={`v-${s.id}`} label="VEYLDF Outcome" id={s.id} name={s.label} reason={s.reason} onAdd={() => onAddVeyldf(s.id)} />
      ))}
    </div>
  );
}

function SuggestionRow({
  label,
  id,
  name,
  reason,
  onAdd,
}: {
  label: string;
  id: string;
  name: string;
  reason: string;
  onAdd: () => void;
}) {
  return (
    <div className="flex items-start justify-between gap-4 rounded-md bg-background border border-border p-3">
      <div className="min-w-0 flex-1">
        <div className="text-xs text-muted-foreground">{label}</div>
        <div className="text-sm font-medium">
          {id} &middot; {name}
        </div>
        <div className="text-xs text-muted-foreground mt-0.5">{reason}</div>
      </div>
      <Button type="button" variant="outline" size="sm" onClick={onAdd} className="gap-1 shrink-0">
        <Plus className="h-3 w-3" />
        Add
      </Button>
    </div>
  );
}

function ChildrenInput({
  value,
  onChange,
}: {
  value: string[];
  onChange: (v: string[]) => void;
}) {
  const [draft, setDraft] = useState("");

  const addChild = () => {
    const name = draft.trim();
    if (!name) return;
    if (value.some((v) => v.toLowerCase() === name.toLowerCase())) {
      setDraft("");
      return;
    }
    onChange([...value, name]);
    setDraft("");
  };

  const removeChild = (name: string) => {
    onChange(value.filter((v) => v !== name));
  };

  const handleKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      addChild();
    } else if (e.key === "Backspace" && !draft && value.length > 0) {
      onChange(value.slice(0, -1));
    }
  };

  return (
    <div>
      <Label>Children this is about (optional)</Label>
      <div className="flex flex-wrap items-center gap-1.5 rounded-md border border-border bg-background px-2 py-1.5 min-h-10">
        {value.map((name) => (
          <span
            key={name}
            className="inline-flex items-center gap-1 rounded-full bg-accent text-accent-foreground px-2 py-0.5 text-xs"
          >
            {name}
            <button
              type="button"
              onClick={() => removeChild(name)}
              className="opacity-60 hover:opacity-100"
              aria-label={`Remove ${name}`}
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleKey}
          onBlur={addChild}
          placeholder={value.length === 0 ? "Type a name and press Enter" : ""}
          className="flex-1 min-w-32 bg-transparent text-sm outline-none py-1"
        />
      </div>
      <p className="text-xs text-muted-foreground mt-1">
        Used for filtering and per-child portfolio exports. Follow your service's
        privacy and consent policy. No photo capture happens here.
      </p>
    </div>
  );
}

function AttachmentsSection({
  value,
  onChange,
}: {
  value: ReflectionAttachment[];
  onChange: (v: ReflectionAttachment[]) => void;
}) {
  const addRow = () =>
    onChange([...value, { kind: "link", url: "", caption: "" }]);
  const updateRow = (i: number, patch: Partial<ReflectionAttachment>) =>
    onChange(value.map((a, idx) => (idx === i ? { ...a, ...patch } : a)));
  const removeRow = (i: number) =>
    onChange(value.filter((_, idx) => idx !== i));

  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <Label>Attachments (optional)</Label>
        <Button type="button" variant="ghost" size="sm" onClick={addRow} className="gap-1">
          <Plus className="h-3.5 w-3.5" />
          Add
        </Button>
      </div>
      {value.length === 0 ? (
        <div className="text-xs text-muted-foreground">
          Link to a photo, a framework page, meeting minutes, or anything that supports this reflection.
        </div>
      ) : (
        <div className="space-y-2">
          {value.map((a, i) => (
            <div key={i} className="grid gap-2 sm:grid-cols-[100px_1fr_1fr_auto] items-start">
              <select
                value={a.kind}
                onChange={(e) => updateRow(i, { kind: e.target.value as ReflectionAttachment["kind"] })}
                className="h-9 rounded-md border border-border bg-background px-2 text-sm"
              >
                <option value="link">Link</option>
                <option value="photo">Photo</option>
                <option value="note">Note</option>
                <option value="file">File</option>
              </select>
              <Input
                value={a.url ?? ""}
                onChange={(e) => updateRow(i, { url: e.target.value })}
                placeholder="URL (optional for notes)"
              />
              <Input
                value={a.caption ?? ""}
                onChange={(e) => updateRow(i, { caption: e.target.value })}
                placeholder="Caption or description"
              />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => removeRow(i)}
                className="text-muted-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// --- Set helpers ---

function toggle(s: Set<string>, id: string): Set<string> {
  const next = new Set(s);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}

function withOne(s: Set<string>, id: string): Set<string> {
  const next = new Set(s);
  next.add(id);
  return next;
}

function withMany(s: Set<string>, ids: string[]): Set<string> {
  const next = new Set(s);
  for (const id of ids) next.add(id);
  return next;
}

function today(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
