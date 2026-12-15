import { lazy, Suspense } from "react";
import { Link, Route, Routes } from "react-router";
import { useAuth } from "./auth/AuthContext";
import { HomeRedirect, RequireRole } from "./auth/RequireRole";
import { AppShell } from "./components/AppShell";
import { INTERNAL_ROLES, LEADS, MANAGERS } from "./lib/constants";
import LoginPage from "./pages/LoginPage";

// Each page is its own chunk
const CalendarPage = lazy(() => import("./calendar/CalendarPage").then((m) => ({ default: m.CalendarPage })));
const CreativePage = lazy(() => import("./pages/CreativePage"));
const AdminPage = lazy(() => import("./pages/AdminPage"));
const OnboardingPage = lazy(() => import("./pages/OnboardingPage"));
const UsersRolesPage = lazy(() => import("./pages/UsersRolesPage"));
const PortalPage = lazy(() => import("./pages/PortalPage"));

function CalendarRoute() {
  const { user } = useAuth();
  if (!user) return null;
  const r = (user.role ?? "admin").toLowerCase();
  const calUser = {
    id: user.id,
    name: user.name || user.username,
    initials: (user.name || user.username || "U").slice(0, 2).toUpperCase(),
    role: (r === "employee" ? "employee" : r === "client" ? "client" : r === "manager" ? "manager" : "admin") as "admin" | "manager" | "employee" | "client",
    roleLabel: user.role || "Admin",
    color: "#4F46E5",
    clientId: (user as unknown as { clientId?: string | number | null }).clientId != null ? String((user as unknown as { clientId?: string | number | null }).clientId) : undefined,
  };
  return <CalendarPage user={calUser} />;
}

const Loading = () => <div className="page-loading" role="status">Loading…</div>;

export default function App() {
  return (
    <Suspense fallback={<Loading />}>
      <Routes>
        <Route path="/" element={<HomeRedirect />} />
        <Route path="/login" element={<LoginPage />} />

        {/* Internal team: sidebar layout */}
        <Route element={<RequireRole roles={INTERNAL_ROLES}><AppShell /></RequireRole>}>
          <Route path="/calendar" element={<CalendarRoute />} />
          <Route path="/creative/:id" element={<CreativePage />} />
          <Route path="/admin" element={<RequireRole roles={MANAGERS}><AdminPage /></RequireRole>} />
          <Route path="/onboarding" element={<RequireRole roles={LEADS}><OnboardingPage /></RequireRole>} />
          <Route path="/users" element={<RequireRole roles={["admin"]}><UsersRolesPage /></RequireRole>} />
        </Route>

        {/* Clients only */}
        <Route path="/portal" element={<RequireRole roles={["client"]}><PortalPage /></RequireRole>} />

        <Route path="*" element={<main className="content"><h1>Page not found</h1><Link to="/">Go home</Link></main>} />
      </Routes>
    </Suspense>
  );
}
