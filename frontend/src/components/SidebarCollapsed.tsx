import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import "./SidebarCollapsed.css";

export type NavItem = {
  id: string;
  label: string;
  icon: ReactNode;
  active?: boolean;
  badge?: number;
  onClick: () => void;
};

export type ClientLink = { id: string; label: string; active?: boolean; onClick: () => void };

export type Client = {
  id: string;
  name: string;
  initials: string;
  color: string;
  active?: boolean;
  /** The rows shown under this client in the expanded sidebar (e.g. month calendars). */
  links: ClientLink[];
  onOpen: () => void;
};

type Props = {
  logo: ReactNode;
  nav: NavItem[];
  /** Items hidden behind the "···" button. */
  more?: NavItem[];
  clients: Client[];
  allClientsActive?: boolean;
  onAllClients: () => void;
  user: { name: string; role: string; initials: string; color?: string };
  onExpand: () => void;
  onSignOut: () => void;
};

type Pop = { kind: "more" | "client" | "user"; id?: string; top?: number; bottom?: number; left: number };

const I = (d: ReactNode) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>
);
const icons = {
  chevron: I(<path d="M9 6l6 6-6 6" />),
  dots: I(<path d="M5 12h.01M12 12h.01M19 12h.01" strokeWidth={3} />),
  users: I(<><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14.5a6.5 6.5 0 0 1 3.5 5.5" /></>),
  calendar: I(<><rect x="3.5" y="5" width="17" height="15.5" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>),
  open: I(<path d="M7 17L17 7M9 7h8v8" />),
  signout: I(<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l-4-4 4-4M6 12h10" />),
};

export function SidebarCollapsed(p: Props) {
  const [tip, setTip] = useState<{ text: string; top: number; left: number } | null>(null);
  const [pop, setPop] = useState<Pop | null>(null);
  const asideRef = useRef<HTMLElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);

  const showTip = (el: HTMLElement, text: string) => {
    if (pop) return;
    const r = el.getBoundingClientRect();
    setTip({ text, top: r.top + r.height / 2, left: r.right + 10 });
  };

  const openPop = (el: HTMLElement, kind: Pop["kind"], id?: string) => {
    setTip(null);
    if (pop && pop.kind === kind && pop.id === id) return close();
    triggerRef.current = el;
    const r = el.getBoundingClientRect();
    const left = r.right + 10;
    setPop(kind === "user"
      ? { kind, id, left, bottom: window.innerHeight - r.bottom }
      : { kind, id, left, top: Math.max(8, Math.min(r.top - 6, window.innerHeight - 360)) });
  };

  const close = (refocus = false) => {
    setPop(null);
    if (refocus) triggerRef.current?.focus();
  };

  useEffect(() => {
    if (!pop) return;
    popRef.current?.querySelector<HTMLElement>("button")?.focus({ preventScroll: true });
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!popRef.current?.contains(t) && !triggerRef.current?.contains(t)) close();
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(true); };
    const onMove = () => close();
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", onMove);
    asideRef.current?.querySelector(".sbc-clients")?.addEventListener("scroll", onMove);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onMove);
      asideRef.current?.querySelector(".sbc-clients")?.removeEventListener("scroll", onMove);
    };
  }, [pop]);

  const run = (fn: () => void) => () => { close(); fn(); };
  const tipProps = (text: string) => ({
    "aria-label": text,
    onMouseEnter: (e: React.MouseEvent<HTMLElement>) => showTip(e.currentTarget, text),
    onMouseLeave: () => setTip(null),
    onFocus: (e: React.FocusEvent<HTMLElement>) => showTip(e.currentTarget, text),
    onBlur: () => setTip(null),
  });

  const client = pop?.kind === "client" ? p.clients.find((c) => c.id === pop.id) : undefined;
  const moreActive = p.more?.some((m) => m.active);

  return (
    <>
      <aside className="sbc" ref={asideRef} aria-label="Main navigation">
        <div className="sbc-logo">{p.logo}</div>
        <button type="button" className="sbc-toggle" onClick={p.onExpand} {...tipProps("Expand sidebar")}>
          {icons.chevron}
        </button>

        <nav className="sbc-group">
          {p.nav.map((n) => (
            <button key={n.id} type="button" className={`sbc-item${n.active ? " is-active" : ""}`}
              aria-current={n.active ? "page" : undefined} onClick={n.onClick}
              {...tipProps(n.badge ? `${n.label} · ${n.badge} new` : n.label)}>
              {n.icon}
              {!!n.badge && <span className="sbc-badge" aria-hidden="true">{n.badge > 99 ? "99+" : n.badge}</span>}
            </button>
          ))}
          {!!p.more?.length && (
            <button type="button" className={`sbc-item${moreActive ? " is-active" : ""}`}
              aria-haspopup="menu" aria-expanded={pop?.kind === "more"}
              onClick={(e) => openPop(e.currentTarget, "more")} {...tipProps("More")}>
              {icons.dots}
            </button>
          )}
        </nav>

        {p.clients.length > 0 && (
          <>
            <div className="sbc-divider" />
            <div className="sbc-label">Clients</div>

            <div className="sbc-clients">
              <div className="sbc-group">
                <button type="button" className={`sbc-item${p.allClientsActive ? " is-active" : ""}`}
                  onClick={p.onAllClients} {...tipProps("All clients")}>
                  {icons.users}
                </button>
                {p.clients.map((c) => (
                  <button key={c.id} type="button" className={`sbc-item${c.active ? " is-active" : ""}`}
                    aria-haspopup="menu" aria-expanded={pop?.kind === "client" && pop.id === c.id}
                    onClick={(e) => openPop(e.currentTarget, "client", c.id)} {...tipProps(c.name)}>
                    <span className="sbc-avatar" style={{ background: c.color }}>{c.initials}</span>
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        <div className="sbc-bottom" style={{ marginTop: "auto" }}>
          <button type="button" className="sbc-item" aria-haspopup="menu" aria-expanded={pop?.kind === "user"}
            onClick={(e) => openPop(e.currentTarget, "user")} {...tipProps(p.user.name)}>
            <span className="sbc-avatar sbc-avatar--round" style={{ background: p.user.color ?? "#1e1b4b" }}>
              {p.user.initials}
            </span>
          </button>
        </div>
      </aside>

      {tip && !pop && (
        <div className="sbc-float sbc-tip" role="tooltip" style={{ top: tip.top, left: tip.left }}>{tip.text}</div>
      )}

      {pop && (
        <div ref={popRef} className="sbc-float sbc-pop" role="menu"
          style={{ top: pop.top, bottom: pop.bottom, left: pop.left }}>
          {pop.kind === "more" && p.more!.map((m) => (
            <button key={m.id} type="button" role="menuitem"
              className={`sbc-pop-row${m.active ? " is-active" : ""}`} onClick={run(m.onClick)}>
              {m.icon}{m.label}
              {!!m.badge && <span className="sbc-pop-count">{m.badge}</span>}
            </button>
          ))}

          {client && (
            <>
              <div className="sbc-pop-head">
                <span className="sbc-avatar" style={{ background: client.color }}>{client.initials}</span>
                <div>
                  <div className="sbc-pop-title">{client.name}</div>
                  <div className="sbc-pop-sub">{client.links.length} calendars</div>
                </div>
              </div>
              <button type="button" role="menuitem" className="sbc-pop-row" onClick={run(client.onOpen)}>
                {icons.open}Open client
              </button>
              {client.links.map((l) => (
                <button key={l.id} type="button" role="menuitem"
                  className={`sbc-pop-row${l.active ? " is-active" : ""}`} onClick={run(l.onClick)}>
                  {icons.calendar}{l.label}
                </button>
              ))}
            </>
          )}

          {pop.kind === "user" && (
            <>
              <div className="sbc-pop-head">
                <span className="sbc-avatar sbc-avatar--round" style={{ background: p.user.color ?? "#1e1b4b" }}>
                  {p.user.initials}
                </span>
                <div>
                  <div className="sbc-pop-title">{p.user.name}</div>
                  <div className="sbc-pop-sub">{p.user.role}</div>
                </div>
              </div>
              <button type="button" role="menuitem" className="sbc-pop-row sbc-pop-row--danger"
                onClick={run(p.onSignOut)}>
                {icons.signout}Sign out
              </button>
            </>
          )}
        </div>
      )}
    </>
  );
}
