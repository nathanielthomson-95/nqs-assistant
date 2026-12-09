/**
 * Auto-sync on app start.
 *
 * Runs once per app session, iff the user's preference is on. Fires and
 * forgets; failures are recorded in syncProgress but never block the UI.
 * The ref guard stops a React.StrictMode double-mount from kicking off
 * two syncs in dev.
 */
import { useEffect, useRef } from "react";
import { useAppStore } from "../lib/store";
import { syncContent } from "../lib/sync";

export function useAutoSync() {
  const autoSyncOnStartup = useAppStore((s) => s.autoSyncOnStartup);
  const setSyncProgress = useAppStore((s) => s.setSyncProgress);
  const started = useRef(false);

  useEffect(() => {
    if (!autoSyncOnStartup) return;
    if (started.current) return;
    started.current = true;

    void syncContent((p) => setSyncProgress(p)).catch((err) => {
      // The sync service already reports a progress event with phase
      // "error"; we just swallow the throw so it doesn't surface as an
      // unhandled rejection in the Tauri webview console.
      console.warn("Startup sync failed:", err);
    });
  }, [autoSyncOnStartup, setSyncProgress]);
}
