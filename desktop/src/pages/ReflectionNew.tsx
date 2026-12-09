import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { ArrowLeft, Save } from "lucide-react";

import { api, ApiError } from "../lib/api";
import { useAppStore } from "../lib/store";
import type { ReflectionCreate } from "../lib/types";
import { ReflectionForm } from "../components/ReflectionForm";

/**
 * New reflection page. Composes ReflectionForm with save handling.
 *
 * The author field is pre-filled from the persisted authorName in the
 * store so returning users don't retype it. Settings is where they
 * change it.
 */
export function ReflectionNewPage() {
  const navigate = useNavigate();
  const { authorName, jurisdiction } = useAppStore();

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const initial: ReflectionCreate = {
    body: "",
    kind: "individual",
    author: authorName,
    jurisdiction: jurisdiction,
    reflected_on: today(),
    is_private: true,
  };

  const onSave = async (payload: ReflectionCreate) => {
    setSaving(true);
    setError(null);
    try {
      const created = await api.createReflection(payload);
      navigate(`/reflections/${created.id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail ?? err.message : String(err));
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-3xl px-6 py-8">
      <Link
        to="/reflections"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-4"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        All reflections
      </Link>

      <h1 className="font-serif text-2xl text-foreground mb-1">New reflection</h1>
      <p className="text-sm text-muted-foreground mb-6">
        As short as a sentence is fine. You can tag it with frameworks now
        or ask Precedent to suggest them.
      </p>

      {error && (
        <div className="p-3 mb-4 rounded-md border border-low/40 bg-low/10 text-sm text-low">
          {error}
        </div>
      )}

      <ReflectionForm
        initial={initial}
        onSubmit={onSave}
        submitLabel={
          <span className="inline-flex items-center gap-2">
            <Save className="h-4 w-4" />
            {saving ? "Saving..." : "Save reflection"}
          </span>
        }
        submitDisabled={saving}
      />
    </div>
  );
}

function today(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
