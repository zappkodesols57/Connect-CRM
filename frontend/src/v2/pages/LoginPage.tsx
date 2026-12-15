import { useActionState, useState } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router";
import { useAuth } from "../auth/AuthContext";
import { Icon, PlatformTag, Progress, type IconName } from "../components/ui";
import { api, OTP_LOGIN, USE_MOCKS, type Portal } from "../lib/api";
import { ROLE_HOME } from "../lib/constants";
import { ApiError } from "../lib/http";
import type { Platform, User } from "../types";

const FEATURES: { icon: IconName; title: string; text: string }[] = [
  { icon: "reports", title: "Track DM progress", text: "See every client’s posts, reels and videos for the month at a glance." },
  { icon: "calendar", title: "Plan content calendars", text: "One monthly calendar per client across every channel." },
  { icon: "approvals", title: "Approve faster", text: "Editor → Team Lead → Admin → Client, with feedback on each creative." },
  { icon: "file", title: "Share reports", text: "Monthly delivery and posted-link reports, ready for your clients." }
];

const CHANNELS: Platform[] = ["ig", "fb", "yt", "gb", "wb"];

const PORTALS: { id: Portal; label: string; field: string; placeholder: string }[] = [
  { id: "admin", label: "Admin", field: "Username or email", placeholder: "e.g. admin" },
  { id: "team", label: "Team", field: "Mobile number", placeholder: "Registered mobile number" },
  { id: "client", label: "Client", field: "Username", placeholder: "Client username" }
];

const DEMO = [["Admin", "manish.jain"], ["Team Lead", "riya.sharma"], ["Editor", "neha.kapoor"], ["Client", "ananya@brewhaven.in"]];

function safeNext(next: string | null, user: User): string {
  const roleKey = (user.role?.toLowerCase?.() ?? "admin") as keyof typeof ROLE_HOME;
  return next && next.startsWith("/") && !next.startsWith("//") && !next.endsWith("/login")
    ? next
    : ROLE_HOME[roleKey] ?? "/v2/admin";
}

export default function LoginPage() {
  const { user, loading, login, loginWithOtp } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [showPw, setShowPw] = useState(false);
  const [portal, setPortal] = useState<Portal>(() => PORTALS.find((x) => x.id === params.get("portal"))?.id ?? "admin");
  const active = PORTALS.find((x) => x.id === portal) ?? PORTALS[0];
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [otpMode, setOtpMode] = useState<false | "request" | "verify">(false);
  const [otpCode, setOtpCode] = useState("");
  const [otpInfo, setOtpInfo] = useState<string | null>(null);
  const [otpError, setOtpError] = useState<string | null>(null);
  const [otpBusy, setOtpBusy] = useState(false);

  // React 19: form action with pending + error state
  const [error, submitAction, isPending] = useActionState(async (_prev: string | null, form: FormData) => {
    const u = String(form.get("username") ?? "").trim();
    const p = String(form.get("password") ?? "");
    if (!u || !p) return `Enter your ${active.field.toLowerCase()} and password.`;
    try {
      const signedIn = await login(u, p, portal);
      navigate(safeNext(params.get("next"), signedIn), { replace: true });
      return null;
    } catch (e) {
      if (e instanceof ApiError && e.status === 429) return "Too many attempts. Please wait a minute and try again.";
      return e instanceof ApiError && e.status < 500
        ? `Login details don’t match for ${active.label}. Check the login type, then try again.`
        : "Can’t reach the server. Please try again.";
    }
  }, null);

  if (!loading && user) return <Navigate to={safeNext(params.get("next"), user)} replace />;

  return (
    <div className="login">
      <title>Sign in · connectCRM</title>

      {/* ---------- form (first on mobile) ---------- */}
      <main className="login-main">
        <form className="login-box" action={submitAction} noValidate>
          <div className="login-brand-mobile brand"><img src="/logo.png" alt="connectCRM" className="brand-mark" style={{ objectFit: "cover", padding: 0 }} /><span className="brand-name">connectCRM</span></div>
          <div>
            <h1 style={{ fontSize: 30 }}>Welcome back</h1>
            <p className="muted" style={{ marginTop: 6 }}>Sign in to your digital marketing workspace.</p>
          </div>

          {error && <div className="alert alert-danger" role="alert">{error}</div>}
          {otpError && <div className="alert alert-danger" role="alert">{otpError}</div>}
          {otpInfo && <div className="alert" style={{ background: "var(--success-bg)", color: "var(--success)" }} role="status">{otpInfo}</div>}

          <div className="segmented" role="group" aria-label="Login type">
            {PORTALS.map((x) => (
              <button key={x.id} type="button" style={{ flex: 1 }} aria-pressed={portal === x.id} onClick={() => setPortal(x.id)}>{x.label}</button>
            ))}
          </div>

          <label className="field">{active.field}
            <input name="username" autoComplete="username" placeholder={active.placeholder} value={username} onChange={(e) => setUsername(e.target.value)} required />
          </label>

          {!otpMode ? (
            <>
              <div className="field">
                <div className="row" style={{ justifyContent: "space-between" }}>
                  <label htmlFor="password">Password</label>
                  <a href="#" className="small" style={{ textDecoration: "none", fontWeight: 500 }}>Forgot password?</a>
                </div>
                <div className="pw-wrap">
                  <input id="password" name="password" type={showPw ? "text" : "password"} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
                  <button type="button" className="pw-toggle" aria-pressed={showPw} aria-controls="password" onClick={() => setShowPw((s) => !s)}>{showPw ? "Hide" : "Show"}</button>
                </div>
              </div>

              <label className="check"><input type="checkbox" name="remember" />Keep me signed in on this device</label>
              <button className="btn btn-primary btn-block" type="submit" disabled={isPending}>{isPending ? "Signing in…" : "Sign in"}</button>
              {OTP_LOGIN && (
                <>
                  <div className="divider">or</div>
                  <button className="btn btn-block" type="button" onClick={() => { setOtpMode("request"); setOtpError(null); setOtpInfo(null); }}>Sign in with a one-time code</button>
                </>
              )}
            </>
          ) : (
            <>
              {otpMode === "verify" && (
                <label className="field">One-time code (sent to your email)
                  <input name="otp" inputMode="numeric" placeholder="6-digit code" value={otpCode} onChange={(e) => setOtpCode(e.target.value)} required />
                </label>
              )}
              <button
                className="btn btn-primary btn-block"
                type="button"
                disabled={otpBusy}
                onClick={async () => {
                  setOtpError(null);
                  setOtpBusy(true);
                  try {
                    if (otpMode === "request") {
                      const res = await api.requestOtp(username.trim());
                      setOtpInfo(res.detail);
                      setOtpMode("verify");
                    } else {
                      const u = await loginWithOtp(username.trim(), otpCode.trim());
                      navigate(safeNext(params.get("next"), u), { replace: true });
                    }
                  } catch (err) {
                    setOtpError((err as Error).message || "Failed");
                  } finally {
                    setOtpBusy(false);
                  }
                }}
              >
                {otpBusy ? "Please wait…" : otpMode === "request" ? "Send code" : "Verify & sign in"}
              </button>
              <button className="btn btn-block" type="button" onClick={() => { setOtpMode(false); setOtpError(null); setOtpInfo(null); setOtpCode(""); }}>
                Back to password login
              </button>
            </>
          )}
          <p className="small muted" style={{ textAlign: "center" }}>Client of an agency? Use the login your agency emailed you.</p>

          {USE_MOCKS && (
            <div className="stack" style={{ gap: 10, borderTop: "1px dashed var(--gray-300)", paddingTop: 16 }}>
              <span className="eyebrow">Mock mode · demo accounts</span>
              <div className="demo-list">
                {DEMO.map(([label, u]) => (
                  <button key={u} type="button" className="chip" onClick={() => { setUsername(u); setPassword("demo1234"); }}>{label} · {u}</button>
                ))}
              </div>
            </div>
          )}
        </form>
      </main>

      {/* ---------- digital marketing content (below the form on mobile) ---------- */}
      <aside className="login-aside" aria-label="About connectCRM">
        <div className="brand login-brand-desktop"><img src="/logo.png" alt="connectCRM" className="brand-mark" style={{ objectFit: "cover", padding: 0 }} /><span className="brand-name">connectCRM</span></div>

        <div className="login-pitch">
          <span className="login-eyebrow">Digital marketing workspace</span>
          <h2>Manage every client’s content — from plan to post.</h2>
          <p className="lede">Calendars, creatives, approvals and reports for your whole team, in one place.</p>

          <ul className="feature-list">
            {FEATURES.map((f) => (
              <li key={f.title}>
                <span className="feature-ico"><Icon name={f.icon} size={18} /></span>
                <div><strong>{f.title}</strong><span>{f.text}</span></div>
              </li>
            ))}
          </ul>

        </div>

        <div className="channels">
          <span>Plan content for</span>
          <div className="row" style={{ gap: 6 }}>{CHANNELS.map((c) => <PlatformTag key={c} platform={c} />)}</div>
        </div>
      </aside>
    </div>
  );
}
