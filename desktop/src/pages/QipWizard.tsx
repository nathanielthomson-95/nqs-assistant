import { useEffect, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Sparkles, Target, ArrowRight, ArrowLeft, Check, X, Info } from "lucide-react";

import { api, ApiError } from "../lib/api";
import {
  QIP_QUALITY_AREAS,
  type QipQualityArea,
} from "../lib/types";
import { Input } from "../components/ui/input";
import { Button } from "../components/ui/button";
import { Label } from "../components/ui/label";
import { useAppStore } from "../lib/store";

/**
 * First-time QIP wizard. Three steps, deliberately short. The point is to
 * get a service past the blank page, not to produce a finished QIP.
 *
 * Rules:
 * - No AI. No prefilled text. The educator writes every title themselves.
 * - Skip at every step; nothing forces completion.
 * - In-progress state persists in localStorage so refresh does not lose
 *   typing.
 * - On finish, each chosen QA gets a goal created at status "proposed"
 *   with just the title, QA and kind. The goal shows as a red "Draft"
 *   dot on the QIP list until the educator fills in the Reg 55 body
 *   fields in the normal flow.
 *
 * The wizard is also available from a button on the QIP page as a
 * refresher once a service already has goals.
 */

type Step = "welcome" | "strengths" | "improvements" | "saving";

type WizardDrafts = {
  strengths: Partial<Record<QipQualityArea, string>>;
  improvements: Partial<Record<QipQualityArea, string>>;
};

const STORAGE_KEY = "precedent.qipWizard.inProgress";

function loadDrafts(): WizardDrafts {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { strengths: {}, improvements: {} };
    const parsed = JSON.parse(raw);
    return {
      strengths: parsed.strengths ?? {},
      improvements: parsed.improvements ?? {},
    };
  } catch {
    return { strengths: {}, improvements: {} };
  }
}

function saveDrafts(drafts: WizardDrafts) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(drafts));
  } catch {
    /* localStorage may be disabled; drafts are best-effort */
  }
}

function clearDrafts() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* no-op */
  }
}

export function QipWizardPage() {
  const navigate = useNavigate();
  const { authorName } = useAppStore();
  const [step, setStep] = useState<Step>("welcome");
  const [drafts, setDrafts] = useState<WizardDrafts>(() => loadDrafts());
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    saveDrafts(drafts);
  }, [drafts]);

  const skip = () => {
    // Don't clear drafts on skip; the user may come back to finish later.
    navigate("/qip", { replace: true });
  };

  const setStrengthTitle = (qa: QipQualityArea, title: string) => {
    setDrafts((prev) => ({
      ...prev,
      strengths: { ...prev.strengths, [qa]: title },
    }));
  };
  const setImprovementTitle = (qa: QipQualityArea, title: string) => {
    setDrafts((prev) => ({
      ...prev,
      improvements: { ...prev.improvements, [qa]: title },
    }));
  };

  const finish = async () => {
    setError(null);
    setStep("saving");
    const author = authorName || "me";
    const toCreate: Array<{ qa: QipQualityArea; kind: "strength" | "improvement"; title: string }> = [];
    for (const qa of QIP_QUALITY_AREAS.map((q) => q.id)) {
      const s = drafts.strengths[qa]?.trim();
      if (s) toCreate.push({ qa, kind: "strength", title: s });
      const i = drafts.improvements[qa]?.trim();
      if (i) toCreate.push({ qa, kind: "improvement", title: i });
    }
    if (toCreate.length === 0) {
      // Nothing to save; treat as skip.
      clearDrafts();
      navigate("/qip", { replace: true });
      return;
    }
    try {
      for (const entry of toCreate) {
        await api.createQipGoal({
          title: entry.title,
          quality_area: entry.qa,
          kind: entry.kind,
          author,
        });
      }
      clearDrafts();
      navigate("/qip", { replace: true });
    } catch (err) {
      setError(
        err instanceof ApiError ? err.detail ?? err.message : String(err),
      );
      // Rewind to the last entry step so they can retry
      setStep("improvements");
    }
  };

  return (
    <div className="mx-auto w-full max-w-2xl px-6 py-10">
      <WizardHeader step={step} onSkip={skip} />

      {error && (
        <div className="p-3 mb-4 rounded-md border border-low/40 bg-low/10 text-sm text-low">
          {error}
        </div>
      )}

      {step === "welcome" && (
        <WelcomeStep onNext={() => setStep("strengths")} />
      )}
      {step === "strengths" && (
        <StrengthsStep
          drafts={drafts.strengths}
          onChange={setStrengthTitle}
          onBack={() => setStep("welcome")}
          onNext={() => setStep("improvements")}
        />
      )}
      {step === "improvements" && (
        <ImprovementsStep
          drafts={drafts.improvements}
          onChange={setImprovementTitle}
          onBack={() => setStep("strengths")}
          onFinish={finish}
        />
      )}
      {step === "saving" && (
        <div className="p-8 text-center text-sm text-muted-foreground">
          Saving your draft goals...
        </div>
      )}
    </div>
  );
}

function WizardHeader({ step, onSkip }: { step: Step; onSkip: () => void }) {
  const stepNum =
    step === "welcome" ? 1 :
    step === "strengths" ? 2 :
    step === "improvements" ? 3 : 3;
  return (
    <header className="flex items-start justify-between gap-4 mb-6">
      <div>
        <div className="text-xs uppercase tracking-wide text-muted-foreground">
          QIP wizard &middot; Step {stepNum} of 3
        </div>
        <h1 className="font-serif text-2xl text-foreground mt-1">
          {step === "welcome" && "Let's get your QIP started"}
          {step === "strengths" && "What are you doing well?"}
          {step === "improvements" && "What are you working on?"}
          {step === "saving" && "Saving..."}
        </h1>
      </div>
      {step !== "saving" && (
        <button
          type="button"
          onClick={onSkip}
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          Skip for now
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </header>
  );
}

function WelcomeStep({ onNext }: { onNext: () => void }) {
  return (
    <div className="space-y-5">
      <p className="text-sm text-foreground">
        A QIP sits at seven Quality Areas. You do not need a goal in every area.
        In the next two steps you will pick the areas you want to speak to and
        write a short title for each.
      </p>
      <p className="text-sm text-foreground">
        Nothing here will write your goal for you. The wizard gets you past the
        blank page; the thinking stays yours.
      </p>
      <div className="rounded-md border border-border bg-accent/20 p-3 flex items-start gap-2">
        <Info className="h-4 w-4 text-foreground mt-0.5 shrink-0" />
        <div className="text-sm text-foreground">
          Each entry saves as a draft (red dot on the QIP list) until you fill
          in current practice, goal statement, strategies and success measure.
          Come back to any of them later; nothing is final.
        </div>
      </div>
      <div className="flex items-center justify-end gap-2 pt-2">
        <Button onClick={onNext} className="gap-2">
          Start
          <ArrowRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

function StrengthsStep({
  drafts,
  onChange,
  onBack,
  onNext,
}: {
  drafts: Partial<Record<QipQualityArea, string>>;
  onChange: (qa: QipQualityArea, v: string) => void;
  onBack: () => void;
  onNext: () => void;
}) {
  return (
    <QaPickStep
      icon={Sparkles}
      intro="Pick the Quality Areas where your service genuinely does well. For each one you tick, write one short title for the strength. Skip any you are not sure about."
      drafts={drafts}
      onChange={onChange}
      onBack={onBack}
      onNext={onNext}
      nextLabel="Next"
    />
  );
}

function ImprovementsStep({
  drafts,
  onChange,
  onBack,
  onFinish,
}: {
  drafts: Partial<Record<QipQualityArea, string>>;
  onChange: (qa: QipQualityArea, v: string) => void;
  onBack: () => void;
  onFinish: () => void;
}) {
  return (
    <QaPickStep
      icon={Target}
      intro="Now the areas you are working on. Pick the Quality Areas where you want to lift practice and write a short title for each. Again, skip any you are not sure about yet."
      drafts={drafts}
      onChange={onChange}
      onBack={onBack}
      onNext={onFinish}
      nextLabel="Finish"
      nextIcon={Check}
    />
  );
}

function QaPickStep({
  icon: Icon,
  intro,
  drafts,
  onChange,
  onBack,
  onNext,
  nextLabel,
  nextIcon,
}: {
  icon: React.ComponentType<{ className?: string }>;
  intro: string;
  drafts: Partial<Record<QipQualityArea, string>>;
  onChange: (qa: QipQualityArea, v: string) => void;
  onBack: () => void;
  onNext: () => void;
  nextLabel: string;
  nextIcon?: React.ComponentType<{ className?: string }>;
}) {
  const NextIcon = nextIcon ?? ArrowRight;
  return (
    <div className="space-y-5">
      <p className="text-sm text-foreground">{intro}</p>
      <ul className="space-y-2">
        {QIP_QUALITY_AREAS.map((qa) => {
          const value = drafts[qa.id] ?? "";
          const picked = value.length > 0;
          return (
            <li
              key={qa.id}
              className={`rounded-md border p-3 transition-colors ${
                picked ? "border-accent bg-accent/10" : "border-border"
              }`}
            >
              <div className="flex items-start gap-3">
                <Icon className="h-4 w-4 text-foreground mt-1 shrink-0" />
                <div className="min-w-0 flex-1">
                  <Label htmlFor={`qa-${qa.id}`} className="text-sm">
                    QA{qa.id} &middot; {qa.label}
                  </Label>
                  <p className="text-xs text-muted-foreground mt-0.5">{qa.hint}</p>
                  <Input
                    id={`qa-${qa.id}`}
                    value={value}
                    onChange={(e) => onChange(qa.id, e.target.value)}
                    placeholder="Short title for this area (leave blank to skip)"
                    className="mt-2"
                  />
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      <div className="flex items-center justify-between pt-2">
        <Button variant="ghost" onClick={onBack} className="gap-1">
          <ArrowLeft className="h-4 w-4" />
          Back
        </Button>
        <div className="flex items-center gap-2">
          <Link to="/qip" className="text-sm text-muted-foreground hover:text-foreground">
            Save progress &amp; close
          </Link>
          <Button onClick={onNext} className="gap-2">
            {nextLabel}
            <NextIcon className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
