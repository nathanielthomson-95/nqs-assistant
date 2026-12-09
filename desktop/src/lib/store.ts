/**
 * Precedent app state.
 *
 * Only the handful of things that need to live across the session:
 * jurisdiction, theme, online/offline preference, command palette open.
 * Everything else is page-local.
 */

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Jurisdiction } from "./types";

type Theme = "light" | "dark" | "system";
type Mode = "online" | "offline";

interface AppState {
  jurisdiction: Jurisdiction | null;
  setJurisdiction: (j: Jurisdiction | null) => void;

  theme: Theme;
  setTheme: (t: Theme) => void;

  mode: Mode;
  setMode: (m: Mode) => void;

  // Not persisted; transient UI.
  commandOpen: boolean;
  setCommandOpen: (open: boolean) => void;

  sidebarCollapsed: boolean;
  setSidebarCollapsed: (v: boolean) => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      jurisdiction: null,
      setJurisdiction: (j) => set({ jurisdiction: j }),

      theme: "system",
      setTheme: (t) => set({ theme: t }),

      /* v1 shell is online-only against Fly. The toggle is already here
         so the setting survives when the local backend lands in Phase 2. */
      mode: "online",
      setMode: (m) => set({ mode: m }),

      commandOpen: false,
      setCommandOpen: (commandOpen) => set({ commandOpen }),

      sidebarCollapsed: false,
      setSidebarCollapsed: (sidebarCollapsed) => set({ sidebarCollapsed }),
    }),
    {
      name: "precedent-prefs",
      partialize: (state) => ({
        jurisdiction: state.jurisdiction,
        theme: state.theme,
        mode: state.mode,
        sidebarCollapsed: state.sidebarCollapsed,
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
