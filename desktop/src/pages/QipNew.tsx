import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { ArrowLeft, Save } from "lucide-react";

import { api, ApiError } from "../lib/api";
import { Button } from "../components/ui/button";
import {
  QipGoalForm,
  emptyFormValues,
  toCreatePayload,
  type QipFormValues,
} from "../components/QipGoalForm";

/**
 * Create a new QIP entry. We default author to "me" for now; once the
 * profile/settings module lands this'll pull from a stored display name.
 *
 * Save is only enabled once title has content. QA and kind have sensible
 * defaults so you can save a near-empty stub and come back to fill it in.
 */
export function QipNewPage() {
  const navigate = useNavigate();
  const [values, setValues] = useState<QipFormValues>(emptyFormValues());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canSave = values.title.trim().length > 0 && !saving;

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      const payload = toCreatePayload(values, "me");
      const created = await api.createQipGoal(payload);
      navigate(`/qip/${created.id}`, { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.detail ?? err.message : String(err));
      setSaving(false);
    }
  };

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
        <h1 className="font-serif text-2xl text-foreground">New QIP entry</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Just the title and Quality Area are required. You can add detail in
          later edits as your team talks it through.
        </p>
      </header>

      {error && (
        <div className="p-3 mb-4 rounded-md border border-low/40 bg-low/10 text-sm text-low">
          {error}
        </div>
      )}

      <QipGoalForm values={values} onChange={setValues} disabled={saving} />

      <div className="flex items-center justify-end gap-2 mt-8 pt-6 border-t border-border">
        <Link to="/qip">
          <Button variant="ghost" disabled={saving}>Cancel</Button>
        </Link>
        <Button onClick={handleSave} disabled={!canSave} className="gap-2">
          <Save className="h-4 w-4" />
          {saving ? "Saving..." : "Save entry"}
        </Button>
      </div>
    </div>
  );
}
