import { Separator } from "../components/ui/separator";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../components/ui/select";
import { Switch } from "../components/ui/switch";
import { useAppStore, applyTheme } from "../lib/store";
import { JURISDICTIONS, type Jurisdiction } from "../lib/types";

/**
 * Settings. One scroll, small sections. Intentionally sparse in v1
 * because the forthcoming offline mode and auto-update preferences
 * get sections of their own once the plumbing lands.
 */
export function SettingsPage() {
  const { jurisdiction, setJurisdiction, theme, setTheme, mode, setMode } = useAppStore();

  return (
    <div className="mx-auto w-full max-w-2xl px-6 py-8 space-y-8">
      <div>
        <h1 className="font-serif text-2xl text-foreground">Settings</h1>
        <p className="text-sm text-muted-foreground">
          Preferences for Precedent. Changes save as you make them.
        </p>
      </div>

      <Section
        title="Jurisdiction"
        description="Decides which Chapter 7 variations are in scope for retrieval. Can be changed any time from the command palette too."
      >
        <Select
          value={jurisdiction ?? "none"}
          onValueChange={(v) =>
            setJurisdiction(v === "none" ? null : (v as Jurisdiction))
          }
        >
          <SelectTrigger className="w-72">
            <SelectValue placeholder="Not set" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">Not set &mdash; base regulations only</SelectItem>
            {JURISDICTIONS.map((j) => (
              <SelectItem key={j.code} value={j.code}>
                {j.code} &mdash; {j.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Section>

      <Separator />

      <Section title="Appearance" description="Follow your system or pick a theme explicitly.">
        <div className="flex gap-2">
          {(["light", "dark", "system"] as const).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => {
                setTheme(option);
                applyTheme(option);
              }}
              className={`rounded-md border px-3 py-1.5 text-sm transition-colors ${
                theme === option
                  ? "border-ring bg-accent text-accent-foreground"
                  : "border-border bg-background hover:bg-accent"
              }`}
            >
              {option[0].toUpperCase() + option.slice(1)}
            </button>
          ))}
        </div>
      </Section>

      <Separator />

      <Section
        title="Operating mode"
        description="Online uses the live Precedent cloud backend. Offline (coming in a later phase) runs everything locally with no network calls."
      >
        <div className="flex items-center gap-3">
          <Switch
            checked={mode === "online"}
            onCheckedChange={(checked) => setMode(checked ? "online" : "offline")}
            disabled
          />
          <div>
            <div className="text-sm font-medium">{mode === "online" ? "Online" : "Offline"}</div>
            <div className="text-xs text-muted-foreground">
              Offline mode ships in a later phase. For now, Precedent requires an internet connection.
            </div>
          </div>
        </div>
      </Section>

      <Separator />

      <Section title="About" description="Precedent v0.1.0 for Australian ECE.">
        <ul className="text-sm text-muted-foreground space-y-1">
          <li>Compliance and curriculum interpreter</li>
          <li>Backed by the live Precedent API during the v1 shell</li>
          <li>
            <a
              href="https://github.com/nathanielthomson-95/nqs-assistant"
              target="_blank"
              rel="noreferrer"
              className="underline hover:text-foreground"
            >
              Source on GitHub
            </a>
          </li>
        </ul>
      </Section>
    </div>
  );
}

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-sm font-medium text-foreground">{title}</h2>
        {description && (
          <p className="text-xs text-muted-foreground mt-0.5">{description}</p>
        )}
      </div>
      {children}
    </section>
  );
}
