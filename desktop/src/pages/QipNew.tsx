import { useState } from "react";
import { useNavigate, Link, useLocation } from "react-router-dom";
import { ArrowLeft, Save, Sparkles, RotateCcw, X as XIcon } from "lucide-react";

import { api, ApiError } from "../lib/api";
import { Button } from "../components/ui/button";
import {
  QipGoalForm,
  emptyFormValues,
  toCreatePayload,
  type QipFormValues,
} from "../components/QipGoalForm";
import type {
  QipEvidence,
  QipKind,
  QipQualityArea,
  QipSuggestionReason,
  SuggestionFrameworkTags,
} from "../lib/types";
import { useAppStore } from "../lib/store";
import { useFormDraft } from "../hooks/useFormDraft";

/** Shape passed via router state when the user clicks "Use as draft" on a
 * suggestion. Prefills title, QA, kind and framework tags. The narrative
 * body stays blank because the educator writes those parts, not the AI.
 * Reasons are converted to reflection-evidence items so the reasoning
 * chain carries through. */
type PrefillState = {
  prefill?: {
    title: string;
    quality_area: QipQualityArea;
    kind: QipKind;
  };
  fromSuggestion?: {
    fingerprint: string;
    pattern_summary: string;
    cited_reflection_ids: number[];
    reasons?: QipSuggestionReason[];
    framework_tags?: SuggestionFrameworkTags;
  };
};

/** Turn each suggestion reason into a pre-populated reflection evidence
 * item. The quote becomes the note; the reflection id and date become the
 * caption. Educator can remove any that don't belong in the detail view. */
function reasonsToEvidence(reasons: QipSuggestionReason[]): QipEvidence[] {
  return reasons.map((r) => ({
    kind: "reflection" as const,
    reflection_id: r.reflection_id,
    caption: `Reflection #${r.reflection_id} · ${r.reflection_date}`,
    note: r.quote,
  }));
}

/**
 * Create a new QIP entry. We default author to "me" for now; once the
 * profile/settings module lands this'll pull from a stored display name.
 *
 * Save is only enabled once title has content. QA and kind have sensible
 * defaults so you can save a near-empty stub and come back to fill it in.
 */
export function QipNewPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const state = (location.state as PrefillState | null) ?? {};
  const { authorName } = useAppStore();

  const [values, setValues] = useState<QipFormValues>(() => {
    const base = emptyFormValues();
    if (state.prefill) {
      const tags = state.fromSuggestion?.framework_tags;
      return {
        ...base,
        title: state.prefill.title,
        quality_area: state.prefill.quality_area,
        kind: state.prefill.kind,
        nqs_elements: tags?.nqs_elements ?? [],
        eylf_outcomes: tags?.eylf_outcomes ?? [],
        mtop_outcomes: tags?.mtop_outcomes ?? [],
        veyldf_outcomes: tags?.veyldf_outcomes ?? [],
      };
    }
    return base;
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Draft persistence - keyed per-author, suppressed when coming in from a
  // suggestion (that flow already carries its own prefill from router state).
  const draftKey = `qip-new.${authorName || "me"}${state.fromSuggestion ? "." + state.fromSuggestion.fingerprint : ""}`;
  const { savedDraft, savedAt, discard, dismissBanner } = useFormDraft<QipFormValues>(
    draftKey,
    values,
    (v) => v.title.trim().length > 0,
  );

  const canSave = values.title.trim().length > 0 && !saving;

  const handleSave = async () => {
    const author = authorName || "me";
    setSaving(true);
    setError(null);
    try {
      const extraEvidence =
        state.fromSuggestion?.reasons &&
        state.fromSuggestion.reasons.length > 0
          ? reasonsToEvidence(state.fromSuggestion.reasons)
          : undefined;
      const payload = toCreatePayload(values, author, {
        evidence: extraEvidence,
        source_suggestion_fingerprint: state.fromSuggestion?.fingerprint ?? null,
        source_reflection_ids: state.fromSuggestion?.cited_reflection_ids,
      });
      const created = await api.createQipGoal(payload);
      discard();

      // Mark the source suggestion as acted-on so it does not resurface on
      // the next scan. Fire-and-forget: if this fails, the dismiss can be
      // done by the user manually. Don't block navigation on it.
      if (state.fromSuggestion && state.prefill) {
        void api
          .dismissQipSuggestion({
            fingerprint: state.fromSuggestion.fingerprint,
            author,
            suggestion_title: state.prefill.title,
            suggestion_qa: state.prefill.quality_area,
            suggestion_kind: state.prefill.kind,
            cited_reflection_ids: state.fromSuggestion.cited_reflection_ids,
          })
          .catch(() => {
            /* silent */
          });
      }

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

      {state.fromSuggestion && (
        <div className="mb-5 rounded-md border border-accent/40 bg-accent/10 p-3">
          <div className="flex items-start gap-2">
            <Sparkles className="h-4 w-4 text-foreground mt-0.5 shrink-0" />
            <div className="text-sm text-foreground">
              <span className="font-medium">Starting from a suggestion.</span>
              {" "}
              {state.fromSuggestion.pattern_summary}
              {" "}
              <span className="text-xs text-muted-foreground">
                (based on reflection{state.fromSuggestion.cited_reflection_ids.length === 1 ? "" : "s"}{" "}
                {state.fromSuggestion.cited_reflection_ids.map((id) => `#${id}`).join(", ")})
              </span>
              {state.fromSuggestion.reasons &&
                state.fromSuggestion.reasons.length > 0 && (
                  <div className="text-xs text-muted-foreground mt-1">
                    Those reflections will be attached as evidence when you save. Remove any that don't belong in the detail view.
                  </div>
                )}
              {state.fromSuggestion.framework_tags &&
                (state.fromSuggestion.framework_tags.nqs_elements.length +
                  state.fromSuggestion.framework_tags.eylf_outcomes.length +
                  state.fromSuggestion.framework_tags.mtop_outcomes.length +
                  state.fromSuggestion.framework_tags.veyldf_outcomes.length >
                  0) && (
                  <div className="text-xs text-muted-foreground mt-1">
                    Framework tags from the source reflections are pre-filled in the Link to framework section. Open it and untick any that apply to the reflection but not to the goal.
                  </div>
                )}
            </div>
          </div>
        </div>
      )}

      {error && (
        <div className="p-3 mb-4 rounded-md border border-low/40 bg-low/10 text-sm text-low">
          {error}
        </div>
      )}

      {savedDraft && (
        <div className="p-3 mb-4 rounded-md border border-accent/40 bg-accent/10 text-sm text-foreground flex items-start gap-3">
          <RotateCcw className="h-4 w-4 mt-0.5 shrink-0 text-muted-foreground" />
          <div className="flex-1 min-w-0">
            <div>
              You have an unsaved QIP entry from{" "}
              {savedAt ? savedAt.toLocaleString() : "earlier"}.
            </div>
            <div className="mt-2 flex items-center gap-2">
              <Button
                size="sm"
                onClick={() => { if (savedDraft) { setValues(savedDraft); dismissBanner(); } }}
                className="gap-1"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Resume
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => { discard(); }}
                className="gap-1 text-low hover:text-low"
              >
                <XIcon className="h-3.5 w-3.5" />
                Discard
              </Button>
            </div>
          </div>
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
