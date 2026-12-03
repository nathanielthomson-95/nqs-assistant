import { createBrowserRouter, Navigate, RouterProvider } from "react-router-dom";
import { Chrome } from "./components/Chrome";
import { AskPage } from "./pages/Ask";
import { SetupPage } from "./pages/Setup";
import { RatioPage } from "./pages/Ratio";
import { RetrievalPage } from "./pages/Retrieval";
import { EvalsPage } from "./pages/Evals";
import { useAppStore } from "./lib/store";

/**
 * The router is deliberately flat: five pages, one chrome. Tab navigation
 * matches the Information Architecture a director needs: ask first,
 * ratio calculator alongside, then the inspectable surfaces that the
 * technically curious will click into.
 */
const router = createBrowserRouter([
  {
    element: <Chrome />,
    children: [
      { path: "/", element: <RequireJurisdictionOrRedirect><AskPage /></RequireJurisdictionOrRedirect> },
      { path: "/setup", element: <SetupPage /> },
      { path: "/ratio", element: <RatioPage /> },
      { path: "/retrieval", element: <RetrievalPage /> },
      { path: "/evals", element: <EvalsPage /> },
      { path: "*", element: <Navigate to="/" replace /> },
    ],
  },
]);

export function App() {
  return <RouterProvider router={router} />;
}

/**
 * First-visit redirect to /setup, so new visitors see the jurisdiction
 * picker before the main page. After that, the header pill lets them
 * change it without leaving the page.
 */
function RequireJurisdictionOrRedirect({ children }: { children: React.ReactNode }) {
  const jurisdiction = useAppStore((s) => s.jurisdiction);
  // Null is also a valid choice ("I'll use the base regs"); we only redirect
  // on genuine first-visit, when persistence has not yet written to storage.
  const hasVisited = typeof window !== "undefined" && localStorage.getItem("nqs-prefs");
  if (!hasVisited && !jurisdiction) {
    return <Navigate to="/setup" replace />;
  }
  return <>{children}</>;
}
