import { useEffect, useState } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import { ArrowLeft, Save, Trash2, Plus, FileText, MessageSquare, Link2, Edit3, X } from "lucide-react";

import { api, ApiError } from "../lib/api";
import {
  EXCEEDING_THEMES,
  isGoalComplete,
  type QipGoal,
  type QipProgressNote,
  type QipEvidence,
  type QipEvidenceKind,
  type Reflection,
  type ReflectionAttachment,
} from "../lib/types";
import { useAppStore } from "../lib/store";
import { Button } from "../components/ui/button";
import { Textarea } from "../components/ui/textarea";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import {
  QipGoalForm,
  toUpdatePayload,
  type QipFormValues,
} from "../components/QipGoalForm";

/**
 * Detail view. Two modes:
 *   - read: shows what's there, with buttons for adding progress notes
 *     and evidence, and an Edit button to switch to edit mode.
 *   - edit: opens the shared form with current values, with Save/Cancel.
 *
 * Progress notes and evidence don't go through the big form — they're
 * frequent, small, timestamped actions, so they have their own small
 * add rows that appear in place.
 */
export function QipDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { authorName } = useAppStore();
  const [goal, setGoal] = useState<QipGoal | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [editValues, setEditValues] = useState<QipFormValues | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  // Reflections cited as evidence, fetched in parallel after the goal loads.
  // Keyed by reflection id so the Evidence rendering can look up a reflection's
  // attachments and show them inline without a fresh round-trip per row.
  const [citedReflections, setCitedReflections] = useState<Record<number, Reflection>>({});

  useEffect(() => {
    if (!id) return;
    (async () => {
      setLoading(true);
      try {
        const g = await api.getQipGoal(Number(id));
        setGoal(g);
      } catch (err) {
        setError(err instanceof ApiError ? err.detail ?? err.message : String(err));
      } finally {
        setLoading(false);
      }
    })();
  }, [id]);

  // Fetch cited reflections for attachment pass-through. Fire once per goal,
  // only the reflection ids we haven't fetched yet. Failures are silent per
  // reflection so one missing reflection doesn't blank the attachments on
  // the others.
  useEffect(() => {
    if (!goal) return;
    const wanted = new Set<number>();
    for (const ev of goal.evidence) {
      if (ev.kind === "reflection" && typeof ev.reflection_id === "number") {
        if (!(ev.reflection_id in citedReflections)) {
          wanted.add(ev.reflection_id);
        }
      }
    }
    if (wanted.size === 0) return;
    (async () => {
      const results = await Promise.all(
        [...wanted].map(async (rid) => {
          try {
            const r = await api.getReflection(rid);
            return [rid, r] as const;
          } catch {
            return [rid, null] as const;
          }
        }),
      );
      setCitedReflections((prev) => {
        const next = { ...prev };
        for (const [rid, r] of results) {
          if (r) next[rid] = r;
        }
        return next;
      });
    })();
  }, [goal, citedReflections]);

  const beginEdit = () => {
    if (!goal) return;
    setEditValues({
      title: goal.title,
      quality_area: goal.quality_area,
      kind: goal.kind,
      status: goal.status,
      current_practice: goal.current_practice,
      goal_statement: goal.goal_statement,
      strategies: goal.strategies,
      success_measure: goal.success_measure,
      responsibility: goal.responsibility ?? "",
      timeframe_text: goal.timeframe_text ?? "",
      target_date: goal.target_date ?? "",
      family_input: goal.family_input ?? "",
      child_voice: goal.child_voice ?? "",
      nqs_elements: goal.nqs_elements,
      eylf_outcomes: goal.eylf_outcomes,
      mtop_outcomes: goal.mtop_outcomes,
      veyldf_outcomes: goal.veyldf_outcomes,
      exceeding_themes: goal.exceeding_themes,
    });
    setEditing(true);
  };

  const saveEdit = async () => {
    if (!goal || !editValues) return;
    setSaving(true);
    setError(null);
    try {
      const updated = await api.updateQipGoal(goal.id, toUpdatePayload(editValues));
      setGoal(updated);
      setEditing(false);
      setEditValues(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail ?? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const cancelEdit = () => {
    setEditing(false);
    setEditValues(null);
  };

  const handleDelete = async () => {
    if (!goal) return;
    try {
      await api.deleteQipGoal(goal.id);
      navigate("/qip", { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.detail ?? err.message : String(err));
      setConfirmDelete(false);
    }
  };

  const addProgressNote = async (text: string) => {
    if (!goal || !text.trim()) return;
    const note: QipProgressNote = {
      date: new Date().toISOString().slice(0, 10),
      author: authorName || "me",
      note: text.trim(),
    };
    const updated = await api.updateQipGoal(goal.id, {
      progress_notes: [...goal.progress_notes, note],
    });
    setGoal(updated);
  };

  const addEvidence = async (ev: QipEvidence) => {
    if (!goal) return;
    const updated = await api.updateQipGoal(goal.id, {
      evidence: [...goal.evidence, ev],
    });
    setGoal(updated);
  };

  const removeProgressNote = async (idx: number) => {
    if (!goal) return;
    const next = goal.progress_notes.filter((_, i) => i !== idx);
    const updated = await api.updateQipGoal(goal.id, { progress_notes: next });
    setGoal(updated);
  };

  const removeEvidence = async (idx: number) => {
    if (!goal) return;
    const next = goal.evidence.filter((_, i) => i !== idx);
    const updated = await api.updateQipGoal(goal.id, { evidence: next });
    setGoal(updated);
  };

  if (loading) {
    return <div className="mx-auto w-full max-w-3xl px-6 py-8 text-sm text-muted-foreground">Loading...</div>;
  }
  if (!goal) {
    return (
      <div className="mx-auto w-full max-w-3xl px-6 py-8">
        <Link to="/qip" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-3">
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to QIP
        </Link>
        <div className="p-3 rounded-md border border-low/40 bg-low/10 text-sm text-low">
          {error ?? "Entry not found."}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-6 py-8">
      <header className="mb-6">
        <Link
          to="/qip"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-3"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to QIP
        </Link>
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span
                className={`inline-block w-2.5 h-2.5 rounded-full shrink-0 ${
                  isGoalComplete(goal) ? "bg-high" : "bg-low"
                }`}
                title={isGoalComplete(goal) ? "Complete" : "Draft - body fields missing"}
                aria-label={isGoalComplete(goal) ? "Complete" : "Draft"}
              />
              <h1 className="font-serif text-2xl text-foreground truncate">{goal.title}</h1>
            </div>
            <div className="text-sm text-muted-foreground mt-1 flex items-center gap-2 flex-wrap">
              <span>QA{goal.quality_area}</span>
              <span>&middot;</span>
              <span className="capitalize">{goal.kind}</span>
              <span>&middot;</span>
              <span className="capitalize">{goal.status.replace(/_/g, " ")}</span>
              {goal.timeframe_text && (<><span>&middot;</span><span>{goal.timeframe_text}</span></>)}
              {goal.target_date && (<><span>&middot;</span><span>by {goal.target_date}</span></>)}
              <span>&middot;</span>
              <span className={isGoalComplete(goal) ? "text-high" : "text-low"}>
                {isGoalComplete(goal) ? "Complete" : "Draft"}
              </span>
            </div>
          </div>
          {!editing && (
            <div className="flex items-center gap-2 shrink-0">
              <Button variant="ghost" size="sm" onClick={beginEdit} className="gap-1">
                <Edit3 className="h-3.5 w-3.5" />
                Edit
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(true)} className="gap-1 text-low hover:text-low">
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </Button>
            </div>
          )}
        </div>
      </header>

      {error && (
        <div className="p-3 mb-4 rounded-md border border-low/40 bg-low/10 text-sm text-low">
          {error}
        </div>
      )}

      {editing && editValues ? (
        <>
          <QipGoalForm values={editValues} onChange={setEditValues} disabled={saving} />
          <div className="flex items-center justify-end gap-2 mt-8 pt-6 border-t border-border">
            <Button variant="ghost" onClick={cancelEdit} disabled={saving}>Cancel</Button>
            <Button onClick={saveEdit} disabled={saving || !editValues.title.trim()} className="gap-2">
              <Save className="h-4 w-4" />
              {saving ? "Saving..." : "Save changes"}
            </Button>
          </div>
        </>
      ) : (
        <ReadView
          goal={goal}
          citedReflections={citedReflections}
          onAddProgressNote={addProgressNote}
          onAddEvidence={addEvidence}
          onRemoveProgressNote={removeProgressNote}
          onRemoveEvidence={removeEvidence}
        />
      )}

      {confirmDelete && (
        <div className="fixed inset-0 bg-background/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-background border border-border rounded-lg p-6 max-w-sm w-full shadow-xl">
            <h2 className="font-serif text-lg text-foreground">Delete this entry?</h2>
            <p className="text-sm text-muted-foreground mt-2">
              This removes the entry, its progress notes and evidence. It can't be undone.
            </p>
            <div className="flex items-center justify-end gap-2 mt-5">
              <Button variant="ghost" onClick={() => setConfirmDelete(false)}>Cancel</Button>
              <Button onClick={handleDelete} className="bg-low hover:bg-low/90 text-background gap-2">
                <Trash2 className="h-4 w-4" />
                Delete
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ReadView({
  goal,
  citedReflections,
  onAddProgressNote,
  onAddEvidence,
  onRemoveProgressNote,
  onRemoveEvidence,
}: {
  goal: QipGoal;
  citedReflections: Record<number, Reflection>;
  onAddProgressNote: (text: string) => Promise<void>;
  onAddEvidence: (ev: QipEvidence) => Promise<void>;
  onRemoveProgressNote: (idx: number) => Promise<void>;
  onRemoveEvidence: (idx: number) => Promise<void>;
}) {
  return (
    <div className="space-y-6">
      {(goal.current_practice || goal.goal_statement || goal.strategies || goal.success_measure) && (
        <section className="rounded-lg border border-border p-5 space-y-4">
          <Field label="Current practice" value={goal.current_practice} />
          <Field label="Goal statement" value={goal.goal_statement} />
          <Field label="Strategies" value={goal.strategies} />
          <Field label="How we'll know it worked" value={goal.success_measure} />
          {goal.responsibility && <Field label="Responsible" value={goal.responsibility} />}
        </section>
      )}

      {(goal.family_input || goal.child_voice) && (
        <section className="rounded-lg border border-border p-5 space-y-4">
          <h2 className="font-medium text-foreground">Voice</h2>
          <Field label="Family input" value={goal.family_input} />
          <Field label="Child voice" value={goal.child_voice} />
        </section>
      )}

      {(goal.nqs_elements.length > 0 || goal.eylf_outcomes.length > 0 ||
        goal.mtop_outcomes.length > 0 || goal.veyldf_outcomes.length > 0) && (
        <section className="rounded-lg border border-border p-5 space-y-3">
          <h2 className="font-medium text-foreground">Framework links</h2>
          {goal.nqs_elements.length > 0 && (
            <ChipRow label="NQS elements" items={goal.nqs_elements} />
          )}
          {goal.eylf_outcomes.length > 0 && (
            <ChipRow label="EYLF" items={goal.eylf_outcomes.map((o) => `Outcome ${o}`)} />
          )}
          {goal.mtop_outcomes.length > 0 && (
            <ChipRow label="MTOP" items={goal.mtop_outcomes.map((o) => `Outcome ${o}`)} />
          )}
          {goal.veyldf_outcomes.length > 0 && (
            <ChipRow label="VEYLDF" items={goal.veyldf_outcomes.map((o) => `Outcome ${o}`)} />
          )}
        </section>
      )}

      {goal.exceeding_themes.length > 0 && (
        <section className="rounded-lg border border-border p-5 space-y-2">
          <h2 className="font-medium text-foreground">Exceeding themes claimed</h2>
          <ul className="space-y-1">
            {goal.exceeding_themes.map((t) => {
              const theme = EXCEEDING_THEMES.find((x) => x.id === t);
              return (
                <li key={t} className="text-sm text-muted-foreground">
                  {theme ? theme.label : t}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <ProgressNotesSection
        notes={goal.progress_notes}
        onAdd={onAddProgressNote}
        onRemove={onRemoveProgressNote}
      />

      <EvidenceSection
        items={goal.evidence}
        citedReflections={citedReflections}
        onAdd={onAddEvidence}
        onRemove={onRemoveEvidence}
      />
    </div>
  );
}

function Field({ label, value }: { label: string; value: string | null | undefined }) {
  if (!value) return null;
  return (
    <div>
      <div className="text-xs uppercase tracking-wide text-muted-foreground mb-1">{label}</div>
      <div className="text-sm text-foreground whitespace-pre-wrap">{value}</div>
    </div>
  );
}

function ChipRow({ label, items }: { label: string; items: string[] }) {
  return (
    <div>
      <div className="text-xs uppercase tracking-wide text-muted-foreground mb-1">{label}</div>
      <div className="flex flex-wrap gap-1">
        {items.map((it, i) => (
          <span key={i} className="inline-flex items-center px-2 py-0.5 rounded-md bg-accent/40 text-xs text-foreground">
            {it}
          </span>
        ))}
      </div>
    </div>
  );
}

function ProgressNotesSection({
  notes,
  onAdd,
  onRemove,
}: {
  notes: QipProgressNote[];
  onAdd: (text: string) => Promise<void>;
  onRemove: (idx: number) => Promise<void>;
}) {
  const [draft, setDraft] = useState("");
  const [adding, setAdding] = useState(false);

  const submit = async () => {
    if (!draft.trim()) return;
    setAdding(true);
    try {
      await onAdd(draft);
      setDraft("");
    } finally {
      setAdding(false);
    }
  };

  return (
    <section className="rounded-lg border border-border p-5">
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-medium text-foreground">Progress notes</h2>
        <span className="text-xs text-muted-foreground">
          {notes.length} {notes.length === 1 ? "note" : "notes"}
        </span>
      </div>

      {notes.length === 0 && (
        <p className="text-sm text-muted-foreground mb-3">
          Short, dated updates on how it's going. A sentence is fine.
        </p>
      )}

      <ul className="space-y-2 mb-4">
        {notes
          .slice()
          .reverse()
          .map((n, revIdx) => {
            const idx = notes.length - 1 - revIdx;
            return (
              <li key={idx} className="rounded-md border border-border p-3 flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <div className="text-xs text-muted-foreground mb-1">
                    {n.date}
                    {" by "}
                    {n.author}
                  </div>
                  <div className="text-sm text-foreground whitespace-pre-wrap">{n.note}</div>
                </div>
                <button
                  type="button"
                  onClick={() => onRemove(idx)}
                  className="text-muted-foreground hover:text-low shrink-0"
                  aria-label="Remove note"
                >
                  <X className="h-4 w-4" />
                </button>
              </li>
            );
          })}
      </ul>

      <div className="space-y-2">
        <Textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="e.g. Ran first team reflection meeting; two actions coming out of it"
          rows={2}
          disabled={adding}
        />
        <div className="flex justify-end">
          <Button size="sm" onClick={submit} disabled={!draft.trim() || adding} className="gap-1">
            <Plus className="h-3.5 w-3.5" />
            {adding ? "Adding..." : "Add note"}
          </Button>
        </div>
      </div>
    </section>
  );
}

const EVIDENCE_ICONS: Record<QipEvidenceKind, typeof FileText> = {
  reflection: MessageSquare,
  document: FileText,
  note: FileText,
  external: Link2,
};

function EvidenceSection({
  items,
  citedReflections,
  onAdd,
  onRemove,
}: {
  items: QipEvidence[];
  citedReflections: Record<number, Reflection>;
  onAdd: (ev: QipEvidence) => Promise<void>;
  onRemove: (idx: number) => Promise<void>;
}) {
  const [showForm, setShowForm] = useState(false);
  const [kind, setKind] = useState<QipEvidenceKind>("reflection");
  const [caption, setCaption] = useState("");
  const [reflectionId, setReflectionId] = useState("");
  const [url, setUrl] = useState("");
  const [note, setNote] = useState("");
  const [adding, setAdding] = useState(false);

  const submit = async () => {
    if (!caption.trim()) return;
    setAdding(true);
    try {
      const parsedId = reflectionId.trim() ? Number(reflectionId.trim()) : null;
      await onAdd({
        kind,
        caption: caption.trim() || null,
        reflection_id:
          kind === "reflection" && parsedId && !Number.isNaN(parsedId)
            ? parsedId
            : null,
        url: kind === "external" && url.trim() ? url.trim() : null,
        note: note.trim() || null,
      });
      setCaption("");
      setReflectionId("");
      setUrl("");
      setNote("");
      setKind("reflection");
      setShowForm(false);
    } finally {
      setAdding(false);
    }
  };

  return (
    <section className="rounded-lg border border-border p-5">
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-medium text-foreground">Evidence</h2>
        <span className="text-xs text-muted-foreground">
          {items.length} {items.length === 1 ? "item" : "items"}
        </span>
      </div>

      {items.length === 0 && !showForm && (
        <p className="text-sm text-muted-foreground mb-3">
          Link reflections, photos, observations or documents that back this up.
          Assessors want to see the thread from practice to claim.
        </p>
      )}

      {items.length > 0 && (
        <ul className="space-y-2 mb-4">
          {items.map((ev, idx) => {
            const Icon = EVIDENCE_ICONS[ev.kind] ?? FileText;
            const isLinkedReflection =
              ev.kind === "reflection" && typeof ev.reflection_id === "number";
            return (
              <li key={idx} className="rounded-md border border-border p-3 flex items-start gap-3">
                <Icon className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
                <div className="min-w-0 flex-1">
                  {isLinkedReflection ? (
                    <Link
                      to={`/reflections/${ev.reflection_id}`}
                      className="text-sm font-medium text-foreground hover:underline"
                    >
                      {ev.caption || `Reflection #${ev.reflection_id}`}
                    </Link>
                  ) : (
                    <div className="text-sm font-medium text-foreground">
                      {ev.caption || <span className="italic text-muted-foreground">Untitled evidence</span>}
                    </div>
                  )}
                  <div className="text-xs text-muted-foreground mt-0.5 capitalize">
                    {ev.kind}
                    {isLinkedReflection && (
                      <>
                        {" "}&middot;{" "}
                        <Link
                          to={`/reflections/${ev.reflection_id}`}
                          className="hover:text-foreground hover:underline"
                        >
                          Open reflection #{ev.reflection_id}
                        </Link>
                      </>
                    )}
                    {ev.kind === "external" && ev.url && (
                      <>
                        {" "}&middot;{" "}
                        <a
                          href={ev.url}
                          target="_blank"
                          rel="noreferrer"
                          className="hover:text-foreground hover:underline"
                        >
                          {ev.url}
                        </a>
                      </>
                    )}
                  </div>
                  {ev.note && (
                    <div className="text-sm text-muted-foreground mt-1 italic">
                      "{ev.note}"
                    </div>
                  )}
                  {isLinkedReflection && ev.reflection_id != null && (
                    <ReflectionAttachmentsInline
                      reflection={citedReflections[ev.reflection_id]}
                    />
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onRemove(idx)}
                  className="text-muted-foreground hover:text-low shrink-0"
                  aria-label="Remove evidence"
                >
                  <X className="h-4 w-4" />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {showForm ? (
        <div className="space-y-3 pt-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label htmlFor="ev-kind">Kind</Label>
              <select
                id="ev-kind"
                value={kind}
                onChange={(e) => setKind(e.target.value as QipEvidenceKind)}
                disabled={adding}
                className="mt-1.5 w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
              >
                <option value="reflection">Reflection (link one by ID)</option>
                <option value="document">Document (a file you keep elsewhere)</option>
                <option value="note">Note (free text)</option>
                <option value="external">External (a web link)</option>
              </select>
            </div>
            <div>
              <Label htmlFor="ev-caption">Caption</Label>
              <Input
                id="ev-caption"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="e.g. Educator reflection on acknowledgement of country"
                disabled={adding}
                className="mt-1.5"
              />
            </div>
          </div>
          {kind === "reflection" && (
            <div>
              <Label htmlFor="ev-refid">Reflection ID (optional)</Label>
              <Input
                id="ev-refid"
                value={reflectionId}
                onChange={(e) => setReflectionId(e.target.value)}
                placeholder="e.g. 42"
                inputMode="numeric"
                disabled={adding}
                className="mt-1.5"
              />
            </div>
          )}
          {kind === "external" && (
            <div>
              <Label htmlFor="ev-url">URL (optional)</Label>
              <Input
                id="ev-url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://..."
                disabled={adding}
                className="mt-1.5"
              />
            </div>
          )}
          <div>
            <Label htmlFor="ev-note">Note (optional)</Label>
            <Textarea
              id="ev-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="A line on why this backs the goal"
              rows={2}
              disabled={adding}
              className="mt-1.5"
            />
          </div>
          <div className="flex items-center justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setShowForm(false)} disabled={adding}>
              Cancel
            </Button>
            <Button size="sm" onClick={submit} disabled={!caption.trim() || adding} className="gap-1">
              <Plus className="h-3.5 w-3.5" />
              {adding ? "Adding..." : "Add evidence"}
            </Button>
          </div>
        </div>
      ) : (
        <Button size="sm" variant="ghost" onClick={() => setShowForm(true)} className="gap-1">
          <Plus className="h-3.5 w-3.5" />
          Add evidence
        </Button>
      )}
    </section>
  );
}

/** Inline render of a cited reflection's attachments inside its evidence row.
 *
 * Silent until the parent has fetched the reflection (fire-and-forget on
 * load). If the fetch hasn't landed yet, or the reflection has no
 * attachments, renders nothing so the evidence row stays compact.
 *
 * Attachment kinds: photo (<img> if url, else caption), note (plain text),
 * link (clickable), file (filename/caption, no retrieval). Photo URLs that
 * are data: or http(s): render as images; other paths fall back to a caption
 * line because the webview cannot fetch local filesystem paths. */
function ReflectionAttachmentsInline({
  reflection,
}: {
  reflection: Reflection | undefined;
}) {
  if (!reflection) return null;
  const atts = reflection.attachments ?? [];
  if (atts.length === 0) return null;

  return (
    <div className="mt-3 pt-3 border-t border-border/60 space-y-2">
      <div className="text-xs uppercase tracking-wide text-muted-foreground">
        Attachments from this reflection
      </div>
      <ul className="space-y-1.5">
        {atts.map((a, i) => (
          <li key={i}>
            <AttachmentRow attachment={a} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function AttachmentRow({ attachment: a }: { attachment: ReflectionAttachment }) {
  const label = a.caption || "(no caption)";
  if (a.kind === "photo") {
    const url = a.url ?? "";
    const canRender = /^(https?:|data:)/.test(url);
    return (
      <div className="flex items-start gap-2 text-sm">
        {canRender ? (
          <img
            src={url}
            alt={label}
            className="h-20 w-20 object-cover rounded border border-border shrink-0"
          />
        ) : (
          <div className="h-8 w-8 rounded bg-accent/40 flex items-center justify-center shrink-0 text-xs text-muted-foreground">
            IMG
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="text-foreground">{label}</div>
          {!canRender && url && (
            <div className="text-xs text-muted-foreground mt-0.5 truncate">{url}</div>
          )}
        </div>
      </div>
    );
  }
  if (a.kind === "link" && a.url) {
    return (
      <div className="flex items-start gap-2 text-sm">
        <Link2 className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
        <a
          href={a.url}
          target="_blank"
          rel="noreferrer"
          className="text-foreground hover:underline min-w-0 truncate"
        >
          {label}
        </a>
      </div>
    );
  }
  if (a.kind === "file") {
    return (
      <div className="flex items-start gap-2 text-sm">
        <FileText className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
        <div className="min-w-0 flex-1">
          <div className="text-foreground">{label}</div>
          {a.url && (
            <div className="text-xs text-muted-foreground mt-0.5 truncate">{a.url}</div>
          )}
        </div>
      </div>
    );
  }
  // note
  return (
    <div className="flex items-start gap-2 text-sm">
      <MessageSquare className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
      <div className="text-foreground min-w-0 flex-1">{label}</div>
    </div>
  );
}
