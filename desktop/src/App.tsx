import { createBrowserRouter, Navigate, RouterProvider } from "react-router-dom";
import { AppLayout } from "./layouts/AppLayout";
import { AskPage } from "./pages/Ask";
import { RatioPage } from "./pages/Ratio";
import { SettingsPage } from "./pages/Settings";

/**
 * Router.
 *
 * Deliberately flat. Three pages in v1; placeholders for the rest live
 * as "coming soon" rows in the sidebar.
 */
const router = createBrowserRouter([
  {
    element: <AppLayout />,
    children: [
      { path: "/", element: <AskPage /> },
      { path: "/ratio", element: <RatioPage /> },
      { path: "/settings", element: <SettingsPage /> },
      { path: "*", element: <Navigate to="/" replace /> },
    ],
  },
]);

export default function App() {
  return <RouterProvider router={router} />;
}
