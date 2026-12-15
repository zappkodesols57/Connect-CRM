import { useEffect, useState, type ReactNode } from "react";
import { NAV } from "./constants";
import type { CurrentUser } from "./types";

/** connectCRM logo mark (open C + amber dot) */
export function LogoMark({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#4F46E5" />
      <path d="M43.31 20.69A16 16 0 1 0 43.31 43.31" fill="none" stroke="#fff" strokeWidth="7" strokeLinecap="round" />
      <circle cx="49.5" cy="32" r="4.75" fill="#F79009" />
    </svg>
  );
}

interface Props {
  user: CurrentUser;
  active: string;          // nav label to highlight, e.g. "Content calendar"
  crumb: string;
  title: string;
  actions?: ReactNode;     // header buttons
  children: ReactNode;
}

/**
 * Sidebar + header + footer exactly as in the canvas design.
 * If your app already has a shell, skip this and render <CalendarPage> inside yours.
 */
export function CalendarLayout({ user, active, crumb, title, actions, children }: Props) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className={`cc-app${open ? " cc-nav-open" : ""}`}>
      <div className="cc-overlay" aria-hidden="true" onClick={() => setOpen(false)} />
      <aside className="cc-sidebar" id="cc-sidebar" aria-label="Main navigation">
        <a className="cc-brand" href="/">
          <LogoMark />
          <span className="cc-wordmark">connect<b>CRM</b></span>
        </a>
        <nav className="cc-nav">
          {NAV[user.role].map((n) => (
            <a key={n.label} href={n.href} className={`cc-nav-link${n.label === active ? " is-active" : ""}`} aria-current={n.label === active ? "page" : undefined}>
              {n.label}
            </a>
          ))}
        </nav>
        <div className="cc-spacer" />
        <div className="cc-user">
          <span className="cc-avatar cc-avatar-lg" style={{ background: user.color }}>{user.initials}</span>
          <div className="cc-user-text"><div className="cc-user-name">{user.name}</div><div className="cc-user-role">{user.roleLabel}</div></div>
        </div>
      </aside>

      <div className="cc-main">
        <header className="cc-header">
          <button className="cc-btn cc-icon-btn cc-menu-btn" aria-label="Open menu" aria-controls="cc-sidebar" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M3 12h18M3 6h18M3 18h18" /></svg>
          </button>
          <div className="cc-header-title">
            <div className="cc-crumb">{crumb}</div>
            <h1>{title}</h1>
          </div>
          <label className="cc-search"><span className="cc-sr-only">Search</span><input type="search" placeholder="Search creatives and posts…" /></label>
          {actions}
        </header>

        {children}

        <footer className="cc-footer">
          <span>© {new Date().getFullYear()} connectCRM · Digital marketing workspace</span>
          <nav aria-label="Footer"><a href="#">Help centre</a><a href="#">Privacy</a><a href="#">Terms</a></nav>
        </footer>
      </div>
    </div>
  );
}
