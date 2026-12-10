import { useState } from "react";
import { ChevronDown, ChevronRight, Info } from "lucide-react";

import {
  QIP_QUALITY_AREAS,
  EXCEEDING_THEMES,
  type QipEvidence,
  type QipGoalCreate,
  type QipGoalUpdate,
  type QipKind,
  type QipStatus,
  type QipQualityArea,
  type ExceedingTheme,
} from "../lib/types";
import { Input } from "./ui/input";
import { Textarea } from "./ui/textarea";
import { Label } from "./ui/label";

/**
 * Shared form used by both new and edit.
 *
 * Design note: the spec is overwhelming for a reason — ACECQA wants you
 * to think through a lot. But the way most QIP software asks for all of
 * it at once is what breaks educators. So:
 *
 * - Section 1 (basics) is always open. Everything else is collapsed by
 *   default so a new user sees a short screen.
 * - Only title, QA and kind are required. The rest can land in later edits.
 * - Hint text is one honest sentence, not three.
 * - No "this field helps assessors understand..." paragraphs. The form
 *   is for the educator, not the assessor.
 */

export type QipFormValues = {
  title: string;
  quality_area: QipQualityArea;
  kind: QipKind;
  status: QipStatus;
  current_practice: string;
  goal_statement: string;
  strategies: string;
  success_measure: string;
  responsibility: string;
  timeframe_text: string;
  target_date: string;
  family_input: string;
  child_voice: string;
  nqs_elements: string[];
  eylf_outcomes: string[];
  mtop_outcomes: string[];
  veyldf_outcomes: string[];
  exceeding_themes: ExceedingTheme[];
};

export function emptyFormValues(): QipFormValues {
  return {
    title: "",
    quality_area: "1",
    kind: "improvement",
    status: "proposed",
    current_practice: "",
    goal_statement: "",
    strategies: "",
    success_measure: "",
    responsibility: "",
    timeframe_text: "",
    target_date: "",
    family_input: "",
    child_voice: "",
    nqs_elements: [],
    eylf_outcomes: [],
    mtop_outcomes: [],
    veyldf_outcomes: [],
    exceeding_themes: [],
  };
}

/** Optional extras the create path may want to attach alongside the form
 * body, such as evidence items derived from a suggestion the user used as
 * a draft, and provenance so the suggest service can dedupe reproposed
 * suggestions against this goal later. Kept outside QipFormValues because
 * the form itself doesn't edit these; they're carry-through data. */
export type ExtraCreateFields = {
  evidence?: QipEvidence[];
  source_suggestion_fingerprint?: string | null;
  source_reflection_ids?: number[];
};

export function toCreatePayload(
  v: QipFormValues,
  author: string,
  extras: ExtraCreateFields = {},
): QipGoalCreate {
  return {
    title: v.title.trim(),
    quality_area: v.quality_area,
    kind: v.kind,
    status: v.status,
    current_practice: v.current_practice.trim(),
    goal_statement: v.goal_statement.trim(),
    strategies: v.strategies.trim(),
    success_measure: v.success_measure.trim(),
    responsibility: v.responsibility.trim() || null,
    timeframe_text: v.timeframe_text.trim() || null,
    target_date: v.target_date || null,
    family_input: v.family_input.trim() || null,
    child_voice: v.child_voice.trim() || null,
    nqs_elements: v.nqs_elements,
    eylf_outcomes: v.eylf_outcomes,
    mtop_outcomes: v.mtop_outcomes,
    veyldf_outcomes: v.veyldf_outcomes,
    exceeding_themes: v.exceeding_themes,
    evidence: extras.evidence,
    source_suggestion_fingerprint: extras.source_suggestion_fingerprint,
    source_reflection_ids: extras.source_reflection_ids,
    author,
  };
}

export function toUpdatePayload(v: QipFormValues): QipGoalUpdate {
  return {
    title: v.title.trim(),
    quality_area: v.quality_area,
    kind: v.kind,
    status: v.status,
    current_practice: v.current_practice.trim(),
    goal_statement: v.goal_statement.trim(),
    strategies: v.strategies.trim(),
    success_measure: v.success_measure.trim(),
    responsibility: v.responsibility.trim() || null,
    timeframe_text: v.timeframe_text.trim() || null,
    target_date: v.target_date || null,
    family_input: v.family_input.trim() || null,
    child_voice: v.child_voice.trim() || null,
    nqs_elements: v.nqs_elements,
    eylf_outcomes: v.eylf_outcomes,
    mtop_outcomes: v.mtop_outcomes,
    veyldf_outcomes: v.veyldf_outcomes,
    exceeding_themes: v.exceeding_themes,
  };
}

type Props = {
  values: QipFormValues;
  onChange: (next: QipFormValues) => void;
  disabled?: boolean;
};

export function QipGoalForm({ values, onChange, disabled }: Props) {
  const [openPlan, setOpenPlan] = useState(false);
  const [openVoice, setOpenVoice] = useState(false);
  const [openFramework, setOpenFramework] = useState(false);
  const [openExceeding, setOpenExceeding] = useState(false);

  const set = <K extends keyof QipFormValues>(k: K, v: QipFormValues[K]) =>
    onChange({ ...values, [k]: v });

  const qa = QIP_QUALITY_AREAS.find((q) => q.id === values.quality_area);

  return (
    <div className="space-y-6">
      {/* Section 1: Basics — always visible, minimal required */}
      <section className="space-y-4">
        <div>
          <Label htmlFor="title" className="text-base">
            What's this about? <span className="text-low">*</span>
          </Label>
          <Input
            id="title"
            value={values.title}
            onChange={(e) => set("title", e.target.value)}
            placeholder="e.g. Embed Aboriginal perspectives in daily program"
            disabled={disabled}
            className="mt-1.5"
          />
          <p className="text-xs text-muted-foreground mt-1.5 flex items-start gap-1.5">
            <Info className="h-3 w-3 mt-0.5 shrink-0" />
            A short title in your own words. You can rewrite it later.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <Label htmlFor="qa">Quality Area <span className="text-low">*</span></Label>
            <select
              id="qa"
              value={values.quality_area}
              onChange={(e) => set("quality_area", e.target.value as QipQualityArea)}
              disabled={disabled}
              className="mt-1.5 w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
            >
              {QIP_QUALITY_AREAS.map((q) => (
                <option key={q.id} value={q.id}>
                  QA{q.id} - {q.label}
                </option>
              ))}
            </select>
            {qa && (
              <p className="text-xs text-muted-foreground mt-1.5">{qa.hint}</p>
            )}
          </div>

          <div>
            <Label htmlFor="kind">Kind <span className="text-low">*</span></Label>
            <select
              id="kind"
              value={values.kind}
              onChange={(e) => set("kind", e.target.value as QipKind)}
              disabled={disabled}
              className="mt-1.5 w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
            >
              <option value="strength">Strength (something you do well)</option>
              <option value="improvement">Improvement (something you're working on)</option>
            </select>
          </div>
        </div>

        <div>
          <Label htmlFor="status">Status</Label>
          <select
            id="status"
            value={values.status}
            onChange={(e) => set("status", e.target.value as QipStatus)}
            disabled={disabled}
            className="mt-1.5 w-full sm:w-64 rounded-md border border-border bg-background px-3 py-2 text-sm"
          >
            <option value="proposed">Proposed - thinking about it</option>
            <option value="active">Active - we're working on this</option>
            <option value="achieved">Achieved - we got there</option>
            <option value="carried_forward">Carried forward - still ongoing</option>
          </select>
        </div>
      </section>

      {/* Section 2: What and how — collapsed */}
      <CollapsibleSection
        title="Describe it"
        subtitle="What's happening now, what you want, and how you'll get there"
        open={openPlan}
        onToggle={() => setOpenPlan(!openPlan)}
      >
        <div className="space-y-4">
          <div>
            <Label htmlFor="current">Current practice</Label>
            <Textarea
              id="current"
              value={values.current_practice}
              onChange={(e) => set("current_practice", e.target.value)}
              placeholder="What already happens in the service that relates to this?"
              rows={3}
              disabled={disabled}
              className="mt-1.5"
            />
          </div>
          <div>
            <Label htmlFor="goal">Goal statement</Label>
            <Textarea
              id="goal"
              value={values.goal_statement}
              onChange={(e) => set("goal_statement", e.target.value)}
              placeholder="In plain words, what will change or improve?"
              rows={3}
              disabled={disabled}
              className="mt-1.5"
            />
          </div>
          <div>
            <Label htmlFor="strategies">Strategies</Label>
            <Textarea
              id="strategies"
              value={values.strategies}
              onChange={(e) => set("strategies", e.target.value)}
              placeholder="The steps your team will take"
              rows={3}
              disabled={disabled}
              className="mt-1.5"
            />
          </div>
          <div>
            <Label htmlFor="success">How you'll know it worked</Label>
            <Textarea
              id="success"
              value={values.success_measure}
              onChange={(e) => set("success_measure", e.target.value)}
              placeholder="What will you see, hear, or measure?"
              rows={2}
              disabled={disabled}
              className="mt-1.5"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <Label htmlFor="responsibility">Who's responsible</Label>
              <Input
                id="responsibility"
                value={values.responsibility}
                onChange={(e) => set("responsibility", e.target.value)}
                placeholder="e.g. Educational Leader"
                disabled={disabled}
                className="mt-1.5"
              />
            </div>
            <div>
              <Label htmlFor="timeframe">Timeframe</Label>
              <Input
                id="timeframe"
                value={values.timeframe_text}
                onChange={(e) => set("timeframe_text", e.target.value)}
                placeholder="e.g. By end of Term 2"
                disabled={disabled}
                className="mt-1.5"
              />
            </div>
            <div>
              <Label htmlFor="target">Target date</Label>
              <Input
                id="target"
                type="date"
                value={values.target_date}
                onChange={(e) => set("target_date", e.target.value)}
                disabled={disabled}
                className="mt-1.5"
              />
            </div>
          </div>
        </div>
      </CollapsibleSection>

      {/* Section 3: Voice — collapsed */}
      <CollapsibleSection
        title="Voice of family and child"
        subtitle="Optional. What families or children said that led to this"
        open={openVoice}
        onToggle={() => setOpenVoice(!openVoice)}
      >
        <div className="space-y-4">
          <div>
            <Label htmlFor="family">Family input</Label>
            <Textarea
              id="family"
              value={values.family_input}
              onChange={(e) => set("family_input", e.target.value)}
              placeholder="What have families told you? Paraphrase or quote with permission."
              rows={2}
              disabled={disabled}
              className="mt-1.5"
            />
          </div>
          <div>
            <Label htmlFor="child">Child voice</Label>
            <Textarea
              id="child"
              value={values.child_voice}
              onChange={(e) => set("child_voice", e.target.value)}
              placeholder="What have children said or shown that pointed to this?"
              rows={2}
              disabled={disabled}
              className="mt-1.5"
            />
          </div>
          <p className="text-xs text-muted-foreground flex items-start gap-1.5">
            <Info className="h-3 w-3 mt-0.5 shrink-0" />
            Only a line or two. Assessors want to see family and child voice
            is real, not that you wrote an essay about it.
          </p>
        </div>
      </CollapsibleSection>

      {/* Section 4: Framework linking — collapsed */}
      <CollapsibleSection
        title="Link to framework"
        subtitle="Optional. NQS elements and EYLF/MTOP/VEYLDF outcomes"
        open={openFramework}
        onToggle={() => setOpenFramework(!openFramework)}
      >
        <div className="space-y-4">
          <div>
            <Label>NQS Elements</Label>
            <Input
              value={values.nqs_elements.join(", ")}
              onChange={(e) =>
                set(
                  "nqs_elements",
                  e.target.value
                    .split(",")
                    .map((s) => s.trim())
                    .filter(Boolean),
                )
              }
              placeholder="e.g. 1.1.1, 1.2.2"
              disabled={disabled}
              className="mt-1.5"
            />
            <p className="text-xs text-muted-foreground mt-1.5">
              Comma separated. e.g. 1.1.1 is the first element of QA1.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <OutcomesField
              label="EYLF outcomes"
              values={values.eylf_outcomes}
              onChange={(v) => set("eylf_outcomes", v)}
              disabled={disabled}
            />
            <OutcomesField
              label="MTOP outcomes"
              values={values.mtop_outcomes}
              onChange={(v) => set("mtop_outcomes", v)}
              disabled={disabled}
            />
            <OutcomesField
              label="VEYLDF outcomes"
              values={values.veyldf_outcomes}
              onChange={(v) => set("veyldf_outcomes", v)}
              disabled={disabled}
            />
          </div>
        </div>
      </CollapsibleSection>

      {/* Section 5: Exceeding themes — collapsed */}
      <CollapsibleSection
        title="Exceeding themes"
        subtitle="Only tick the ones you can genuinely show in your practice"
        open={openExceeding}
        onToggle={() => setOpenExceeding(!openExceeding)}
      >
        <div className="space-y-2">
          {EXCEEDING_THEMES.map((t) => {
            const checked = values.exceeding_themes.includes(t.id);
            return (
              <label
                key={t.id}
                className="flex items-start gap-3 p-3 rounded-md border border-border hover:bg-accent/30 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={disabled}
                  onChange={() => {
                    const next = checked
                      ? values.exceeding_themes.filter((x) => x !== t.id)
                      : [...values.exceeding_themes, t.id];
                    set("exceeding_themes", next);
                  }}
                  className="mt-1"
                />
                <div className="min-w-0">
                  <div className="text-sm font-medium text-foreground">
                    {t.label}
                  </div>
                  <div className="text-xs text-muted-foreground mt-0.5">
                    {t.hint}
                  </div>
                </div>
              </label>
            );
          })}
          <p className="text-xs text-muted-foreground flex items-start gap-1.5 mt-2">
            <Info className="h-3 w-3 mt-0.5 shrink-0" />
            Exceeding requires all three themes across the QA, not the goal.
            Tick these only where this goal's practice genuinely shows them.
          </p>
        </div>
      </CollapsibleSection>
    </div>
  );
}

function CollapsibleSection({
  title,
  subtitle,
  open,
  onToggle,
  children,
}: {
  title: string;
  subtitle?: string;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  const Icon = open ? ChevronDown : ChevronRight;
  return (
    <section className="rounded-lg border border-border">
      <button
        type="button"
        onClick={onToggle}
        className="w-full flex items-center justify-between p-4 text-left hover:bg-accent/30 transition-colors"
      >
        <div>
          <div className="font-medium text-foreground">{title}</div>
          {subtitle && (
            <div className="text-xs text-muted-foreground mt-0.5">{subtitle}</div>
          )}
        </div>
        <Icon className="h-4 w-4 text-muted-foreground shrink-0" />
      </button>
      {open && <div className="px-4 pb-4 border-t border-border pt-4">{children}</div>}
    </section>
  );
}

function OutcomesField({
  label,
  values,
  onChange,
  disabled,
}: {
  label: string;
  values: string[];
  onChange: (v: string[]) => void;
  disabled?: boolean;
}) {
  return (
    <div>
      <Label className="text-sm">{label}</Label>
      <div className="flex flex-wrap gap-1 mt-1.5">
        {["1", "2", "3", "4", "5"].map((n) => {
          const on = values.includes(n);
          return (
            <button
              key={n}
              type="button"
              disabled={disabled}
              onClick={() =>
                onChange(on ? values.filter((x) => x !== n) : [...values, n])
              }
              className={`w-9 h-9 rounded-md text-sm border transition-colors ${
                on
                  ? "bg-accent text-accent-foreground border-accent font-medium"
                  : "bg-background text-muted-foreground border-border hover:border-accent"
              }`}
            >
              {n}
            </button>
          );
        })}
      </div>
    </div>
  );
}
