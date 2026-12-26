import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate, useSearchParams } from "react-router";
import { useMe, useAuth } from "../auth/AuthContext";
import { Icon, LogoMark } from "../components/Icon";
import { Menu, MenuItem } from "../components/Menu";
import { SidebarCollapsed } from "../components/SidebarCollapsed";
import { ToastHost } from "../components/Toast";
import { Avatar, ClientDot } from "../components/ui";
import { api } from "../lib/api";
import { MONTHS, navFor } from "../lib/constants";
import { ago, monthLabel, thisMonth, ymd } from "../lib/format";
import { refreshAll } from "../lib/http";
import { useData } from "../lib/useData";
import { useLive } from "../lib/useLive";
import type { ClientRow, Counts } from "../lib/types";
import { ImportCalendarModal } from "../pages/ImportCalendarModal";
import { CreateTaskModal } from "../tasks/CreateTaskModal";
import { TaskModal } from "../tasks/TaskModal";
import { FestiveProvider, SnowToggle, useFestive, type FestivePrefs } from "../components/festive/Festive";
import { ChristmasLights, SantaHat, CardSnow } from "../components/festive/art";

function AppSantaHat() {
  const { theme, effectOn } = useFestive();
  if (!effectOn || theme !== "christmas") return null;
  return <SantaHat place="app" />;
}

function AppLights() {
  const { theme, effectOn } = useFestive();
  if (!effectOn || theme !== "christmas") return null;
  return (
    <div className="fx-lights-anchor">
      <ChristmasLights place="app" />
    </div>
  );
}

/* ------------------------------------------------------------------ shell context */
interface Shell {
  counts: Counts | null;
  clients: ClientRow[];
  openImport: (clientId?: number | "new", month?: string) => void;
  openTask: (id: number) => void;
  newTask: (opts?: { clientId?: number; date?: string }) => void;
  openDrawer: () => void;
  openLogout: () => void;
}
const ShellContext = createContext<Shell | null>(null);
export const useShell = () => use(ShellContext)!;

const EXP_KEY = "connectcrm.sidebar.expanded";
const readExpanded = (): number[] => { try { return JSON.parse(localStorage.getItem(EXP_KEY) ?? "[]"); } catch { return []; } };
const MAX_MONTHS = 6;

/**
 * ClickUp-style app shell.
 * Sidebar: few main links + Clients tree (client → monthly calendars) with hover actions.
 * Header (per page, see <Header>): crumb, title, search (Ctrl K), Today, notifications, + New.
 * Footer: quick chips on desktop; bottom tab bar on mobile.
 */
export function AppShell() {
  const me = useMe();
  const { logout } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [params, setParams] = useSearchParams();
  const [drawer, setDrawer] = useState(false);
  const [mini, setMini] = useState(false);
  const [expanded, setExpanded] = useState<number[]>(readExpanded);
  const [filter, setFilter] = useState<string | null>(null);
  const [importFor, setImportFor] = useState<{ clientId?: number | "new"; month?: string } | null>(null);
  const [confirmLogout, setConfirmLogout] = useState(false);

  const internal = me.role !== "client";
  const staff = me.role === "admin" || me.role === "manager";
  const canOnboard = staff || !!me.canOnboardClient;
  const canImportCal = staff || !!me.canAddCalendarHistory;
  const { data: clients } = useData(() => (internal ? api.clients() : Promise.resolve([] as ClientRow[])), [internal]);
  const { data: counts } = useData(() => api.counts(), []);
  const links = navFor(me.role);
  const primary = links.slice(0, 4);
  const secondary = links.slice(4);
  const [moreOpen, setMoreOpen] = useState(secondary.some((l) => loc.pathname.startsWith(l.to)));

  const m = /^\/clients\/(\d+)(?:\/calendar\/(\d{4}-\d{2}))?/.exec(loc.pathname);
  const onClientForm = /^\/(clients\/(new|\d+\/edit)|v2\/onboarding)\/?$/.test(loc.pathname); // no footer under the client form
  const activeClient = m ? Number(m[1]) : null;
  const activeMonth = m?.[2] ?? null;
  const list = (clients ?? []).filter((c) => !filter || c.name.toLowerCase().includes(filter.trim().toLowerCase()));

  const toggle = useCallback((id: number, force?: boolean) => {
    setExpanded((cur) => {
      const open = cur.includes(id);
      const next = (force ?? !open) ? (open ? cur : [...cur, id]) : cur.filter((x) => x !== id);
      try { localStorage.setItem(EXP_KEY, JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  }, []);
  useEffect(() => { if (activeClient) toggle(activeClient, true); }, [activeClient, toggle]);
  useEffect(() => setDrawer(false), [loc.pathname]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setDrawer(false); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);

  const shell = useMemo<Shell>(() => ({
    counts, clients: clients ?? [],
    openImport: (clientId, month) => setImportFor({ clientId, month }),
    openTask: (id) => setParams((p) => { p.set("task", String(id)); p.delete("new"); return p; }, { replace: true }),
    newTask: (o = {}) => setParams((p) => { p.set("new", "task"); if (o.clientId) p.set("nc", String(o.clientId)); if (o.date) p.set("nd", o.date); return p; }, { replace: true }),
    openDrawer: () => setDrawer(true),
    openLogout: () => setConfirmLogout(true)
  }), [counts, clients, setParams]);

  const taskId = Number(params.get("task")) || null;
  useLive(taskId);
  const closeTask = () => setParams((p) => { p.delete("task"); return p; }, { replace: true });
  const creating = params.get("new") === "task";
  const closeNew = () => setParams((p) => { p.delete("new"); p.delete("nc"); p.delete("nd"); return p; }, { replace: true });
  const goToday = () => nav(`/calendar?view=day&date=${ymd(new Date())}`);

  const prefs: FestivePrefs | null = me
    ? { snowEnabled: me.snowEnabled ?? true, popupSeen: me.winterPopupSeen ?? false }
    : null;
  const saveFestivePrefs = useCallback((patch: Partial<FestivePrefs>) => {
    api.patchMe({
      ...(patch.snowEnabled !== undefined ? { snowEnabled: patch.snowEnabled } : {}),
      ...(patch.popupSeen !== undefined ? { winterPopupSeen: patch.popupSeen } : {}),
    }).catch(() => {});
  }, []);

  return (
    <FestiveProvider key={me.id} prefs={prefs} onSave={saveFestivePrefs}>
    <ShellContext value={shell}>
      <div className={`cc-app${drawer ? " cc-nav-open" : ""}${mini ? " is-mini" : ""}`}>
        <a href="#cc-content" className="cc-skip">Skip to content</a>
        <div className="cc-overlay" aria-hidden="true" onClick={() => setDrawer(false)} />

        {/* ============================== sidebar */}
        {mini ? (
          <SidebarCollapsed
            logo={<span style={{ display: "inline-block", width: 28, height: 28, overflow: "hidden" }}><img src="/logo.png" alt="Zconnect" style={{ height: 28, width: "auto", maxWidth: "none", objectPosition: "left center" }} /></span>}
            nav={primary.map((n) => ({
              id: n.to, label: n.label, icon: <Icon name={n.icon} size={18} />,
              active: loc.pathname === n.to || loc.pathname.startsWith(n.to + "/"),
              badge: n.badge ? counts?.[n.badge] : undefined,
              onClick: () => nav(n.to),
            }))}
            more={secondary.map((n) => ({
              id: n.to, label: n.label, icon: <Icon name={n.icon} size={18} />,
              active: loc.pathname === n.to,
              onClick: () => nav(n.to),
            }))}
            clients={internal ? (clients ?? []).map((c) => ({
              id: String(c.id), name: c.name, initials: c.initials, color: c.color,
              active: loc.pathname.startsWith(`/clients/${c.id}`),
              links: c.calendars.map((cal) => ({
                id: String(cal.id), label: monthLabel(cal.month),
                active: loc.pathname === `/clients/${c.id}/calendar/${cal.month}`,
                onClick: () => nav(`/clients/${c.id}/calendar/${cal.month}`),
              })),
              onOpen: () => nav(`/clients/${c.id}`),
            })) : []}
            allClientsActive={loc.pathname === "/clients"}
            onAllClients={() => nav("/clients")}
            user={{ name: me.name, role: me.roleLabel, initials: me.initials, color: me.color }}
            onExpand={() => setMini(false)}
            onSignOut={() => setConfirmLogout(true)}
          />
        ) : (
        <aside className="cc-sidebar" id="cc-sidebar" aria-label="Main navigation">
          <div className="cc-brand-row">
            <Link className="cc-brand" style={{ position: "relative" }} to="/">
              <LogoMark size={mini ? 32 : 74} />
              <AppSantaHat />
            </Link>
            <button type="button" className="cc-icon-btn cc-ghost cc-xs cc-hide-sm" aria-label={mini ? "Expand sidebar" : "Collapse sidebar"} onClick={() => setMini((m) => !m)}>
              <span style={mini ? { display: "inline-flex", transform: "rotate(180deg)" } : undefined}><Icon name="left" size={16} /></span>
            </button>
            <button className="cc-icon-btn cc-ghost cc-drawer-close" aria-label="Close menu" onClick={() => setDrawer(false)}><Icon name="close" /></button>
          </div>

          <nav className="cc-nav" aria-label="Pages">
            {primary.map((n) => <SideLink key={n.to} n={n} counts={counts} />)}
            {secondary.length > 0 && (
              <>
                <button type="button" className="cc-nav-link cc-nav-more" aria-expanded={moreOpen} onClick={() => setMoreOpen((o) => !o)}>
                  <Icon name="more" /><span className="cc-nav-label">More</span><Icon name={moreOpen ? "up" : "down"} size={14} />
                </button>
                {moreOpen && secondary.map((n) => <SideLink key={n.to} n={n} counts={counts} sub />)}
              </>
            )}
          </nav>

          {internal && (
            <section className="cc-spaces" aria-labelledby="cc-spaces-h">
              <div className="cc-spaces-head">
                <h2 id="cc-spaces-h">Clients</h2>
                <button type="button" className="cc-icon-btn cc-ghost cc-xs" aria-label="Filter clients" aria-pressed={filter !== null} onClick={() => setFilter((f) => (f === null ? "" : null))}><Icon name="search" size={15} /></button>
                {canOnboard && <button type="button" className="cc-icon-btn cc-ghost cc-xs" title="Add new client" aria-label="Add new client" onClick={() => { if (loc.pathname === "/clients/new") window.location.assign("/clients/new"); else nav("/clients/new"); }}><Icon name="plus" size={15} /></button>}
              </div>
              {filter !== null && (
                <label className="cc-space-filter"><span className="cc-sr-only">Filter clients</span>
                  <input autoFocus type="search" value={filter} onChange={(e) => setFilter(e.target.value)} onKeyDown={(e) => e.key === "Escape" && setFilter(null)} placeholder="Filter clients…" />
                </label>
              )}
              <NavLink end to="/clients" className={({ isActive }) => `cc-space-all${isActive ? " is-active" : ""}`}>
                <Icon name="users" size={16} /><span>All clients</span><span className="cc-tree-count">{clients?.length ?? ""}</span>
              </NavLink>
              <ul className="cc-tree" aria-label="Clients and their calendars">
                {list.map((c) => {
                  const open = expanded.includes(c.id);
                  const on = c.id === activeClient;
                  return (
                    <li key={c.id}>
                      <div className={`cc-space-row${on && !activeMonth ? " is-active" : ""}${on ? " is-current" : ""}`}>
                        <button type="button" className="cc-caret" aria-expanded={open} aria-controls={`cc-sub-${c.id}`} aria-label={`${open ? "Hide" : "Show"} ${c.name} calendars`} onClick={() => toggle(c.id)}>
                          <Icon name="chevron" size={14} />
                        </button>
                        <Link className="cc-space-link" to={`/clients/${c.id}`} aria-current={on && !activeMonth ? "page" : undefined} onClick={() => toggle(c.id, true)}>
                          <ClientDot c={c} /><span className="cc-client-name">{c.name}</span>
                        </Link>
                        {c.progress.total > 0 && <span className="cc-space-meta" title="Done this month">{c.progress.pct}%</span>}
                        <span className="cc-space-actions">
                          <Menu label={`${c.name} actions`} icon="more" className="cc-icon-btn cc-ghost cc-xs" align="left">
                            {(close) => (
                              <>
                                <MenuItem icon="home" onClick={() => { close(); nav(`/clients/${c.id}`); }}>Overview</MenuItem>
                                <MenuItem icon="list" onClick={() => { close(); nav(`/clients/${c.id}/calendars`); }}>Calendar history</MenuItem>
                                <MenuItem icon="calendar" onClick={() => { close(); nav(`/clients/${c.id}/calendar/${thisMonth()}`); }}>Open {MONTHS[new Date().getMonth()]} calendar</MenuItem>
                                {canOnboard && <MenuItem icon="edit" onClick={() => { close(); nav(`/clients/${c.id}/edit`); }}>Edit client details</MenuItem>}
                                {canImportCal && <MenuItem icon="upload" onClick={() => { close(); setImportFor({ clientId: c.id }); }}>Import calendar…</MenuItem>}
                                {(staff || me.isFirstApprover) && <MenuItem icon="plus" onClick={() => { close(); shell.newTask({ clientId: c.id }); }}>New task</MenuItem>}
                              </>
                            )}
                          </Menu>
                          {staff && <button type="button" className="cc-icon-btn cc-ghost cc-xs" aria-label={`Import calendar for ${c.name}`} onClick={() => setImportFor({ clientId: c.id })}><Icon name="plus" size={15} /></button>}
                        </span>
                      </div>
                      {open && (
                        <ul className="cc-tree-sub" id={`cc-sub-${c.id}`} aria-label={`${c.name} calendars`}>
                          {c.calendars.slice(0, MAX_MONTHS).map((cal) => {
                            const cur = on && activeMonth === cal.month;
                            return (
                              <li key={cal.id}>
                                <Link className={`cc-list-row${cur ? " is-active" : ""}`} aria-current={cur ? "page" : undefined} to={`/clients/${c.id}/calendar/${cal.month}`}>
                                  <Icon name="calendar" size={15} /><span className="cc-list-name">{monthLabel(cal.month)}</span>
                                  {cal.month === thisMonth() && <span className="cc-now-dot" title="This month" />}
                                  <span className="cc-tree-count">{cal.itemCount}</span>
                                </Link>
                              </li>
                            );
                          })}
                          {c.calendars.length > MAX_MONTHS && <li><Link className="cc-list-row cc-list-more" to={`/clients/${c.id}/calendars`}>All {c.calendars.length} calendars →</Link></li>}
                          {!c.calendars.length && (
                            <li className="cc-tree-empty">No calendars yet{staff && <> · <button type="button" className="cc-link-btn" onClick={() => setImportFor({ clientId: c.id })}>Import</button></>}</li>
                          )}
                        </ul>
                      )}
                    </li>
                  );
                })}
                {clients && !list.length && <li className="cc-tree-empty">{filter ? `No client matches “${filter}”` : "No clients yet"}</li>}
              </ul>
            </section>
          )}

          <div className="cc-spacer" />
          <SnowToggle collapsed={mini} />
          <div className="cc-user">
            <Avatar u={me} size={34} />
            <div className="cc-user-text"><div className="cc-user-name">{me.name}</div><div className="cc-user-role">{me.roleLabel}</div></div>
            <Menu label="Account" icon="more" align="left" className="cc-icon-btn cc-ghost cc-xs cc-user-more">
              {(close) => <MenuItem icon="logout" onClick={() => { close(); setConfirmLogout(true); }}>Sign out</MenuItem>}
            </Menu>
          </div>
        </aside>
        )}

        {/* ============================== main */}
        <div className="cc-main">
          <AppLights />
          <main id="cc-content" className="cc-main-inner"><Outlet /></main>
          {!onClientForm && <footer className="cc-footer">
            <span className="cc-footer-meta"><span className="cc-sync" aria-hidden="true" />connectCRM · Digital marketing workspace</span>
            <div className="cc-footer-quick" role="group" aria-label="Quick filters">
              {internal && <Link className="cc-chip-btn" to={staff ? "/tasks?due=today" : "/my-tasks"}><Icon name="clock" size={15} />Due today <b>{counts?.dueToday ?? "–"}</b></Link>}
              {internal && <Link className={`cc-chip-btn${counts?.overdue ? " is-warn" : ""}`} to={staff ? "/tasks?due=overdue" : "/my-tasks"}><Icon name="alert" size={15} />Overdue <b>{counts?.overdue ?? "–"}</b></Link>}
              <Link className="cc-chip-btn" to={internal ? "/approvals" : "/portal"}><Icon name="check" size={15} />{internal ? "Awaiting approval" : "To review"} <b>{counts?.approvals ?? "–"}</b></Link>
              {staff && <Link className="cc-chip-btn" to="/approvals?tab=needs-assignment"><Icon name="users" size={15} />Needs assignment <b>{counts?.needsAssignment ?? "–"}</b></Link>}
            </div>
          </footer>}
        </div>

        {/* ============================== mobile tab bar */}
        <nav className="cc-tabbar" aria-label="Quick navigation">
          <NavLink to={primary[0].to} end><Icon name={primary[0].icon} /><span>{primary[0].label}</span></NavLink>
          <NavLink to="/calendar"><Icon name="calendar" /><span>Calendar</span></NavLink>
          {staff || me.isFirstApprover
            ? <button type="button" className="cc-tab-main" aria-label="New task" onClick={() => shell.newTask()}><Icon name="plus" size={22} /></button>
            : <button type="button" className="cc-tab-main" aria-label="Today's posts" onClick={goToday}><Icon name="today" size={22} /></button>}
          <NavLink to={internal ? "/approvals" : "/portal"}>
            <Icon name="check" />
            <span>{internal ? "Approvals" : "Review"}</span>
            {!!counts?.approvals && <span className="cc-dot-count cc-dot-amber">{counts.approvals}</span>}
          </NavLink>
          <button type="button" onClick={() => setDrawer(true)} aria-controls="cc-sidebar" aria-expanded={drawer}>
            <Icon name={internal ? "users" : "menu"} /><span>{internal ? "Clients" : "Menu"}</span>
          </button>
        </nav>

        <ToastHost />
        {importFor && (
          <ImportCalendarModal
            clientId={importFor.clientId}
            month={importFor.month}
            onClose={() => setImportFor(null)}
            onDone={(cid, month) => { setImportFor(null); toggle(cid, true); nav(`/clients/${cid}/calendar/${month}`); }}
          />
        )}
        {taskId && <TaskModal key={taskId} id={taskId} onClose={closeTask} />}
        {creating && <CreateTaskModal clientId={Number(params.get("nc")) || undefined} date={params.get("nd") ?? undefined} onClose={closeNew}
          onCreated={(id) => setParams((p) => { p.delete("new"); p.delete("nc"); p.delete("nd"); p.set("task", String(id)); return p; })} />}
        {confirmLogout && (
          <div className="cc-modal-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) setConfirmLogout(false); }} onKeyDown={(e) => { if (e.key === "Escape") setConfirmLogout(false); }}>
            <div className="cc-modal so-modal" role="dialog" aria-modal="true" aria-labelledby="so-title">
              <h2 id="so-title" className="so-title">Sign out of connectCRM?</h2>
              <div className="so-user-card">
                <Avatar u={me} size={40} />
                <div className="so-user-meta">
                  <b>{me.name}</b>
                  <span>{me.email || me.username}</span>
                </div>
                <span className="so-role">{me.role.charAt(0).toUpperCase() + me.role.slice(1)}</span>
              </div>
              <p className="so-desc">You&apos;ll need to sign in again to access your calendars and approvals</p>
              <div className="so-actions">
                <button type="button" className="so-btn-out" onClick={async () => { setConfirmLogout(false); await logout(); nav("/login"); }}>Sign out</button>
                <button type="button" className="so-btn-cancel" autoFocus onClick={() => setConfirmLogout(false)}>Cancel</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </ShellContext>
    </FestiveProvider>
  );
}

function SideLink({ n, counts, sub }: { n: ReturnType<typeof navFor>[number]; counts: Counts | null; sub?: boolean }) {
  const b = n.badge && counts ? counts[n.badge] : 0;
  const { effectOn } = useFestive();
  return (
    <NavLink to={n.to} style={{ position: "relative" }} className={({ isActive }) => `cc-nav-link${sub ? " cc-nav-sub" : ""}${isActive ? " is-active" : ""}`}>
      {({ isActive }) => (
        <>
          {isActive && effectOn && <CardSnow on="nav" />}
          <Icon name={n.icon} /><span className="cc-nav-label">{n.label}</span>
          {b > 0 && <span className="cc-nav-count" aria-label={`${b} pending`}>{b}</span>}
        </>
      )}
    </NavLink>
  );
}

/* ------------------------------------------------------------------ page header with quick actions */
export function Header({ crumb, title, actions }: { crumb?: ReactNode; title: string; actions?: ReactNode }) {
  const me = useMe();
  const shell = useShell();
  const nav = useNavigate();
  const search = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");
  const staff = me.role === "admin" || me.role === "manager";
  const canOnboard = staff || !!me.canOnboardClient;
  const canImportCal = staff || !!me.canAddCalendarHistory;
  const internal = me.role !== "client";
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); search.current?.focus(); } };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);
  const loc = useLocation();
  void loc;
  return (
    <header className="cc-header">
      <title>{`${title} · connectCRM`}</title>
      <div className="cc-head-left">
        <button className="cc-btn cc-icon-btn cc-menu-btn" aria-label="Open menu" aria-controls="cc-sidebar" onClick={() => shell?.openDrawer()}><Icon name="menu" /></button>
        <button type="button" className="cc-btn cc-back-btn" onClick={() => {
          const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
          if (idx > 0) nav(-1); else nav("/clients");
        }}><Icon name="left" size={16} />Back</button>
        <div className="cc-header-title">
          {crumb && <div className="cc-crumb">{crumb}</div>}
          <h1>{title}</h1>
        </div>
      </div>
      <div className="cc-head-right">
        {internal && (
          <form className="cc-search" role="search" onSubmit={(e) => {
            e.preventDefault();
            if (!q.trim()) { search.current?.focus(); return; }
            nav(`/search?q=${encodeURIComponent(q.trim())}`);
          }}>
            <label className="cc-sr-only" htmlFor="cc-q">Search the workspace</label>
            <input ref={search} id="cc-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search posts, tasks, users…" />
            <button type="submit" className="cc-search-submit" aria-label="Search"><Icon name="search" size={17} /></button>
          </form>
        )}
        <div className="cc-quick" role="group" aria-label="Quick actions">
          {(staff || me.isFirstApprover) && (
            <Menu label="Create new" icon="plus" text="New" className="cc-btn cc-btn-primary cc-new-btn">
              {(close) => (
                <>
                  <MenuItem icon="tasks" onClick={() => { close(); shell.newTask(); }}>New task</MenuItem>
                  {canOnboard && <MenuItem icon="users" onClick={() => { close(); nav("/clients/new"); }}>New client (onboarding)</MenuItem>}
                  {canImportCal && <MenuItem icon="upload" onClick={() => { close(); shell.openImport(); }}>Import calendar (Excel)</MenuItem>}
                </>
              )}
            </Menu>
          )}
          {actions}
          <button type="button" className="cc-quick-btn" onClick={() => nav(`/calendar?view=day&date=${ymd(new Date())}`)} aria-label={`Today: ${shell.counts?.postsToday ?? 0} posts`} title="Today's posts">
            <Icon name="today" />{!!shell.counts?.postsToday && <span className="cc-dot-count">{shell.counts.postsToday}</span>}
          </button>
          <Notifications unread={shell.counts?.unread ?? 0} />
          <Menu label="Account" align="right" className="cc-quick-btn" icon="user">
            {(close) => (
              <>
                <MenuItem icon="user" onClick={() => { close(); nav("/profile"); }}>Profile</MenuItem>
                <MenuItem icon="clock" onClick={() => { close(); nav("/settings"); }}>Settings</MenuItem>
                <MenuItem icon="logout" onClick={() => { close(); shell.openLogout(); }}>Sign out</MenuItem>
              </>
            )}
          </Menu>
        </div>
      </div>
    </header>
  );
}

function Notifications({ unread }: { unread: number }) {
  const shell = useShell();
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<Awaited<ReturnType<typeof api.notifications>> | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const load = () => api.notifications().then(setRows, () => setRows((r) => r ?? []));
    load();
    window.addEventListener("cc:data", load); // new ones appear while the list is open
    const down = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", down);
    document.addEventListener("keydown", key);
    return () => { window.removeEventListener("cc:data", load); document.removeEventListener("mousedown", down); document.removeEventListener("keydown", key); };
  }, [open]);
  return (
    <div className="cc-menu-wrap" ref={ref}>
      <button type="button" className="cc-quick-btn" aria-label={`Notifications: ${unread} unread`} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <Icon name="bell" />{unread > 0 && <span className="cc-dot-count cc-dot-amber">{unread}</span>}
      </button>
      {open && (
        <div className="cc-notif" role="dialog" aria-label="Notifications">
          <div className="cc-notif-head"><b>Notifications</b>
            <button className="cc-link-btn" onClick={async () => { await api.readNotifications(); setRows((r) => r?.map((x) => ({ ...x, read: true })) ?? r); window.dispatchEvent(new Event("cc:data")); }}>Mark all read</button>
          </div>
          {!rows ? <div className="cc-notif-empty">Loading…</div> : !rows.length ? <div className="cc-notif-empty">You’re all caught up.</div> : (
            <ul>
              {rows.map((n) => (
                <li key={n.id}>
                  <button className={n.read ? "" : "is-unread"} onClick={() => { setOpen(false); api.readNotifications([n.id]).then(refreshAll, () => undefined); if (n.taskId) shell.openTask(n.taskId); }}>
                    <span>{n.text}</span><small>{ago(n.createdAt)}</small>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
