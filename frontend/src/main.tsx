import { StrictMode, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, Navigate, RouterProvider } from "react-router";
import { AuthProvider, useAuth } from "./auth/AuthContext";
import { Guard } from "./auth/Guard";
import { AppShell } from "./layout/AppShell";
import { homeFor } from "./lib/constants";
import type { Role } from "./lib/types";
import LoginPage from "./pages/LoginPage";
import { HelpPage, PrivacyPage, TermsPage } from "./pages/LegalPages";
import { CalendarRoute } from "./pages/CalendarPage";
import { ClientCalendarPage, ClientPage, ClientsListPage } from "./pages/ClientPages";
const OnboardingPage = lazy(() => import("./pages/OnboardingPage"));
import { ApprovalsPage, MyTasksPage, NotFoundPage, RejectedPage, SearchPage, TaskListPage } from "./pages/WorkPages";
import "./styles/app.css";
import "./styles/task.css";
import "./styles/login.css";

const OverviewPage = lazy(() => import("./pages/OverviewPage"));
const PortalPage = lazy(() => import("./pages/PortalPage"));
const ChatPage = lazy(() => import("./pages/ChatPage"));
const TeamPage = lazy(() => import("./pages/TeamPage"));
const ProfilePage = lazy(() => import("./pages/ProfilePage"));
const SettingsPage = lazy(() => import("./pages/SettingsPage"));

const INTERNAL: Role[] = ["admin", "manager", "employee"];

function Home() {
  const { user } = useAuth();
  return <Navigate to={user ? homeFor(user.role as Role) : "/login"} replace />;
}

const lazyPage = (el: React.ReactNode) => <Suspense fallback={<div className="cc-page-loading">Loading…</div>}>{el}</Suspense>;

const router = createBrowserRouter([
  { path: "/login", element: <LoginPage /> },
  { path: "/privacy", element: <PrivacyPage /> },
  { path: "/terms", element: <TermsPage /> },
  { path: "/help", element: <HelpPage /> },
  {
    element: <Guard><AppShell /></Guard>,
    children: [
      { index: true, element: <Home /> },
      { path: "overview", element: <Guard roles={INTERNAL}>{lazyPage(<OverviewPage />)}</Guard> },
      { path: "profile", element: lazyPage(<ProfilePage />) },
      { path: "settings", element: lazyPage(<SettingsPage />) },
      { path: "calendar", element: <CalendarRoute /> },
      { path: "clients", element: <Guard roles={INTERNAL}><ClientsListPage /></Guard> },
      { path: "clients/new", element: <Guard roles={INTERNAL}><OnboardingPage /></Guard> },
      { path: "clients/:id/edit", element: <Guard roles={INTERNAL}><OnboardingPage /></Guard> },
      { path: "v2/onboarding", element: <Guard roles={INTERNAL}><OnboardingPage /></Guard> },
      { path: "clients/:id", element: <Guard roles={INTERNAL}><ClientPage tab="overview" /></Guard> },
      { path: "clients/:id/calendars", element: <Guard roles={INTERNAL}><ClientPage tab="calendars" /></Guard> },
      { path: "clients/:id/calendar/:month", element: <Guard roles={INTERNAL}><ClientCalendarPage /></Guard> },
      { path: "my-tasks", element: <Guard roles={INTERNAL}><MyTasksPage /></Guard> },
      { path: "approvals", element: <Guard roles={INTERNAL}><ApprovalsPage /></Guard> },
      { path: "rejected", element: <Guard roles={INTERNAL}><RejectedPage /></Guard> },
      { path: "tasks", element: <Guard roles={INTERNAL}><TaskListPage /></Guard> },
      { path: "search", element: <Guard roles={INTERNAL}><SearchPage /></Guard> },
      { path: "chat", element: <Guard roles={INTERNAL}>{lazyPage(<ChatPage />)}</Guard> },
      { path: "team", element: <Guard roles={INTERNAL}>{lazyPage(<TeamPage />)}</Guard> },
      { path: "portal", element: <Guard roles={["client"]}>{lazyPage(<PortalPage />)}</Guard> },
      { path: "*", element: <NotFoundPage /> }
    ]
  }
]);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>
  </StrictMode>
);
