import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";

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
import { localDb } from "../lib/db";
import { getLastResult, getLastRunAt, syncContent } from "../lib/sync";
import { JURISDICTIONS, type Jurisdiction, type SyncResult } from "../lib/types";

/**
 * Settings. Jurisdiction, theme, operating mode, content sync, and the
 * About block. Each section is small and self-contained so we can add
 * more (auto-updater, local LLM) alongside without the page getting
 * unwieldy.
 */
export function SettingsPage() {
  const {
    jurisdiction,
    setJurisdiction,
    theme,
    setTheme,
    mode,
    setMode,
    autoSyncOnStartup,
    setAutoSyncOnStartup,
    syncProgress,
    setSyncProgress,
  } = useAppStore();

  const [lastResult, setLastResult] = useState<SyncResult | null>(null);
  const [lastRunAt, setLastRunAt] = useState<Date | null>(null);
  const [localCount, setLocalCount] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refreshStatus = useCallback(async () => {
    try {
      await localDb.init();
      setLastResult(await getLastResult());
      setLastRunAt(await getLastRunAt());
      setLocalCount(await localDb.countChunks());
    } catch (err) {
      console.warn("Could not read sync status:", err);
    }
  }, []);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus, syncProgress.phase]);

  const running =
    syncProgress.phase !== "idle" &&
    syncProgress.phase !== "done" &&
    syncProgress.phase !== "error";

  const onCheckNow = async () => {
    setError(null);
    try {
      await syncContent((p) => setSyncProgress(p));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setTimeout(() => setSyncProgress({ phase: "idle" }), 1500);
    }
  };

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
        title="Content"
        description="Precedent keeps a local copy of every regulation chunk so you can browse them offline. New content is pulled from the server when available."
      >
        <div className="rounded-lg border border-border bg-muted/30 p-4 space-y-3">
          <div className="flex items-start justify-between gap-6">
            <div className="text-sm space-y-0.5">
              <div className="font-medium text-foreground">
                {localCount === null
                  ? "Checking local store..."
                  : localCount === 0
                  ? "No content stored yet"
                  : `${localCount.toLocaleString()} chunks stored locally`}
              </div>
              <div className="text-xs text-muted-foreground">
                {running
                  ? phaseMessage(syncProgress.phase, syncProgress.message)
                  : lastRunAt
                  ? `Last checked ${relative(lastRunAt)}`
                  : "Never synced"}
              </div>
              {lastResult && !running && (
                <div className="text-xs text-muted-foreground">
                  {summariseLast(lastResult)}
                </div>
              )}
              {error && !running && (
                <div className="text-xs text-low">Last error: {error}</div>
              )}
            </div>
            <button
              type="button"
              onClick={onCheckNow}
              disabled={running}
              className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-1.5 text-sm transition-colors hover:bg-accent disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${running ? "animate-spin" : ""}`}
              />
              {running ? "Checking..." : "Check now"}
            </button>
          </div>

          {running && syncProgress.phase === "downloading" && (
            <div className="h-1 w-full overflow-hidden rounded-full bg-border">
              <div
                className="h-full bg-foreground transition-all"
                style={{ width: `${Math.round((syncProgress.fraction ?? 0) * 100)}%` }}
              />
            </div>
          )}
        </div>

        <div className="flex items-center gap-3 mt-4">
          <Switch
            checked={autoSyncOnStartup}
            onCheckedChange={setAutoSyncOnStartup}
          />
          <div>
            <div className="text-sm font-medium">Check for updates on startup</div>
            <div className="text-xs text-muted-foreground">
              When Precedent opens, quietly check the server for new or changed chunks.
            </div>
          </div>
        </div>
      </Section>

      <Separator />

      <Section
        title="Operating mode"
        description="Online lets Ask reach the live model for answers. Offline uses only the local store."
      >
        <div className="flex items-center gap-3">
          <Switch
            checked={mode === "online"}
            onCheckedChange={(checked) => setMode(checked ? "online" : "offline")}
          />
          <div>
            <div className="text-sm font-medium">{mode === "online" ? "Online" : "Offline"}</div>
            <div className="text-xs text-muted-foreground">
              Offline mode disables Ask until a local model lands in a later milestone. Content browsing still works.
            </div>
          </div>
        </div>
      </Section>

      <Separator />

      <Section title="About" description="Precedent v0.1.0 for Australian ECE.">
        <ul className="text-sm text-muted-foreground space-y-1">
          <li>Compliance and curriculum interpreter</li>
          <li>Backed by the live Precedent API; local content mirror for offline browsing</li>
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

function phaseMessage(phase: string, extra?: string): string {
  switch (phase) {
    case "checking":
      return "Checking server for changes...";
    case "manifest":
      return "Comparing content against local store...";
    case "downloading":
      return extra ?? "Downloading changed chunks...";
    case "writing":
      return "Writing to local store...";
    case "done":
      return "Done.";
    case "error":
      return extra ?? "Sync failed.";
    default:
      return "";
  }
}

function summariseLast(result: SyncResult): string {
  if (!result.changed) return "No changes on the server since last sync.";
  const parts: string[] = [];
  if (result.added) parts.push(`${result.added} added`);
  if (result.updated) parts.push(`${result.updated} updated`);
  if (result.removed) parts.push(`${result.removed} removed`);
  return parts.length ? `Last change: ${parts.join(", ")}.` : "";
}

function relative(date: Date): string {
  const diffMs = Date.now() - date.getTime();
  const seconds = Math.floor(diffMs / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"} ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} day${days === 1 ? "" : "s"} ago`;
  return date.toLocaleDateString();
}
