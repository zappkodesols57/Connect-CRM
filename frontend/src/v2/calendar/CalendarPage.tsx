import { useCallback, useEffect, useMemo, useState } from "react";
import { apiFetch } from "../../api/http";
import { CreateTaskModal, type TaskTeamMember } from "../components/CreateTaskModal";
import { api } from "../lib/api";
import type { ClientSummary } from "../types";
import { CLIENT_VISIBLE, DOW, MONTHS, PLATFORM, POST_STATUSES, PRODUCTION_STATUSES, REVIEW_STATUSES, STATUS, STEP_LEVEL, statusLabel } from "./constants";
import { useMonths } from "./useCalendar";
import type { CalendarItem, CurrentUser, Platform, View } from "./types";

/* ------------------------------------------------------------------ helpers */
const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const monthKey = (y: number, m: number) => `${y}-${pad(m + 1)}`;
const parse = (s: string) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const sameDay = (a: Date, b: Date) => ymd(a) === ymd(b);
const time12 = (t: string) => { const [h, m] = t.split(":").map(Number); return `${((h + 11) % 12) + 1}:${pad(m)} ${h < 12 ? "AM" : "PM"}`; };
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

/* URL state: ?view=day&date=2026-12-14&client=all */
function readUrl(today: Date) {
  const p = new URLSearchParams(location.search);
  const date = p.get("date");
  const d = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? parse(date) : today;
  return { date: d, view: (p.get("view") === "day" ? "day" : "month") as View, client: p.get("client") ?? "all" };
}

/* ------------------------------------------------------------------ small parts */
function PlatformBadge({ p, size = "sm" }: { p: Platform; size?: "sm" | "md" }) {
  return <span className={`cc-pb cc-pb-${size}`} style={{ background: PLATFORM[p].color }} title={PLATFORM[p].name}>{p.toUpperCase()}</span>;
}

function StatusPill({ item, role }: { item: CalendarItem; role: CurrentUser["role"] }) {
  const s = STATUS[item.status];
  return <span className="cc-pill" style={{ background: s.bg, color: s.fg }}>{statusLabel(item.status, role)}</span>;
}

function Chevron({ dir }: { dir: "left" | "right" }) {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d={dir === "left" ? "M15 18l-6-6 6-6" : "M9 6l6 6-6 6"} /></svg>;
}

/* ------------------------------------------------------------------ page */
interface Props {
  user: CurrentUser;
  /** Pass new Date() in production; the demo uses 14 Dec 2026 */
  today?: Date;
  /** Where "Open" / "Review" goes */
  creativeHref?: (item: CalendarItem) => string;
}

export function CalendarPage({ user, today = new Date(), creativeHref = (i) => `/creative/${i.id}` }: Props) {
  const role = user.role;
  const isClient = role === "client";
  const isEmployee = role === "employee";

  const init = useMemo(() => readUrl(today), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [selected, setSelected] = useState<Date>(init.date);
  const [view, setView] = useState<View>(init.view);
  const [client, setClient] = useState<string>(isClient ? user.clientId ?? "all" : init.client);
  const [off, setOff] = useState<Set<Platform>>(new Set());
  const [mine, setMine] = useState(true);

  const y = selected.getFullYear();
  const m = selected.getMonth();

  // Keep the URL in sync; a view change is a new history entry so Back returns to Month view
  const syncUrl = useCallback((d: Date, v: View, c: string, push: boolean) => {
    const p = new URLSearchParams(location.search);
    p.set("view", v); p.set("date", ymd(d));
    if (!isClient) p.set("client", c);
    const url = `${location.pathname}?${p}`;
    push ? history.pushState(null, "", url) : history.replaceState(null, "", url);
  }, [isClient]);

  useEffect(() => {
    const onPop = () => { const s = readUrl(today); setSelected(s.date); setView(s.view); if (!isClient) setClient(s.client); };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [today, isClient]);

  const go = (d: Date, v: View = view) => { setSelected(d); setView(v); syncUrl(d, v, client, v !== view); };

  // Months needed: the selected month + any month the day-view week strip touches
  const monday = new Date(y, m, selected.getDate() - ((selected.getDay() + 6) % 7));
  const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
  const needed: [number, number][] = [[y, m]];
  [monday, sunday].forEach((d) => { if (d.getMonth() !== m) needed.push([d.getFullYear(), d.getMonth()]); });
  const { data, loading, error, retry } = useMonths(needed);
  const canCreate = user.role === "admin" || user.role === "manager";
  const [showCreateTask, setShowCreateTask] = useState(false);
  const [liveClients, setLiveClients] = useState<ClientSummary[]>([]);
  const [liveTeam, setLiveTeam] = useState<TaskTeamMember[]>([]);
  const [taskMsg, setTaskMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!canCreate) return;
    api.clients().then((r) => setLiveClients(Array.isArray(r) ? r : [])).catch(() => setLiveClients([]));
    apiFetch("/api/auth/team-members/")
      .then((r) => (r.ok ? r.json() : []))
      .then((raw) => setLiveTeam(Array.isArray(raw) ? raw : Array.isArray(raw?.results) ? raw.results : []))
      .catch(() => setLiveTeam([]));
  }, [canCreate]);

  /* -------- role + filter rules (the API should apply the role rules too) -------- */
  const visible = useCallback((it: CalendarItem) => {
    if (off.has(it.platform)) return false;
    if (client !== "all" && it.client.id !== client) return false;
    if (isClient && !CLIENT_VISIBLE.includes(it.status)) return false;
    if (isEmployee && mine && it.assignee?.id !== user.id) return false;
    return true;
  }, [off, client, isClient, isEmployee, mine, user.id]);

  const itemsOn = useCallback((d: Date) => (data[monthKey(d.getFullYear(), d.getMonth())]?.items ?? []).filter((i) => i.date === ymd(d) && visible(i)), [data, visible]);
  const monthData = data[monthKey(y, m)];
  const monthItems = useMemo(() => (monthData?.items ?? []).filter(visible), [monthData, visible]);
  const dayItems = itemsOn(selected);

  /* -------- summary -------- */
  const base = view === "day" ? dayItems : monthItems;
  const summary = [
    { n: base.length, label: view === "day" ? "items this day" : "items this month" },
    { n: base.filter((i) => POST_STATUSES.includes(i.status)).length, label: "posts scheduled or live" },
    { n: base.filter((i) => REVIEW_STATUSES.includes(i.status)).length, label: isClient ? "waiting for your review" : "awaiting approval" },
    ...(isClient ? [] : [{ n: base.filter((i) => PRODUCTION_STATUSES.includes(i.status)).length, label: "in production" }])
  ];

  /* -------- navigation -------- */
  const shiftMonth = (n: number) => {
    const first = new Date(y, m + n, 1);
    const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    go(new Date(first.getFullYear(), first.getMonth(), Math.min(selected.getDate(), last)), "month");
  };
  const shiftDay = (n: number) => go(new Date(y, m, selected.getDate() + n));
  const setMonthYear = (yy: number, mm: number) => {
    const last = new Date(yy, mm + 1, 0).getDate();
    go(new Date(yy, mm, Math.min(selected.getDate(), last)), "month");
  };
  const togglePlatform = (p: Platform) => setOff((s) => { const n = new Set(s); n.has(p) ? n.delete(p) : n.add(p); return n; });

  /* -------- month grid cells -------- */
  const offset = (new Date(y, m, 1).getDay() + 6) % 7;
  const daysIn = new Date(y, m + 1, 0).getDate();
  const cellCount = Math.ceil((offset + daysIn) / 7) * 7;
  const cells = Array.from({ length: cellCount }, (_, i) => new Date(y, m, i - offset + 1));
  const years = [today.getFullYear() - 1, today.getFullYear(), today.getFullYear() + 1];
  if (!years.includes(y)) years.push(y);

  const legend = (isClient ? (["client", "approved", "posted"] as const) : (Object.keys(STATUS) as (keyof typeof STATUS)[]));

  return (
    <main className="cc-content">
      {/* ---------------- toolbar ---------------- */}
      {taskMsg && (
        <div style={{ padding: "10px 14px", borderRadius: 10, background: "#ECFDF3", color: "#067647", border: "1px solid #ABEFC6", fontSize: 13, fontWeight: 600, marginBottom: 12, display: "flex", justifyContent: "space-between" }}>
          <span>{taskMsg}</span>
          <button type="button" onClick={() => setTaskMsg(null)} style={{ border: 0, background: "none", cursor: "pointer", fontWeight: 700, color: "inherit" }}>×</button>
        </div>
      )}
      <div className="cc-toolbar">
        <button className="cc-btn cc-icon-btn" onClick={() => (view === "day" ? shiftDay(-1) : shiftMonth(-1))} aria-label={view === "day" ? "Previous day" : "Previous month"}><Chevron dir="left" /></button>
        <label><span className="cc-sr-only">Month</span>
          <select className="cc-select" value={m} onChange={(e) => setMonthYear(y, Number(e.target.value))}>
            {MONTHS.map((name, i) => <option key={name} value={i}>{name}</option>)}
          </select>
        </label>
        <label><span className="cc-sr-only">Year</span>
          <select className="cc-select" value={y} onChange={(e) => setMonthYear(Number(e.target.value), m)}>
            {years.sort().map((yy) => <option key={yy} value={yy}>{yy}</option>)}
          </select>
        </label>
        <button className="cc-btn cc-icon-btn" onClick={() => (view === "day" ? shiftDay(1) : shiftMonth(1))} aria-label={view === "day" ? "Next day" : "Next month"}><Chevron dir="right" /></button>
        <button className="cc-btn" onClick={() => go(today)}>Today</button>
        <span className="cc-spacer" />
        <div className="cc-segmented" role="group" aria-label="View">
          <button aria-pressed={view === "month"} onClick={() => go(selected, "month")}>Month</button>
          <button aria-pressed={view === "day"} onClick={() => go(selected, "day")}>Day</button>
        </div>
        {canCreate && (
          <button
            type="button"
            className="cc-btn"
            style={{ background: "#4F46E5", color: "#fff", borderColor: "#4F46E5", fontWeight: 600 }}
            onClick={() => setShowCreateTask(true)}
          >
            + New task
          </button>
        )}
      </div>

      {/* ---------------- filters ---------------- */}
      <div className="cc-filters">
        {!isClient && (
          <label><span className="cc-sr-only">Client</span>
            <select className="cc-select cc-select-light" value={client} onChange={(e) => { setClient(e.target.value); syncUrl(selected, view, e.target.value, false); }}>
              <option value="all">All clients</option>
              {liveClients.map((c) => <option key={c.id} value={String(c.id)}>{c.name}</option>)}
            </select>
          </label>
        )}
        {(Object.keys(PLATFORM) as Platform[]).map((p) => (
          <button key={p} className="cc-filter-chip" aria-pressed={!off.has(p)} onClick={() => togglePlatform(p)}>
            <PlatformBadge p={p} />{PLATFORM[p].name}
          </button>
        ))}
        {isEmployee && (
          <label className="cc-check"><input type="checkbox" checked={mine} onChange={() => setMine((v) => !v)} />Only my creatives</label>
        )}
      </div>

      {/* ---------------- summary ---------------- */}
      <div className="cc-summary">
        {summary.map((s) => <div key={s.label} className="cc-card cc-stat"><strong>{s.n}</strong><span>{s.label}</span></div>)}
      </div>

      {error && (
        <div className="cc-card cc-error" role="alert">Couldn’t load the calendar. <button className="cc-btn" onClick={retry}>Try again</button></div>
      )}

      {/* ---------------- month view ---------------- */}
      {view === "month" && (
        <div className="cc-card cc-month" aria-busy={loading}>
          <div className="cc-dows" aria-hidden="true">{DOW.map((d) => <div key={d}>{d}</div>)}</div>

          <div className="cc-grid">
            {cells.map((d) => {
              const inMonth = d.getMonth() === m;
              const list = inMonth ? itemsOn(d) : [];
              const isToday = sameDay(d, today);
              const isSel = inMonth && sameDay(d, selected);
              const ev = inMonth ? monthData?.events[ymd(d)] : undefined;
              const open = () => go(d, "day");
              return (
                <div key={ymd(d)} className={`cc-day${inMonth ? "" : " is-out"}${isSel ? " is-selected" : ""}`}>
                  <button className="cc-day-head" onClick={open} aria-label={`${d.getDate()} ${MONTHS[d.getMonth()]}, ${plural(list.length, "item")}. Open day view`}>
                    <span className={`cc-day-num${isToday ? " is-today" : ""}`}>{d.getDate()}</span>
                    {ev ? <span className="cc-event">{ev}</span> : <span className="cc-day-count">{list.length ? plural(list.length, "item") : ""}</span>}
                  </button>
                  {loading && inMonth && !list.length ? <span className="cc-skeleton" /> : null}
                  {list.slice(0, 3).map((it) => (
                    <button key={it.id} className="cc-chip" onClick={open} style={{ background: STATUS[it.status].bg, color: STATUS[it.status].fg }} title={`${it.title} · ${statusLabel(it.status, role)}`}>
                      <PlatformBadge p={it.platform} /><span className="cc-chip-text">{it.title}</span>
                    </button>
                  ))}
                  {list.length > 3 && <button className="cc-chip cc-more" onClick={open}>+{list.length - 3} more</button>}
                </div>
              );
            })}
          </div>

          {/* phones: agenda list instead of the grid */}
          <div className="cc-agenda">
            {cells.filter((d) => d.getMonth() === m && itemsOn(d).length).map((d) => (
              <button key={ymd(d)} className="cc-agenda-row" onClick={() => go(d, "day")}>
                <span className="cc-agenda-date"><small>{DOW[(d.getDay() + 6) % 7]}</small><b>{d.getDate()}</b></span>
                <span className="cc-agenda-items">
                  {itemsOn(d).slice(0, 3).map((it) => (
                    <span key={it.id} className="cc-chip" style={{ background: STATUS[it.status].bg, color: STATUS[it.status].fg }}><PlatformBadge p={it.platform} /><span className="cc-chip-text">{it.title}</span></span>
                  ))}
                  {itemsOn(d).length > 3 && <span className="cc-more">+{itemsOn(d).length - 3} more</span>}
                </span>
              </button>
            ))}
            {!loading && !monthItems.length && <p className="cc-empty">No creatives or posts this month.</p>}
          </div>
        </div>
      )}

      {/* ---------------- day view ---------------- */}
      {view === "day" && (
        <DayView
          role={role}
          selected={selected}
          items={dayItems}
          monday={monday}
          itemsOn={itemsOn}
          onPick={(d) => go(d)}
          onPrev={() => shiftDay(-1)}
          onNext={() => shiftDay(1)}
          onBack={() => go(selected, "month")}
          creativeHref={creativeHref}
        />
      )}

      {/* ---------------- legend ---------------- */}
      <div className="cc-legend">
        {legend.map((k) => <span key={k}><i style={{ background: STATUS[k].fg }} />{statusLabel(k, role)}</span>)}
      </div>
      <CreateTaskModal
        open={showCreateTask}
        onClose={() => setShowCreateTask(false)}
        clients={liveClients}
        team={liveTeam}
        onSuccess={(msg) => {
          setTaskMsg(msg);
          retry();
        }}
        onError={(msg) => setTaskMsg(msg)}
      />
    </main>
  );
}

/* ------------------------------------------------------------------ day view */
interface DayProps {
  role: CurrentUser["role"];
  selected: Date;
  items: CalendarItem[];
  monday: Date;
  itemsOn: (d: Date) => CalendarItem[];
  onPick: (d: Date) => void;
  onPrev: () => void;
  onNext: () => void;
  onBack: () => void;
  creativeHref: (i: CalendarItem) => string;
}

function DayView({ role, selected, items, monday, itemsOn, onPick, onPrev, onNext, onBack, creativeHref }: DayProps) {
  const isClient = role === "client";
  const posts = items.filter((i) => POST_STATUSES.includes(i.status));
  const work = items.filter((i) => !POST_STATUSES.includes(i.status));
  const week = Array.from({ length: 7 }, (_, k) => new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + k));

  return (
    <div className="cc-dayview">
      <div className="cc-card cc-day-top">
        <div className="cc-day-top-row">
          <button className="cc-btn" onClick={onBack}>← Back to month</button>
          <h2>{selected.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</h2>
          <button className="cc-btn cc-icon-btn" onClick={onPrev} aria-label="Previous day"><Chevron dir="left" /></button>
          <button className="cc-btn cc-icon-btn" onClick={onNext} aria-label="Next day"><Chevron dir="right" /></button>
        </div>
        <div className="cc-week">
          {week.map((d, k) => {
            const n = itemsOn(d).length;
            const on = sameDay(d, selected);
            return (
              <button key={ymd(d)} className="cc-week-day" aria-pressed={on} onClick={() => onPick(d)} aria-label={`${d.toDateString()}, ${plural(n, "item")}`}>
                <span className="cc-week-dow">{DOW[k]}</span>
                <strong>{d.getDate()}</strong>
                <span className="cc-week-count">{n ? plural(n, "item") : "—"}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="cc-day-lists">
        <section className="cc-card cc-list cc-list-posts">
          <div className="cc-list-head"><h3>Posts</h3><span>Scheduled or live on this date · {posts.length}</span></div>
          {posts.map((it) => (
            <div key={it.id} className="cc-row">
              <div className="cc-row-time">{time12(it.time)}</div>
              <PlatformBadge p={it.platform} size="md" />
              <div className="cc-row-main"><div className="cc-row-title">{it.title}</div><div className="cc-row-sub">{it.client.name} · {PLATFORM[it.platform].name} {it.format}</div></div>
              <StatusPill item={it} role={role} />
              <a className="cc-link" href={it.status === "posted" && it.postUrl ? it.postUrl : creativeHref(it)} target={it.status === "posted" && it.postUrl ? "_blank" : undefined} rel="noopener">
                {it.status === "posted" ? "View post" : isClient ? "View" : "Open"}
              </a>
            </div>
          ))}
          {!posts.length && <p className="cc-empty">No posts going live on this date.</p>}
        </section>

        <section className="cc-card cc-list cc-list-work">
          <div className="cc-list-head">
            <h3>{isClient ? "Waiting for your review" : "Creatives in progress"}</h3>
            <span>{isClient ? "Approve or suggest changes" : "Planned for this date"} · {work.length}</span>
          </div>
          {work.map((it) => {
            const lvl = STEP_LEVEL[it.status];
            return (
              <div key={it.id} className="cc-row">
                <PlatformBadge p={it.platform} size="md" />
                <div className="cc-row-main">
                  <div className="cc-row-title">{it.title}</div>
                  <div className="cc-row-sub">{it.client.name} · {PLATFORM[it.platform].name} {it.format} · posts {time12(it.time)}</div>
                  <div className="cc-row-status"><StatusPill item={it} role={role} /></div>
                </div>
                {!isClient && it.assignee && (
                  <>
                    <div className="cc-assignee"><span className="cc-avatar" style={{ background: it.assignee.color }}>{it.assignee.initials}</span><span>{it.assignee.name}</span></div>
                    <div className="cc-steps" role="img" aria-label={`Approval step ${Math.min(lvl + 1, 4)} of 4`}>
                      {[0, 1, 2, 3].map((k) => <span key={k} className={k < lvl ? "done" : k === lvl ? "current" : ""} />)}
                    </div>
                  </>
                )}
                <a className="cc-link" href={creativeHref(it)}>{isClient ? "Review" : "Open"}</a>
              </div>
            );
          })}
          {!work.length && <p className="cc-empty">{isClient ? "Nothing waiting for you on this date." : "No creatives in progress for this date."}</p>}
        </section>
      </div>
    </div>
  );
}
