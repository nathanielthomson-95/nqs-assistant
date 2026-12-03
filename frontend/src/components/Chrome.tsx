import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { useEffect } from "react";
import { useAppStore, applyTheme } from "../lib/store";
import { JURISDICTIONS } from "../lib/types";

/**
 * App chrome: top bar with jurisdiction pill, nav and theme toggle. The
 * frame lets content breathe at reading width while keeping the chrome
 * full-width.
 */
export function Chrome() {
  const { theme, setTheme, jurisdiction } = useAppStore();
  const location = useLocation();

  useEffect(() => {
    applyTheme(theme);
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const listener = () => applyTheme(theme);
    media.addEventListener("change", listener);
    return () => media.removeEventListener("change", listener);
  }, [theme]);

  const jurLabel =
    JURISDICTIONS.find((j) => j.code === jurisdiction)?.label ?? "No jurisdiction";

  const pages = [
    { to: "/", label: "Ask" },
    { to: "/ratio", label: "Ratio" },
    { to: "/retrieval", label: "Retrieval" },
    { to: "/evals", label: "Evals" },
  ];

  return (
    <div className="min-h-dvh flex flex-col">
      <header className="sticky top-0 z-20 border-b border-ink-100 dark:border-ink-800 bg-ink-50/90 dark:bg-ink-900/90 backdrop-blur">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center gap-3">
          <Link to="/" className="flex items-center gap-2 font-serif text-lg">
            <span className="w-7 h-7 rounded-md bg-ink-700 dark:bg-ink-200 text-gum-400 dark:text-gum-500 grid place-items-center text-xs font-bold">
              NQ
            </span>
            <span className="hidden sm:inline">NQS Assistant</span>
          </Link>

          <Link
            to="/setup"
            className="ml-auto text-xs px-2 py-1 rounded-full border border-ink-200 dark:border-ink-700 text-ink-600 dark:text-ink-300 hover:bg-ink-100 dark:hover:bg-ink-800"
            aria-label="Change jurisdiction"
            title="Change jurisdiction"
          >
            {jurisdiction ? jurisdiction : "Set jurisdiction"}
            <span className="sr-only"> ({jurLabel})</span>
          </Link>

          <button
            type="button"
            className="text-xs px-2 py-1 rounded-full border border-ink-200 dark:border-ink-700 text-ink-600 dark:text-ink-300 hover:bg-ink-100 dark:hover:bg-ink-800"
            onClick={() =>
              setTheme(theme === "dark" ? "light" : theme === "light" ? "system" : "dark")
            }
            aria-label="Cycle theme"
            title={`Theme: ${theme}`}
          >
            {theme === "dark" ? "Dark" : theme === "light" ? "Light" : "Auto"}
          </button>
        </div>

        <nav className="max-w-5xl mx-auto px-4 sm:px-6 flex gap-1 overflow-x-auto">
          {pages.map((p) => (
            <NavLink
              key={p.to}
              to={p.to}
              end={p.to === "/"}
              className={({ isActive }) =>
                `px-3 py-2 text-sm border-b-2 whitespace-nowrap ${
                  isActive
                    ? "border-gum-500 text-ink-900 dark:text-ink-50"
                    : "border-transparent text-ink-500 dark:text-ink-400 hover:text-ink-900 dark:hover:text-ink-100"
                }`
              }
            >
              {p.label}
            </NavLink>
          ))}
        </nav>
      </header>

      <main className="flex-1" key={location.pathname}>
        <Outlet />
      </main>

      <footer className="border-t border-ink-100 dark:border-ink-800 py-4 text-xs text-ink-500 dark:text-ink-400">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 flex flex-wrap gap-x-4 gap-y-1">
          <span>Not legal advice. Always check the source regulations.</span>
          <a
            href="https://github.com/nathanielthomson-95/nqs-assistant"
            target="_blank"
            rel="noreferrer noopener"
            className="underline hover:text-ink-900 dark:hover:text-ink-100"
          >
            Source on GitHub
          </a>
        </div>
      </footer>
    </div>
  );
}
