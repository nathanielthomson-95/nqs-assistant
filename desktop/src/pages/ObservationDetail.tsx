import { useEffect, useState } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import { ArrowLeft, Save, Trash2, Edit3, X, ArrowRight, Clock, MapPin, Users } from "lucide-react";

import { api, ApiError } from "../lib/api";
import type { Observation, ReflectionKind } from "../lib/types";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Textarea } from "../components/ui/textarea";
import { Label } from "../components/ui/label";

/**
 * Observation detail. Read / edit / delete, plus Promote-to-reflection.
 *
 * Promote opens a small dialog where the educator can set a title and kind
 * for the new reflection. The observation stays as-is after promotion.
 */
export function ObservationDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [obs, setObs] = useState<Observation | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [promoting, setPromoting] = useState(false);
  const [showPromote, setShowPromote] = useState(false);

  useEffect(() => {
    if (!id) return;
    (async () => {
      setLoading(true);
      try {
        const o = await api.getObservation(Number(id));
        setObs(o);
      } catch (err) {
        setError(err instanceof ApiError ? err.detail ?? err.message : String(err));
      } finally {
        setLoading(false);
      }
    })();
  }, [id]);

  const handleDelete = async () => {
    if (!obs) return;
    try {
      await api.deleteObservation(obs.id);
      navigate("/observations", { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.detail ?? err.message : String(err));
      setConfirmDelete(false);
    }
  };

  const handlePromote = async (title: string | null, kind: ReflectionKind) => {
    if (!obs) return;
    setPromoting(true);
    setError(null);
    try {
      const reflection = await api.promoteObservation(obs.id, {
        title: title?.trim() || null,
        kind,
      });
      // Navigate straight to the new reflection so the educator can start
      // adding framework tags and detail
      navigate(`/reflections/${reflection.id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail ?? err.message : String(err));
      setPromoting(false);
    }
  };

  if (loading) {
    return <div className="mx-auto w-full max-w-3xl px-6 py-8 text-sm text-muted-foreground">Loading...</div>;
  }
  if (!obs) {
    return (
      <div className="mx-auto w-full max-w-3xl px-6 py-8">
        <Link to="/observations" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-3">
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to observations
        </Link>
        <div className="p-3 rounded-md border border-low/40 bg-low/10 text-sm text-low">
          {error ?? "Observation not found."}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-6 py-8">
      <header className="mb-6">
        <Link
          to="/observations"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-3"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to observations
        </Link>
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="font-serif text-2xl text-foreground">
              Observation on {obs.observed_on}
            </h1>
            <div className="text-sm text-muted-foreground mt-1 flex items-center gap-2 flex-wrap">
              {obs.setting && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3 w-3" />
                  {obs.setting}
                </span>
              )}
              {typeof obs.duration_minutes === "number" && (
                <>
                  {obs.setting && <span>&middot;</span>}
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {obs.duration_minutes} min
                  </span>
                </>
              )}
              {obs.children.length > 0 && (
                <>
                  {(obs.setting || typeof obs.duration_minutes === "number") && <span>&middot;</span>}
                  <span className="inline-flex items-center gap-1">
                    <Users className="h-3 w-3" />
                    {obs.children.join(", ")}
                  </span>
                </>
              )}
            </div>
          </div>
          {!editing && (
            <div className="flex items-center gap-2 shrink-0">
              <Button
                size="sm"
                onClick={() => setShowPromote(true)}
                className="gap-1"
              >
                <ArrowRight className="h-3.5 w-3.5" />
                Promote to reflection
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setEditing(true)} className="gap-1">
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

      {editing ? (
        <EditForm
          observation={obs}
          onCancel={() => setEditing(false)}
          onSaved={(updated) => {
            setObs(updated);
            setEditing(false);
          }}
        />
      ) : (
        <article className="rounded-lg border border-border p-5">
          <div className="text-sm text-foreground whitespace-pre-wrap">{obs.body}</div>
        </article>
      )}

      {confirmDelete && (
        <div className="fixed inset-0 bg-background/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-background border border-border rounded-lg p-6 max-w-sm w-full shadow-xl">
            <h2 className="font-serif text-lg text-foreground">Delete this observation?</h2>
            <p className="text-sm text-muted-foreground mt-2">
              This removes the observation. Any reflection you already promoted
              from it will stay.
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

      {showPromote && (
        <PromoteDialog
          disabled={promoting}
          onCancel={() => setShowPromote(false)}
          onConfirm={async (title, kind) => {
            await handlePromote(title, kind);
            setShowPromote(false);
          }}
        />
      )}
    </div>
  );
}

function EditForm({
  observation: obs,
  onCancel,
  onSaved,
}: {
  observation: Observation;
  onCancel: () => void;
  onSaved: (o: Observation) => void;
}) {
  const [body, setBody] = useState(obs.body);
  const [observedOn, setObservedOn] = useState(obs.observed_on);
  const [childrenInput, setChildrenInput] = useState(obs.children.join(", "));
  const [durationStr, setDurationStr] = useState(
    typeof obs.duration_minutes === "number" ? String(obs.duration_minutes) : "",
  );
  const [setting, setSetting] = useState(obs.setting ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    const duration = durationStr.trim();
    const parsedDuration = duration ? Number(duration) : null;
    if (duration && (Number.isNaN(parsedDuration) || parsedDuration! < 0 || parsedDuration! > 720)) {
      setError("Duration must be between 0 and 720 minutes.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const updated = await api.updateObservation(obs.id, {
        body: body.trim(),
        observed_on: observedOn || null,
        children: childrenInput
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        duration_minutes: parsedDuration,
        setting: setting.trim() || null,
      });
      onSaved(updated);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail ?? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {error && (
        <div className="p-3 rounded-md border border-low/40 bg-low/10 text-sm text-low">
          {error}
        </div>
      )}
      <div>
        <Label htmlFor="e-body">Body</Label>
        <Textarea
          id="e-body"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={6}
          disabled={saving}
          className="mt-1.5"
        />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <Label htmlFor="e-date">Date</Label>
          <Input id="e-date" type="date" value={observedOn} onChange={(e) => setObservedOn(e.target.value)} disabled={saving} className="mt-1.5" />
        </div>
        <div>
          <Label htmlFor="e-dur">Duration (min)</Label>
          <Input id="e-dur" type="number" min={0} max={720} value={durationStr} onChange={(e) => setDurationStr(e.target.value)} disabled={saving} className="mt-1.5" />
        </div>
        <div>
          <Label htmlFor="e-set">Setting</Label>
          <Input id="e-set" value={setting} onChange={(e) => setSetting(e.target.value)} disabled={saving} className="mt-1.5" />
        </div>
      </div>
      <div>
        <Label htmlFor="e-children">Children involved</Label>
        <Input id="e-children" value={childrenInput} onChange={(e) => setChildrenInput(e.target.value)} disabled={saving} className="mt-1.5" />
      </div>
      <div className="flex items-center justify-end gap-2 pt-4 border-t border-border">
        <Button variant="ghost" onClick={onCancel} disabled={saving}>Cancel</Button>
        <Button onClick={save} disabled={saving || !body.trim()} className="gap-2">
          <Save className="h-4 w-4" />
          {saving ? "Saving..." : "Save changes"}
        </Button>
      </div>
    </div>
  );
}

function PromoteDialog({
  disabled,
  onCancel,
  onConfirm,
}: {
  disabled: boolean;
  onCancel: () => void;
  onConfirm: (title: string | null, kind: ReflectionKind) => Promise<void>;
}) {
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<ReflectionKind>("individual");
  return (
    <div className="fixed inset-0 bg-background/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
      <div className="bg-background border border-border rounded-lg p-6 max-w-sm w-full shadow-xl space-y-4">
        <div className="flex items-start justify-between gap-2">
          <h2 className="font-serif text-lg text-foreground">Promote to reflection</h2>
          <button
            type="button"
            onClick={onCancel}
            disabled={disabled}
            className="text-muted-foreground hover:text-foreground"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="text-sm text-muted-foreground">
          Creates a new reflection pre-filled with this observation's body,
          children and date. The observation stays unchanged.
        </p>
        <div>
          <Label htmlFor="p-title">Title (optional)</Label>
          <Input
            id="p-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Leave blank to add later"
            disabled={disabled}
            className="mt-1.5"
          />
        </div>
        <div>
          <Label htmlFor="p-kind">Kind</Label>
          <select
            id="p-kind"
            value={kind}
            onChange={(e) => setKind(e.target.value as ReflectionKind)}
            disabled={disabled}
            className="mt-1.5 w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
          >
            <option value="individual">Individual</option>
            <option value="team">Team</option>
            <option value="critical">Critical</option>
          </select>
        </div>
        <div className="flex items-center justify-end gap-2">
          <Button variant="ghost" onClick={onCancel} disabled={disabled}>Cancel</Button>
          <Button onClick={() => onConfirm(title || null, kind)} disabled={disabled} className="gap-2">
            <ArrowRight className="h-4 w-4" />
            {disabled ? "Promoting..." : "Promote"}
          </Button>
        </div>
      </div>
    </div>
  );
}
