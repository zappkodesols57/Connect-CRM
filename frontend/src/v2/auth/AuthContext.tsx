import { createContext, use, useCallback, useEffect, useState, type ReactNode } from "react";
import { useNavigate } from "react-router";
import { api, type Portal } from "../lib/api";
import type { User } from "../types";

interface AuthState {
  user: User | null;
  loading: boolean;
  login: (username: string, password: string, portal: Portal) => Promise<User>;
  loginWithOtp: (identifier: string, code: string) => Promise<User>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    api.me().then(setUser).catch(() => setUser(null)).finally(() => setLoading(false));
  }, []);

  // Session expired while using the app → back to login, then return here
  useEffect(() => {
    const onExpired = () => {
      setUser(null);
      if (!location.pathname.endsWith("/login")) navigate(`/v2/login?next=${encodeURIComponent(location.pathname + location.search)}`, { replace: true });
    };
    window.addEventListener("auth:expired", onExpired);
    return () => window.removeEventListener("auth:expired", onExpired);
  }, [navigate]);

  const login = useCallback(async (username: string, password: string, portal: Portal) => {
    const u = await api.login(username, password, portal);
    setUser(u);
    return u;
  }, []);

  const loginWithOtp = useCallback(async (identifier: string, code: string) => {
    const u = await api.verifyOtp(identifier, code);
    setUser(u);
    return u;
  }, []);

  const logout = useCallback(async () => {
    try { await api.logout(); } finally {
      setUser(null);
      navigate("/v2/login", { replace: true });
    }
  }, [navigate]);

  return <AuthContext value={{ user, loading, login, loginWithOtp, logout }}>{children}</AuthContext>;
}

export function useAuth(): AuthState {
  const ctx = use(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
