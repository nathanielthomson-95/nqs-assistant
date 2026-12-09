import { useEffect, useState } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import { ArrowLeft, Download, Pencil, Trash2, Save, X } from "lucide-react";

import { api, ApiError } from "../lib/api";
import type { Reflection, ReflectionCreate, ReflectionUpdate } from "../lib/types";
import { ReflectionForm } from "../components/ReflectionForm";
import { Button } from "../components/ui/button";

/**
 * Reflection detail / edit.
 *
 * Reads in view mode. Edit button swaps to the same form the New page
 * uses. Delete asks for a confirm before hitting the API; no soft-delete
 * for reflections (the model carries no 'withdrawn' status).
 */
export function ReflectionDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [reflection, setReflection] = useState<Reflection | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!id) return;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        setReflection(await api.getReflection(Number(id)));
      } catch (err) {
        setError(err instanceof ApiError ? err.detail ?? err.message : String(err));
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, [id]);

  const onSave = async (payload: ReflectionCreate) => {
    if (!reflection) return;
    setSaving(true);
    setError(null);
    try {
      const update: ReflectionUpdate = payload; // Create and Update share shape here
      const updated = await api.updateReflection(reflection.id, update);
      setReflection(updated);
      setEditing(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail ?? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const onDelete = async () => {
    if (!reflection) return;
    try {
      await api.deleteReflection(reflection.id);
      navigate("/reflections");
    } catch (err) {
      setError(err instanceof ApiError ? err.detail ?? err.message : String(err));
      setConfirmDelete(false);
    }
  };

  if (loading) {
    return <div className="p-8 text-sm text-muted-foreground">Loading...</div>;
  }
  if (!reflection) {
    return (
      <div className="p-8">
        <Link to="/reflections" className="text-sm text-muted-foreground hover:text-foreground">
          &larr; All reflections
        </Link>
        <div className="mt-4 text-sm text-low">{error ?? "Reflection not found."}</div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-6 py-8">
      <Link
        to="/reflections"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-4"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        All reflections
      </Link>

      {error && (
        <div className="p-3 mb-4 rounded-md border border-low/40 bg-low/10 text-sm text-low">
          {error}
        </div>
      )}

      {editing ? (
        <>
          <div className="flex items-center justify-between mb-4">
            <h1 className="font-serif text-2xl text-foreground">Edit reflection</h1>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setEditing(false)}
              className="gap-2"
            >
              <X className="h-4 w-4" />
              Cancel
            </Button>
          </div>
          <ReflectionForm
            initial={reflection}
            onSubmit={onSave}
            submitLabel={
              <span className="inline-flex items-center gap-2">
                <Save className="h-4 w-4" />
                {saving ? "Saving..." : "Save changes"}
              </span>
            }
            submitDisabled={saving}
          />
        </>
      ) : (
        <ReadView
          reflection={reflection}
          onEdit={() => setEditing(true)}
          onAskDelete={() => setConfirmDelete(true)}
        />
      )}

      {confirmDelete && (
        <DeleteDialog
          onCancel={() => setConfirmDelete(false)}
          onConfirm={onDelete}
        />
      )}
    </div>
  );
}

function ReadView({
  reflection: r,
  onEdit,
  onAskDelete,
}: {
  reflection: Reflection;
  onEdit: () => void;
  onAskDelete: () => void;
}) {
  return (
    <>
      <div className="flex items-start justify-between gap-4 mb-6">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-xs text-muted-foreground mb-2">
            <span>{formatDate(r.reflected_on)}</span>
            <span>&middot;</span>
            <span className="capitalize">{r.kind} reflection</span>
            {r.mood && (
              <>
                <span>&middot;</span>
                <span className="italic">{r.mood}</span>
              </>
            )}
            {r.jurisdiction && (
              <>
                <span>&middot;</span>
                <span>{r.jurisdiction}</span>
              </>
            )}
          </div>
          {r.title && (
            <h1 className="font-serif text-2xl text-foreground">{r.title}</h1>
          )}
          <div className="text-xs text-muted-foreground mt-1">by {r.author}</div>
        </div>
        <div className="flex items-center gap-2">
          <a
            href={api.reflectionExportUrl(r.id)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-md border border-border bg-background px-3 h-8 text-xs hover:bg-accent"
            title="Export this reflection as a PDF"
          >
            <Download className="h-3.5 w-3.5" />
            Export PDF
          </a>
          <Button variant="outline" size="sm" onClick={onEdit} className="gap-2">
            <Pencil className="h-3.5 w-3.5" />
            Edit
          </Button>
          <Button variant="ghost" size="sm" onClick={onAskDelete} className="gap-2 text-muted-foreground hover:text-low">
            <Trash2 className="h-3.5 w-3.5" />
            Delete
          </Button>
        </div>
      </div>

      <div className="whitespace-pre-wrap text-foreground leading-relaxed">
        {r.body}
      </div>

      <TagsBlock reflection={r} />

      {r.attachments.length > 0 && (
        <section className="mt-6">
          <h2 className="text-xs uppercase tracking-wider text-muted-foreground mb-2">
            Attachments
          </h2>
          <ul className="space-y-1 text-sm">
            {r.attachments.map((a, i) => (
              <li key={i} className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground capitalize min-w-14">
                  {a.kind}
                </span>
                {a.url ? (
                  <a
                    href={a.url}
                    target="_blank"
                    rel="noreferrer"
                    className="underline hover:text-foreground"
                  >
                    {a.caption || a.url}
                  </a>
                ) : (
                  <span>{a.caption || "(no detail)"}</span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function TagsBlock({ reflection: r }: { reflection: Reflection }) {
  const hasAny =
    r.children.length +
      r.nqs_quality_areas.length +
      r.nqs_elements.length +
      r.eylf_outcomes.length +
      r.mtop_outcomes.length +
      r.veyldf_outcomes.length +
      r.tags.length >
    0;
  if (!hasAny) return null;

  return (
    <section className="mt-6 space-y-3">
      <TagGroup label="Children" ids={r.children} />
      <TagGroup label="NQS Quality Areas" ids={r.nqs_quality_areas} prefix="QA" />
      <TagGroup label="NQS Elements" ids={r.nqs_elements} />
      <TagGroup label="EYLF Outcomes" ids={r.eylf_outcomes} prefix="Outcome" />
      <TagGroup label="MTOP Outcomes" ids={r.mtop_outcomes} prefix="Outcome" />
      <TagGroup label="VEYLDF Outcomes" ids={r.veyldf_outcomes} prefix="Outcome" />
      {r.tags.length > 0 && (
        <TagGroup label="Tags" ids={r.tags} />
      )}
    </section>
  );
}

function TagGroup({
  label,
  ids,
  prefix,
}: {
  label: string;
  ids: string[];
  prefix?: string;
}) {
  if (ids.length === 0) return null;
  return (
    <div>
      <div className="text-xs uppercase tracking-wider text-muted-foreground mb-1">
        {label}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {ids.map((id) => (
          <span
            key={id}
            className="inline-flex items-center rounded-full border border-border bg-background px-2 py-0.5 text-xs text-foreground"
          >
            {prefix ? `${prefix} ${id}` : id}
          </span>
        ))}
      </div>
    </div>
  );
}

function DeleteDialog({
  onCancel,
  onConfirm,
}: {
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div className="fixed inset-0 bg-black/40 grid place-items-center z-50">
      <div className="bg-background border border-border rounded-lg p-6 max-w-sm mx-4">
        <h2 className="font-serif text-lg text-foreground">Delete this reflection?</h2>
        <p className="text-sm text-muted-foreground mt-2">
          This permanently removes the reflection and all its tags and
          attachments. This cannot be undone.
        </p>
        <div className="flex justify-end gap-2 mt-5">
          <Button variant="ghost" size="sm" onClick={onCancel}>Cancel</Button>
          <Button
            variant="outline"
            size="sm"
            onClick={onConfirm}
            className="text-low border-low/40 hover:bg-low/10"
          >
            Delete
          </Button>
        </div>
      </div>
    </div>
  );
}

function formatDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const months = ["January","February","March","April","May","June","July","August","September","October","November","December"];
  return `${d} ${months[(m || 1) - 1]} ${y}`;
}
