import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router";
import { ROLE_HOME } from "../lib/constants";
import type { Role } from "../types";
import { useAuth } from "./AuthContext";

/**
 * Route guard. Not signed in → /login. Wrong role → the user's own home.
 * Django checks the same rules on every API call; this only keeps navigation tidy.
 */
function normalizeRole(role?: string, isSuperuser?: boolean): Role {
  if (isSuperuser) return "admin";
  const r = (role ?? "").toLowerCase();
  if (r === "employee") return "editor";
  if (r in ROLE_HOME) return r as Role;
  return "admin";
}

export function RequireRole({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <div className="page-loading" role="status">Loading…</div>;
  if (!user) return <Navigate to={`/v2/login?next=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  const role = normalizeRole(user.role, (user as unknown as { is_superuser?: boolean }).is_superuser);
  if (!roles.includes(role)) return <Navigate to={ROLE_HOME[role] ?? "/v2/admin"} replace />;
  return children;
}

/** "/" sends each user to their own panel. */
export function HomeRedirect() {
  const { user, loading } = useAuth();
  if (loading) return <div className="page-loading" role="status">Loading…</div>;
  return <Navigate to={user ? (ROLE_HOME[normalizeRole(user.role, (user as unknown as { is_superuser?: boolean }).is_superuser)] ?? "/v2/admin") : "/v2/login"} replace />;
}
