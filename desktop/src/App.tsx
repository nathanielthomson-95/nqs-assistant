import { createBrowserRouter, Navigate, RouterProvider } from "react-router-dom";
import { AppLayout } from "./layouts/AppLayout";
import { AskPage } from "./pages/Ask";
import { RatioPage } from "./pages/Ratio";
import { ReflectionsPage } from "./pages/Reflections";
import { ReflectionNewPage } from "./pages/ReflectionNew";
import { ReflectionDetailPage } from "./pages/ReflectionDetail";
import { QipPage } from "./pages/Qip";
import { QipNewPage } from "./pages/QipNew";
import { QipDetailPage } from "./pages/QipDetail";
import { QipWizardPage } from "./pages/QipWizard";
import { ObservationsPage } from "./pages/Observations";
import { ObservationNewPage } from "./pages/ObservationNew";
import { ObservationDetailPage } from "./pages/ObservationDetail";
import { SettingsPage } from "./pages/Settings";

/**
 * Router.
 *
 * Reflections has three nested pages (list, new, detail) so the router
 * grows accordingly. Everything else remains flat; placeholders for the
 * rest live as "coming soon" rows in the sidebar.
 */
const router = createBrowserRouter([
  {
    element: <AppLayout />,
    children: [
      { path: "/", element: <AskPage /> },
      { path: "/ratio", element: <RatioPage /> },
      { path: "/reflections", element: <ReflectionsPage /> },
      { path: "/reflections/new", element: <ReflectionNewPage /> },
      { path: "/reflections/:id", element: <ReflectionDetailPage /> },
      { path: "/observations", element: <ObservationsPage /> },
      { path: "/observations/new", element: <ObservationNewPage /> },
      { path: "/observations/:id", element: <ObservationDetailPage /> },
      { path: "/qip", element: <QipPage /> },
      { path: "/qip/wizard", element: <QipWizardPage /> },
      { path: "/qip/new", element: <QipNewPage /> },
      { path: "/qip/:id", element: <QipDetailPage /> },
      { path: "/settings", element: <SettingsPage /> },
      { path: "*", element: <Navigate to="/" replace /> },
    ],
  },
]);

export default function App() {
  return <RouterProvider router={router} />;
}
