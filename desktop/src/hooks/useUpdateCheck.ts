/**
 * Startup update check.
 *
 * On first mount (per app session), ask Tauri's updater plugin whether
 * a newer signed release exists. If one does, surface it via
 * useAppStore so the AppLayout can render the prompt dialog; the user
 * decides whether to download and install.
 *
 * Failures are silent to the UI. An educator opening the app has no
 * remedy for "could not reach GitHub", and a red error banner on
 * startup would be more alarming than useful. We log to the console
 * so the issue can be seen in devtools.
 *
 * The ref guard stops a React.StrictMode double-mount from firing two
 * checks back-to-back in dev.
 */
import { useEffect, useRef } from "react";

import { useAppStore } from "../lib/store";

export function useUpdateCheck() {
  const setAvailableUpdate = useAppStore((s) => s.setAvailableUpdate);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    void (async () => {
      try {
        // Imported dynamically so dev `vite` doesn't fail when run
        // outside Tauri (e.g. plain browser preview of the frontend).
        const { check } = await import("@tauri-apps/plugin-updater");
        const update = await check();
        if (update) {
          setAvailableUpdate({
            version: update.version,
            currentVersion: update.currentVersion,
            date: update.date ?? null,
            body: update.body ?? "",
            raw: update,
          });
        }
      } catch (err) {
        console.warn("Update check failed:", err);
      }
    })();
  }, [setAvailableUpdate]);
}
