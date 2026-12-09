import { useEffect } from "react";
import { Outlet } from "react-router-dom";
import { Sidebar } from "../components/Sidebar";
import { StatusBar } from "../components/StatusBar";
import { CommandPalette } from "../components/CommandPalette";
import { useAppStore, applyTheme } from "../lib/store";
import { useAutoSync } from "../hooks/useAutoSync";

/**
 * The main window shell. Sidebar on the left, scrollable content area in
 * the middle, status bar across the bottom. Command palette is mounted
 * once at this level so Ctrl+K works from any page.
 */
export function AppLayout() {
  const theme = useAppStore((s) => s.theme);

  useEffect(() => {
    applyTheme(theme);
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const listener = () => applyTheme(theme);
    media.addEventListener("change", listener);
    return () => media.removeEventListener("change", listener);
  }, [theme]);

  useAutoSync();

  return (
    <div className="flex h-screen w-screen flex-col bg-background text-foreground">
      <div className="flex flex-1 overflow-hidden">
        <Sidebar />
        <main className="flex-1 overflow-y-auto">
          <Outlet />
        </main>
      </div>
      <StatusBar />
      <CommandPalette />
    </div>
  );
}
