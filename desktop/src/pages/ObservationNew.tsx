import { useEffect, useRef, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { ArrowLeft, Save } from "lucide-react";

import { api, ApiError } from "../lib/api";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Textarea } from "../components/ui/textarea";
import { Label } from "../components/ui/label";
import { useAppStore } from "../lib/store";

/**
 * Fast-capture observation. The textarea is autofocused; the form is a
 * single page. Only body is required. Date defaults to today. Everything
 * else is one-liner optional.
 */
export function ObservationNewPage() {
  const navigate = useNavigate();
  const { authorName } = useAppStore();
  const [body, setBody] = useState("");
  const [observedOn, setObservedOn] = useState<string>(
    new Date().toISOString().slice(0, 10),
  );
  const [childrenInput, setChildrenInput] = useState("");
  const [durationStr, setDurationStr] = useState("");
  const [setting, setSetting] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bodyRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    // Open ready to type - the whole point of fast capture
    bodyRef.current?.focus();
  }, []);

  const canSave = body.trim().length > 0 && !saving;

  const handleSave = async () => {
    const author = authorName || "me";
    const duration = durationStr.trim();
    const parsedDuration = duration ? Number(duration) : null;
    if (duration && (Number.isNaN(parsedDuration) || parsedDuration! < 0 || parsedDuration! > 720)) {
      setError("Duration must be between 0 and 720 minutes.");
      return;
    }
    const children = childrenInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    setSaving(true);
    setError(null);
    try {
      const created = await api.createObservation({
        body: body.trim(),
        observed_on: observedOn || null,
        author,
        children,
        duration_minutes: parsedDuration,
        setting: setting.trim() || null,
      });
      navigate(`/observations/${created.id}`, { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.detail ?? err.message : String(err));
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-2xl px-6 py-8">
      <header className="mb-5">
        <Link
          to="/observations"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-3"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to observations
        </Link>
        <h1 className="font-serif text-2xl text-foreground">New observation</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Short, raw. Just what you saw. You can promote it to a reflection later
          when you're ready to think it through.
        </p>
      </header>

      {error && (
        <div className="p-3 mb-4 rounded-md border border-low/40 bg-low/10 text-sm text-low">
          {error}
        </div>
      )}

      <div className="space-y-4">
        <div>
          <Label htmlFor="body">What did you see? <span className="text-low">*</span></Label>
          <Textarea
            ref={bodyRef}
            id="body"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="e.g. Three children built a block tower for 30 minutes before snack, taking turns on the top block without adult prompt."
            rows={6}
            disabled={saving}
            className="mt-1.5"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <Label htmlFor="date">Date</Label>
            <Input
              id="date"
              type="date"
              value={observedOn}
              onChange={(e) => setObservedOn(e.target.value)}
              disabled={saving}
              className="mt-1.5"
            />
          </div>
          <div>
            <Label htmlFor="duration">Duration (min)</Label>
            <Input
              id="duration"
              type="number"
              min={0}
              max={720}
              value={durationStr}
              onChange={(e) => setDurationStr(e.target.value)}
              placeholder="optional"
              disabled={saving}
              className="mt-1.5"
            />
          </div>
          <div>
            <Label htmlFor="setting">Setting</Label>
            <Input
              id="setting"
              value={setting}
              onChange={(e) => setSetting(e.target.value)}
              placeholder="e.g. block area"
              disabled={saving}
              className="mt-1.5"
            />
          </div>
        </div>

        <div>
          <Label htmlFor="children">Children involved</Label>
          <Input
            id="children"
            value={childrenInput}
            onChange={(e) => setChildrenInput(e.target.value)}
            placeholder="Comma separated names, e.g. Ellie, Mia, Theo"
            disabled={saving}
            className="mt-1.5"
          />
        </div>
      </div>

      <div className="flex items-center justify-end gap-2 mt-8 pt-6 border-t border-border">
        <Link to="/observations">
          <Button variant="ghost" disabled={saving}>Cancel</Button>
        </Link>
        <Button onClick={handleSave} disabled={!canSave} className="gap-2">
          <Save className="h-4 w-4" />
          {saving ? "Saving..." : "Save observation"}
        </Button>
      </div>
    </div>
  );
}
