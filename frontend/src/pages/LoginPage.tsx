import { useActionState, useState } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router";
import { useAuth } from "../auth/AuthContext";
import { Icon, LogoMark } from "../components/Icon";
import { PlatformBadge } from "../components/ui";
import { homeFor } from "../lib/constants";
import { ApiError } from "../lib/http";
import type { Me, Platform, Role } from "../lib/types";

const FEATURES = [
  { icon: "chart", title: "Track DM progress", text: "Every client’s posts, reels and videos for the month at a glance." },
  { icon: "calendar", title: "Plan content calendars", text: "Import each client’s monthly Excel calendar in one click." },
  { icon: "check", title: "Approve faster", text: "First approver → Manager → Admin → Client, with comments at every step." },
  { icon: "clock", title: "Due dates & time logs", text: "Assign work, track time and never miss a post date." }
];

const safeNext = (next: string | null, me: Me) => (next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/login") ? next : homeFor(me.role as Role));

/** One login for everyone — the panel opens by role (admin, manager, employee, client). */
export default function LoginPage() {
  const { user, loading, login } = useAuth();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [showPw, setShowPw] = useState(false);

  const [error, action, pending] = useActionState(async (_: string | null, form: FormData) => {
    const u = String(form.get("username") ?? "").trim();
    const p = String(form.get("password") ?? "");
    if (!u || !p) return "Enter your username (or email) and password.";
    try {
      const me = await login(u, p, form.get("remember") === "on");
      nav(safeNext(params.get("next"), me), { replace: true });
      return null;
    } catch (e) {
      if (e instanceof ApiError && e.status === 429) return "Too many attempts. Please wait a minute and try again.";
      return e instanceof ApiError && e.status > 0 && e.status < 500 ? "That username and password don’t match. Try again." : "Can’t reach the server. Please try again.";
    }
  }, null);

  if (!loading && user) return <Navigate to={safeNext(params.get("next"), user)} replace />;

  return (
    <div className="lg">
      <title>Sign in · connectCRM</title>
      <main className="lg-main">
        <form className="lg-box" action={action} noValidate>
          <div className="lg-brand lg-brand-mobile"><LogoMark size={34} /><span className="cc-wordmark">connect<b>CRM</b></span></div>
          <div>
            <h1>Welcome back</h1>
            <p className="cc-muted">Sign in to your digital marketing workspace.</p>
          </div>
          {error && <div className="cc-alert cc-alert-danger" role="alert">{error}</div>}
          <label className="cc-field">Username or email
            <input className="cc-input" name="username" autoComplete="username" placeholder="Enter your username or email" required autoFocus />
          </label>
          <div className="cc-field">
            <div className="lg-row"><label htmlFor="lg-pw">Password</label><a href="mailto:admin@connectcrm.in?subject=Password%20reset" className="cc-small">Forgot password?</a></div>
            <div className="lg-pw">
              <input id="lg-pw" className="cc-input" name="password" type={showPw ? "text" : "password"} autoComplete="current-password" placeholder="Enter your password" required />
              <button type="button" aria-pressed={showPw} aria-controls="lg-pw" onClick={() => setShowPw((s) => !s)}>{showPw ? "Hide" : "Show"}</button>
            </div>
          </div>
          <label className="cc-check"><input type="checkbox" name="remember" defaultChecked />Keep me signed in on this device</label>
          <button className="cc-btn cc-btn-primary cc-btn-block" disabled={pending}>{pending ? "Signing in…" : "Sign in"}</button>
          <p className="cc-small cc-muted lg-center">Client of an agency? Use the login your agency emailed you.</p>
        </form>
      </main>

      <aside className="lg-aside" aria-label="About connectCRM">
        <div className="lg-brand lg-brand-desktop"><LogoMark size={36} /><span className="cc-wordmark">connect<b>CRM</b></span></div>
        <div className="lg-pitch">
          <span className="lg-eyebrow">Digital marketing workspace</span>
          <h2>Manage every client’s content — from plan to post.</h2>
          <p className="lg-lede">Calendars, creatives, approvals and reports for your whole team, in one place.</p>
          <ul className="lg-features">
            {FEATURES.map((f) => <li key={f.title}><span className="lg-ico"><Icon name={f.icon} size={18} /></span><div><strong>{f.title}</strong><span>{f.text}</span></div></li>)}
          </ul>
        </div>
        <div className="lg-channels"><span>Plan content for</span>{(["ig", "fb", "yt", "gb", "wb"] as Platform[]).map((p) => <PlatformBadge key={p} p={p} size="md" />)}</div>
      </aside>
    </div>
  );
}
