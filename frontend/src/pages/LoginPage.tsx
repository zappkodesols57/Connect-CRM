import { useState } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router";
import { useAuth } from "../auth/AuthContext";
import { Icon } from "../components/Icon";
import { homeFor } from "../lib/constants";
import { ApiError } from "../lib/http";
import type { Me, Role } from "../lib/types";
import "../styles/login.css";
import { useLoginSnow } from "../components/festive/Festive";
import { Snow } from "../components/festive/Snow";
import { ButtonSnow, CardSnow, ChristmasGreeting, ChristmasLights, Ornaments, SantaHat, Scene, SnowDrift } from "../components/festive/art";

const BENEFITS = [
  { icon: "calendar" as const, cls: "zl-ico-orange", title: "A month planned in minutes", text: "Import a client's Excel calendar in one click. Every post, reel and video becomes a task with a due date." },
  { icon: "check" as const, cls: "zl-ico-violet", title: "Approvals without the chasing", text: "First approver → Manager → Admin → Client, with comments and history at every step." },
  { icon: "clock" as const, cls: "zl-ico-sky", title: "No more missed post dates", text: "Overdue alerts, due-date tracking and time logs show what's late before the client notices." },
  { icon: "chart" as const, cls: "zl-ico-green", title: "Progress clients can see", text: "Live progress for every client's month: what's planned, in approval, scheduled and posted." },
];

const PLATFORMS = [
  { code: "IG", color: "#E1306C", name: "Instagram" },
  { code: "FB", color: "#1877F2", name: "Facebook" },
  { code: "YT", color: "#DC2626", name: "YouTube" },
  { code: "GB", color: "#15803D", name: "Google Business" },
  { code: "WB", color: "#475467", name: "Website" },
];

const safeNext = (next: string | null, me: Me) =>
  next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/login") ? next : homeFor(me.role as Role);

/** One login for everyone — the panel opens by role (admin, manager, employee, client). */
export default function LoginPage() {
  const { user, loading, login } = useAuth();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const { theme, snowOn, toggle } = useLoginSnow();
  const festive = theme !== "off";
  const christmas = theme === "christmas";

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [showPw, setShowPw] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [uErr, setUErr] = useState<string | null>(null);
  const [pErr, setPErr] = useState<string | null>(null);
  const [apiErr, setApiErr] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (!loading && user) return <Navigate to={safeNext(params.get("next"), user)} replace />;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pending) return;
    const u = username.trim();
    const p = password;
    const nextUErr = u ? null : "Enter your username or email.";
    const nextPErr = p ? null : "Enter your password.";
    setUErr(nextUErr);
    setPErr(nextPErr);
    setApiErr(null);
    if (nextUErr || nextPErr) return;

    setPending(true);
    try {
      const me = await login(u, p, remember);
      nav(safeNext(params.get("next"), me), { replace: true });
    } catch (err) {
      if (err instanceof ApiError && err.status === 429) {
        setApiErr("Too many attempts. Please wait a minute and try again.");
      } else if (err instanceof ApiError && err.status > 0 && err.status < 500) {
        setApiErr("That username and password don't match. Try again or reset your password.");
      } else {
        setApiErr("Can't reach the server. Please try again.");
      }
    } finally {
      setPending(false);
    }
  };

  return (
    <div className={`zl${festive ? " zl-festive" : ""}`} style={{ position: "relative", overflow: "hidden" }}>
      <title>Sign in · Zconnect</title>

      <aside className="zl-story fx-stage" aria-label="About Zconnect">
        {festive && snowOn && <Snow variant="login-left" />}
        <div className="zl-brand-row fx-over">
          <div className="zl-logo-tile" style={{ position: "relative", width: 60, height: 60, flex: "none" }}>
            <img src="/logo.png" alt="Zconnect icon" />
            {christmas && <SantaHat place="login" />}
          </div>
          <div className="zl-wordmark-wrap">
            <div className="zl-wordmark">
              <span className="zl-wordmark-z">Z</span>
              <span className="zl-wordmark-c">connect</span>
            </div>
            <small className="zl-wordmark-sub">Social media work management &amp; planning</small>
          </div>
        </div>

        <div className="zl-hero">
          <div className="zl-eyebrow">
            <span className="zl-eyebrow-dot" aria-hidden="true" />
            Built for digital marketing agencies
          </div>
          <h1>
            Every client&apos;s content,{" "}
            <span className="zl-grad">planned, approved and posted</span>{" "}
            on time.
          </h1>
          <p className="zl-lede">
            Stop chasing approvals on WhatsApp and tracking deadlines in spreadsheets. Zconnect puts calendars, creatives, approvals and client feedback in one workspace your whole team can see.
          </p>
        </div>

        <div className="zl-benefits fx-over">
          {BENEFITS.map((b) => (
            <div key={b.title} className="zl-card" style={{ position: "relative" }}>
              {festive && <CardSnow on="card" />}
              <span className={`zl-card-ico ${b.cls}`} aria-hidden="true">
                <Icon name={b.icon} size={18} />
              </span>
              <div>
                <h3>{b.title}</h3>
                <p>{b.text}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="zl-snap" aria-hidden="true">
          <div className="zl-snap-top">
            <div className="zl-snap-client">
              <span className="zl-snap-tile">BH</span>
              <span>Brew Haven Café · December</span>
            </div>
            <span className="zl-snap-tag">Example</span>
          </div>
          <div className="zl-snap-stats">
            <div className="zl-ring"><span>43%</span></div>
            <span><b>14</b> planned</span>
            <span><b>5</b> in approval</span>
            <span><b>3</b> scheduled/posted</span>
            <span><b>1</b> needs changes</span>
          </div>
          <div className="zl-stage-bar">
            <span style={{ width: "30%", background: "#12B76A" }} />
            <span style={{ width: "25%", background: "#4F46E5" }} />
            <span style={{ width: "25%", background: "#F79009" }} />
            <span style={{ width: "20%", background: "#EAECF0" }} />
          </div>
        </div>

        <div className="fx-scene-login">
          {festive && <Scene christmas={christmas} />}
          <div className="zl-platforms fx-over" style={{ justifyContent: "center", padding: "0 16px 24px", gap: "4px 14px", fontSize: 13.5, color: "#1e1b4b" }}>
            <span style={{ color: "#475467" }}>Plan content for</span>
            {PLATFORMS.map((p) => (
              <span key={p.code} className="zl-plat-pill" style={{ background: "transparent", border: 0, color: "#1e1b4b" }}>
                <span className="zl-plat-badge" style={{ background: p.color }}>{p.code}</span>
                <span>{p.name}</span>
              </span>
            ))}
          </div>
        </div>
      </aside>

      <main className="zl-main fx-stage">
        {festive && snowOn && <Snow variant="login-right" />}
        {festive && <SnowDrift />}
        {christmas && <Ornaments />}
        <form className="zl-box fx-over" onSubmit={handleSubmit} noValidate>
          <img src="/logo.png" alt="Zconnect" className="zl-logo-full" />

          {christmas && <ChristmasGreeting />}
          <div className="zl-head">
            <h2>Welcome back</h2>
            <p>Sign in to plan, review and publish your clients&apos; content.</p>
          </div>

          {apiErr && (
            <div className="cc-alert cc-alert-danger" role="alert">
              {apiErr}
            </div>
          )}

          <div className="zl-field">
            <label htmlFor="zl-user" className="zl-label-row">Username or email</label>
            <div className="zl-input-wrap">
              <span className="zl-input-ico" aria-hidden="true"><Icon name="user" size={18} /></span>
              <input
                id="zl-user"
                name="username"
                className={`zl-input${uErr ? " is-error" : ""}`}
                value={username}
                onChange={(e) => { setUsername(e.target.value); if (uErr) setUErr(null); if (apiErr) setApiErr(null); }}
                autoComplete="username"
                placeholder="Enter your username or email"
                aria-invalid={!!uErr}
                autoFocus
              />
            </div>
            {uErr && <span className="zl-field-err" role="alert">{uErr}</span>}
          </div>

          <div className="zl-field">
            <div className="zl-label-row">
              <label htmlFor="zl-pw">Password</label>
              <a href="mailto:admin@connectcrm.in?subject=Password%20reset" className="zl-forgot">Forgot password?</a>
            </div>
            <div className="zl-input-wrap">
              <span className="zl-input-ico" aria-hidden="true"><Icon name="lock" size={18} /></span>
              <input
                id="zl-pw"
                name="password"
                type={showPw ? "text" : "password"}
                className={`zl-input${pErr ? " is-error" : ""}`}
                value={password}
                onChange={(e) => { setPassword(e.target.value); if (pErr) setPErr(null); if (apiErr) setApiErr(null); }}
                onKeyUp={(e) => setCapsLock(e.getModifierState("CapsLock"))}
                autoComplete="current-password"
                placeholder="Enter your password"
                aria-invalid={!!pErr}
              />
              <button
                type="button"
                className="zl-pw-toggle"
                aria-pressed={showPw}
                aria-label={showPw ? "Hide password" : "Show password"}
                onClick={() => setShowPw((s) => !s)}
              >
                {showPw ? (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M3 3l18 18M10.6 5.1A10.4 10.4 0 0 1 12 5c6.5 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.1M6.6 6.6C3.9 8.3 2 12 2 12s3.5 7 10 7c1.7 0 3.2-.4 4.5-1.1M9.9 9.9a3 3 0 0 0 4.2 4.2" /></svg>
                ) : (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg>
                )}
              </button>
            </div>
            {capsLock && <span className="zl-caps">Caps Lock is on.</span>}
            {pErr && <span className="zl-field-err" role="alert">{pErr}</span>}
          </div>

          <label className="zl-check">
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
            <span>Keep me signed in on this device</span>
          </label>

          <div style={{ position: "relative" }}>
            <button type="submit" className="zl-submit" style={{ width: "100%", height: 54, borderRadius: 13 }} disabled={pending}>
              {pending ? (
                <>
                  <span className="cc-spin" aria-hidden="true" />
                  <span>Signing in…</span>
                </>
              ) : (
                <>
                  <span>Sign in</span>
                  <span className="zl-arrow" aria-hidden="true">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
                  </span>
                </>
              )}
            </button>
            {festive && <ButtonSnow />}
          </div>

          <div className="zl-secure">
            <span style={{ color: "#12B76A", display: "inline-flex" }} aria-hidden="true"><Icon name="lock" size={14} /></span>
            <span>Secure sign-in</span>
          </div>

          <div className="zl-client-note">
            <span className="zl-client-mail" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="4" width="20" height="16" rx="2" /><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" /></svg>
            </span>
            <div>
              <b>Are you a client of an agency?</b><br />
              Use the login details your agency emailed you to review and approve your content.
            </div>
          </div>

          <div className="zl-mobile-benefits" aria-hidden="true">
            {BENEFITS.slice(0, 3).map((b) => (
              <div key={b.title} className="zl-mobile-benefit">
                <span className={`zl-card-ico ${b.cls}`} style={{ width: 28, height: 28, borderRadius: 8 }}>
                  <Icon name={b.icon} size={14} />
                </span>
                <span>{b.title}</span>
              </div>
            ))}
          </div>

          <footer className="zl-footer">
            <span>© 2026 Zconnect · A product of Zappkode</span>
            <div className="zl-footer-links">
              <Link to="/privacy">Privacy</Link>
              <Link to="/terms">Terms</Link>
              <Link to="/help">Help</Link>
              {festive && (
                <button type="button" className="fx-snow-link" onClick={toggle}>
                  {snowOn ? "Stop snow" : "Let it snow"}
                </button>
              )}
            </div>
          </footer>
        </form>
      </main>
      {christmas && <ChristmasLights place="login" />}
    </div>
  );
}
