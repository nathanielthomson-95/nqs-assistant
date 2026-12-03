// A small zustand store, only for the two bits of state that need to live
// across screens: the chosen jurisdiction (set once in setup) and the
// dark-mode preference. Everything else is page-local.

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Jurisdiction } from "./types";

type Theme = "light" | "dark" | "system";

interface AppState {
  jurisdiction: Jurisdiction | null;
  setJurisdiction: (j: Jurisdiction | null) => void;

  theme: Theme;
  setTheme: (t: Theme) => void;

  rewriteByDefault: boolean;
  setRewriteByDefault: (v: boolean) => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      jurisdiction: null,
      setJurisdiction: (j) => set({ jurisdiction: j }),

      theme: "system",
      setTheme: (t) => set({ theme: t }),

      rewriteByDefault: false,
      setRewriteByDefault: (v) => set({ rewriteByDefault: v }),
    }),
    { name: "nqs-prefs" },
  ),
);

export function applyTheme(theme: Theme) {
  const root = document.documentElement;
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const dark = theme === "dark" || (theme === "system" && prefersDark);
  root.classList.toggle("dark", dark);
}
