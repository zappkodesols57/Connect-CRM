import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { api } from "../lib/api";
import { ApiError } from "../lib/http";
import type { Me } from "../lib/types";

interface AuthState { user: Me | null; loading: boolean; signedOut: boolean; login: (u: string, p: string, remember: boolean) => Promise<Me>; logout: () => Promise<void> }
const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const [signedOut, setSignedOut] = useState(false); // chose "Sign out": the next sign-in starts on the home page

  useEffect(() => {
    api.me().then(setUser, (e) => { if (!(e instanceof ApiError) || e.status !== 403) console.warn(e); setUser(null); }).finally(() => setLoading(false));
    const expired = () => setUser(null);
    window.addEventListener("auth:expired", expired);
    return () => window.removeEventListener("auth:expired", expired);
  }, []);

  const login = useCallback(async (u: string, p: string, remember: boolean) => {
    const me = await api.login(u, p, remember);
    setUser(me);
    setSignedOut(false);
    return me;
  }, []);
  const logout = useCallback(async () => {
    await api.logout().catch(() => undefined);
    setSignedOut(true);
    setUser(null);
  }, []);

  const value = useMemo(() => ({ user, loading, signedOut, login, logout }), [user, loading, signedOut, login, logout]);
  return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth() {
  const ctx = use(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}

/** Signed-in user (only inside guarded routes). */
export function useMe(): Me {
  const { user } = useAuth();
  if (!user) throw new Error("Not signed in");
  return user;
}
