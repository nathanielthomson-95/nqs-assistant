/**
 * Update-available prompt.
 *
 * Shown as a compact dialog on startup when useUpdateCheck has stashed
 * a pending update in the store. The user can:
 *
 * - Install now: downloads, verifies signature, installs, restarts.
 * - Later: dismisses the dialog for this session only. The next startup
 *   check will surface the update again.
 *
 * Download progress is shown as a simple percentage; Tauri's updater
 * plugin gives us chunk events that we aggregate against the total
 * content-length.
 */
import { useState } from "react";
import { Download, X, Loader2 } from "lucide-react";

import { Button } from "./ui/button";
import { useAppStore } from "../lib/store";

export function UpdatePrompt() {
  const availableUpdate = useAppStore((s) => s.availableUpdate);
  const setAvailableUpdate = useAppStore((s) => s.setAvailableUpdate);

  const [installing, setInstalling] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!availableUpdate) return null;

  const onInstall = async () => {
    setInstalling(true);
    setError(null);
    try {
      let downloaded = 0;
      let total = 0;
      await availableUpdate.raw.downloadAndInstall((event: {
        event: "Started" | "Progress" | "Finished";
        data?: { contentLength?: number; chunkLength?: number };
      }) => {
        if (event.event === "Started") {
          total = event.data?.contentLength ?? 0;
          setProgress(total > 0 ? 0 : null);
        } else if (event.event === "Progress") {
          downloaded += event.data?.chunkLength ?? 0;
          if (total > 0) setProgress(Math.min(100, Math.round((downloaded / total) * 100)));
        } else if (event.event === "Finished") {
          setProgress(100);
        }
      });
      const { relaunch } = await import("@tauri-apps/plugin-process");
      await relaunch();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setInstalling(false);
    }
  };

  const onLater = () => {
    if (installing) return;
    setAvailableUpdate(null);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 grid place-items-center bg-black/40 px-4"
    >
      <div className="w-full max-w-md rounded-lg border border-border bg-background p-6 shadow-lg">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-serif text-lg text-foreground">
              Precedent {availableUpdate.version} is available
            </h2>
            <p className="text-sm text-muted-foreground mt-1">
              You're on {availableUpdate.currentVersion}. Install now and
              Precedent will relaunch.
            </p>
          </div>
          {!installing && (
            <button
              type="button"
              onClick={onLater}
              className="text-muted-foreground hover:text-foreground"
              aria-label="Dismiss"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {availableUpdate.body && !installing && (
          <div className="mt-3 max-h-40 overflow-y-auto rounded-md border border-border bg-muted/30 p-3 text-xs text-foreground/80 whitespace-pre-wrap">
            {availableUpdate.body}
          </div>
        )}

        {installing && (
          <div className="mt-4 space-y-2">
            <div className="flex items-center gap-2 text-sm text-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              {progress === null
                ? "Downloading..."
                : progress < 100
                ? `Downloading ${progress}%`
                : "Installing..."}
            </div>
            {progress !== null && (
              <div className="h-1 w-full overflow-hidden rounded-full bg-border">
                <div
                  className="h-full bg-foreground transition-all"
                  style={{ width: `${progress}%` }}
                />
              </div>
            )}
          </div>
        )}

        {error && (
          <div className="mt-3 text-xs text-low">{error}</div>
        )}

        {!installing && (
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={onLater}>
              Later
            </Button>
            <Button size="sm" onClick={onInstall} className="gap-2">
              <Download className="h-4 w-4" />
              Install now
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
