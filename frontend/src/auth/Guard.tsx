import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router";
import { homeFor } from "../lib/constants";
import type { Role } from "../lib/types";
import { useAuth } from "./AuthContext";

export function Guard({ roles, children }: { roles?: Role[]; children: ReactNode }) {
  const { user, loading, signedOut } = useAuth();
  const loc = useLocation();
  if (loading) return <div className="cc-page-loading" role="status">Loading…</div>;
  if (!user && signedOut) return <Navigate to="/login" replace />;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />;
  if (roles && !roles.includes(user.role as Role)) return <Navigate to={homeFor(user.role as Role)} replace />;
  return <>{children}</>;
}
