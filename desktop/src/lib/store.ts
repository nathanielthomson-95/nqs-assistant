/**
 * Precedent app state.
 *
 * Only the handful of things that need to live across the session:
 * jurisdiction, theme, online/offline preference, command palette open,
 * and the content-sync preference.
 *
 * Transient sync progress lives here too but isn't persisted; the last
 * durable result is hydrated from SQLite in the Settings page.
 */

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Jurisdiction, SyncProgress } from "./types";

type Theme = "light" | "dark" | "system";
type Mode = "online" | "offline";

interface AppState {
  jurisdiction: Jurisdiction | null;
  setJurisdiction: (j: Jurisdiction | null) => void;

  theme: Theme;
  setTheme: (t: Theme) => void;

  mode: Mode;
  setMode: (m: Mode) => void;

  autoSyncOnStartup: boolean;
  setAutoSyncOnStartup: (v: boolean) => void;

  /** Name used as the author on new reflections. Settable in Settings so
   * the reflection form doesn't ask every time. */
  authorName: string;
  setAuthorName: (name: string) => void;

  // Transient, not persisted.
  commandOpen: boolean;
  setCommandOpen: (open: boolean) => void;

  sidebarCollapsed: boolean;
  setSidebarCollapsed: (v: boolean) => void;

  syncProgress: SyncProgress;
  setSyncProgress: (p: SyncProgress) => void;

  /** Non-null when the updater found a newer signed release.
   * `raw` is the Tauri plugin's Update object kept opaque so we don't
   * import @tauri-apps/plugin-updater types at module-top. */
  availableUpdate: AvailableUpdate | null;
  setAvailableUpdate: (u: AvailableUpdate | null) => void;
}

export interface AvailableUpdate {
  version: string;
  currentVersion: string;
  date: string | null;
  body: string;
  /** Opaque passthrough of Tauri's Update object. Typed loosely so
   * callers can pass their own event-shape callback without a cast;
   * the only method we actually invoke is `downloadAndInstall`. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  raw: { downloadAndInstall: (onEvent?: any) => Promise<void> };
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      jurisdiction: null,
      setJurisdiction: (j) => set({ jurisdiction: j }),

      theme: "system",
      setTheme: (t) => set({ theme: t }),

      /* Online toggles whether Ask reaches the live model. Content sync
         runs regardless, as long as there's a reachable backend; a user
         who is fully offline simply won't get new chunks until they are. */
      mode: "online",
      setMode: (m) => set({ mode: m }),

      autoSyncOnStartup: true,
      setAutoSyncOnStartup: (autoSyncOnStartup) => set({ autoSyncOnStartup }),

      authorName: "",
      setAuthorName: (authorName) => set({ authorName }),

      commandOpen: false,
      setCommandOpen: (commandOpen) => set({ commandOpen }),

      sidebarCollapsed: false,
      setSidebarCollapsed: (sidebarCollapsed) => set({ sidebarCollapsed }),

      syncProgress: { phase: "idle" },
      setSyncProgress: (syncProgress) => set({ syncProgress }),

      availableUpdate: null,
      setAvailableUpdate: (availableUpdate) => set({ availableUpdate }),
    }),
    {
      name: "precedent-prefs",
      partialize: (state) => ({
        jurisdiction: state.jurisdiction,
        theme: state.theme,
        mode: state.mode,
        sidebarCollapsed: state.sidebarCollapsed,
        autoSyncOnStartup: state.autoSyncOnStartup,
        authorName: state.authorName,
      }),
    },
  ),
);

export function applyTheme(theme: Theme) {
  const root = document.documentElement;
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const dark = theme === "dark" || (theme === "system" && prefersDark);
  root.classList.toggle("dark", dark);
}
