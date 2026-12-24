import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { useMe } from "../auth/AuthContext";
import { Icon } from "../components/Icon";
import { CalendarMonthControl } from "../components/CalendarMonthControl";
import { Avatars, ErrorBox, PlatformBadge, PlatformBadges, platformNames, platformsOf, StagePill } from "../components/ui";
import { Header, useShell } from "../layout/AppShell";
import { api } from "../lib/api";
import { toast } from "../components/Toast";
import { refreshAll } from "../lib/http";
import { DOW, LEGEND, MONTHS, PIPELINE, PLATFORM, STAGE, stageLabel, typeLabel, visual } from "../lib/constants";
import { fmtDate, fmtDateTime, fmtTime, monthKey, parseYmd, plural, ymd } from "../lib/format";
import { useData } from "../lib/useData";
import type { CalendarMonth, Platform, TaskSummary } from "../lib/types";

type View = "month" | "day";
const sameDay = (a: Date, b: Date) => ymd(a) === ymd(b);
const LIVE = (t: TaskSummary) => t.stage === "posted" || (t.stage === "client_approval" && t.clientApproved);
const REVIEW = (t: TaskSummary) => ["approval_1", "approval_2", "approval_3"].includes(t.stage) || (t.stage === "client_approval" && !t.clientApproved);

/** Standalone page: /calendar (all clients the user can see). */
export function CalendarRoute() {
  const me = useMe();
  return (
    <>
      <Header crumb={me.role === "client" ? me.clientName : "Workspace"} title="Content calendar" />
      <Calendar />
    </>
  );
}

/**
 * Month grid → Day view → Task modal. State lives in the URL (?view=day&date=2026-12-14&client=3)
 * so Back/Forward and refresh work. Switching view pushes history; moving dates replaces it.
 */
export function Calendar({ lockedClientId, onMonthChange }: { lockedClientId?: number; onMonthChange?: (key: string) => void }) {
  const me = useMe();
  const shell = useShell();
  const [params, setParams] = useSearchParams();
  const today = useMemo(() => new Date(), []);
  const isClient = me.role === "client";
  const canCreate = me.role === "admin" || me.role === "manager" || me.isFirstApprover;

  const selected = params.get("date") && /^\d{4}-\d{2}-\d{2}$/.test(params.get("date")!) ? parseYmd(params.get("date")!) : today;
  const view: View = params.get("view") === "day" ? "day" : "month";
  const clientFilter = lockedClientId ?? (Number(params.get("client")) || null);
  const [off, setOff] = useState<Set<Platform>>(new Set());
  const [mine, setMine] = useState(false);

  const [menuDay, setMenuDay] = useState<string | null>(null); // date whose "Add task" popup is open
  useEffect(() => {
    if (!menuDay) return;
    const down = (e: MouseEvent) => { if (!(e.target as HTMLElement).closest(".cc-day-menu")) setMenuDay(null); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setMenuDay(null); };
    document.addEventListener("mousedown", down);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", down); document.removeEventListener("keydown", esc); };
  }, [menuDay]);

  const go = useCallback((d: Date, v: View = view) => {
    setParams((p) => { p.set("date", ymd(d)); p.set("view", v); return p; }, { replace: v === view });
  }, [setParams, view]);

  const y = selected.getFullYear(), m = selected.getMonth();
  const key = monthKey(y, m);
  useEffect(() => { onMonthChange?.(key); }, [key, onMonthChange]);

  // months needed: selected month + any month the day-view week strip touches
  const monday = new Date(y, m, selected.getDate() - ((selected.getDay() + 6) % 7));
  const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
  const keys = [...new Set([key, monthKey(monday.getFullYear(), monday.getMonth()), monthKey(sunday.getFullYear(), sunday.getMonth())])];
  const { data, loading, error, reload } = useData(
    () => Promise.all(keys.map((k) => api.calendar(k, clientFilter))).then((list) => Object.fromEntries(list.map((x) => [x.month, x])) as Record<string, CalendarMonth>),
    [keys.join(","), clientFilter]
  );

  const visible = useCallback((t: TaskSummary) => platformsOf(t).some((p) => !off.has(p)) && (!mine || t.assignees.some((a) => a.id === me.id)), [off, mine, me.id]);
  const itemsOn = useCallback((d: Date) => (data?.[monthKey(d.getFullYear(), d.getMonth())]?.items ?? []).filter((t) => t.date === ymd(d) && visible(t)), [data, visible]);
  const { data: indEvents } = useData(() => api.industryEvents(m + 1, clientFilter), [m, clientFilter]);
  const indByDay = useMemo(() => {
    const map = new Map<number, string>();
    for (const e of indEvents ?? []) {
      const prev = map.get(e.day);
      map.set(e.day, prev ? `${prev} · ${e.title}` : e.title);
    }
    return map;
  }, [indEvents]);

  const month = data?.[key];
  const monthItems = useMemo(() => (month?.items ?? []).filter(visible), [month, visible]);
  const dayItems = itemsOn(selected);
  const base = view === "day" ? dayItems : monthItems;

  const shiftMonth = (n: number) => {
    const first = new Date(y, m + n, 1);
    go(new Date(first.getFullYear(), first.getMonth(), Math.min(selected.getDate(), new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate())), "month");
  };
  const shiftDay = (n: number) => go(new Date(y, m, selected.getDate() + n));
  const setMonthYear = (yy: number, mm: number) => go(new Date(yy, mm, Math.min(selected.getDate(), new Date(yy, mm + 1, 0).getDate())), "month");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (e.target as HTMLElement | null)?.isContentEditable) return;
      if (e.key === "ArrowLeft") { e.preventDefault(); view === "day" ? shiftDay(-1) : shiftMonth(-1); }
      else if (e.key === "ArrowRight") { e.preventDefault(); view === "day" ? shiftDay(1) : shiftMonth(1); }
      else if (e.key.toLowerCase() === "t") { e.preventDefault(); go(today); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const offset = (new Date(y, m, 1).getDay() + 6) % 7;
  const cells = Array.from({ length: Math.ceil((offset + new Date(y, m + 1, 0).getDate()) / 7) * 7 }, (_, i) => new Date(y, m, i - offset + 1));
  const legend = isClient ? (["client_approval", "ready", "posted"] as const) : LEGEND;

  return (
    <div className="cc-content">
      <div className="cc-toolbar">
        <CalendarMonthControl
          year={y}
          month={m}
          todayYear={today.getFullYear()}
          todayMonth={today.getMonth()}
          onPrev={() => (view === "day" ? shiftDay(-1) : shiftMonth(-1))}
          onNext={() => (view === "day" ? shiftDay(1) : shiftMonth(1))}
          onSelect={setMonthYear}
          onToday={() => go(today)}
          prevAriaLabel={view === "day" ? "Previous day" : "Previous month"}
          nextAriaLabel={view === "day" ? "Next day" : "Next month"}
        />
        <span className="cc-spacer" />
        {canCreate && <button className="cc-btn" onClick={() => shell.newTask({ clientId: clientFilter ?? undefined, date: ymd(selected) })}><Icon name="plus" size={16} />Task</button>}
        <div className="cc-segmented" role="group" aria-label="View">
          <button aria-pressed={view === "month"} onClick={() => go(selected, "month")}>Month</button>
          <button aria-pressed={view === "day"} onClick={() => go(selected, "day")}>Day</button>
        </div>
      </div>

      <div className="cc-filters">
        {!isClient && !lockedClientId && (
          <label><span className="cc-sr-only">Client</span>
            <select className="cc-select cc-select-light" value={clientFilter ?? ""} onChange={(e) => setParams((p) => { e.target.value ? p.set("client", e.target.value) : p.delete("client"); return p; }, { replace: true })}>
              <option value="">All clients</option>
              {shell.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
        )}
        {(Object.keys(PLATFORM) as Platform[]).map((p) => (
          <button key={p} className="cc-filter-chip" aria-pressed={!off.has(p)} onClick={() => setOff((s) => { const n = new Set(s); n.has(p) ? n.delete(p) : n.add(p); return n; })}>
            <PlatformBadge p={p} />{PLATFORM[p].name}
          </button>
        ))}
        {me.role === "employee" && <label className="cc-check"><input type="checkbox" checked={mine} onChange={() => setMine((v) => !v)} />Only my tasks</label>}
      </div>

      <div className="cc-summary">
        <div className="cc-stat"><strong>{base.length}</strong><span>{view === "day" ? "items this day" : "items this month"}</span></div>
        <div className="cc-stat"><strong>{base.filter(LIVE).length}</strong><span>scheduled or posted</span></div>
        <div className="cc-stat"><strong>{base.filter(REVIEW).length}</strong><span>{isClient ? "waiting for your review" : "in approval"}</span></div>
        {!isClient && <div className="cc-stat"><strong>{base.filter((t) => !LIVE(t) && !REVIEW(t)).length}</strong><span>in production</span></div>}
      </div>

      {error && <ErrorBox message={`Couldn’t load the calendar. ${error}`} onRetry={reload} />}

      {view === "month" ? (
        <div className="cc-card cc-month" aria-busy={loading}>
          <div className="cc-dows" aria-hidden="true">{DOW.map((d) => <div key={d}>{d}</div>)}</div>
          <div className="cc-grid">
            {cells.map((d) => {
              const inMonth = d.getMonth() === m;
              const list = inMonth ? itemsOn(d) : [];
              const ev = inMonth ? (month?.events[ymd(d)] ?? list.find((t) => t.occasion)?.occasion ?? indByDay.get(d.getDate())) : undefined;
              const open = () => go(d, "day");
              const pick = () => (canCreate ? setMenuDay(ymd(d)) : open()); // people who can't add tasks go straight to the day
              const past = ymd(d) < ymd(today);
              return (
                <div key={ymd(d)} className={`cc-day${inMonth ? "" : " is-out"}${inMonth && sameDay(d, selected) ? " is-selected" : ""}`}
                  onClick={(e) => { if (e.target === e.currentTarget) pick(); }}>
                  <button className="cc-day-head" onClick={pick} aria-expanded={canCreate ? menuDay === ymd(d) : undefined} aria-label={`${d.getDate()} ${MONTHS[d.getMonth()]}, ${plural(list.length, "item")}. ${canCreate ? "Add a task or open the day" : "Open day view"}`}>
                    <span className={`cc-day-num${sameDay(d, today) ? " is-today" : ""}`}>{d.getDate()}</span>
                    {ev ? <span className="cc-event">{ev}</span> : <span className="cc-day-count">{list.length ? plural(list.length, "item") : ""}</span>}
                  </button>
                  {menuDay === ymd(d) && (
                    <div className="cc-day-menu" role="group" aria-label={`${d.getDate()} ${MONTHS[d.getMonth()]}`}>
                      <button autoFocus={!past} className="cc-menu-item" disabled={past} onClick={() => { setMenuDay(null); shell.newTask({ clientId: clientFilter ?? undefined, date: ymd(d) }); }}><Icon name="plus" size={16} />Add task</button>
                      {past && <small>Tasks can’t be added to past dates.</small>}
                      <button autoFocus={past} className="cc-menu-item" onClick={() => { setMenuDay(null); open(); }}><Icon name="calendar" size={16} />Open day</button>
                    </div>
                  )}
                  {loading && inMonth && !data ? <span className="cc-skeleton" /> : null}
                  {list.slice(0, 3).map((t) => {
                    const s = STAGE[visual(t)];
                    return (
                      <button key={t.id} className="cc-chip" onClick={() => shell.openTask(t.id)} style={{ background: s.bg, color: s.fg }} title={`${t.title} · ${platformNames(t)} · ${stageLabel(visual(t), me.role)}`}>
                        <PlatformBadges task={t} /><span className="cc-chip-text">{t.title}</span>
                        {t.isGenerated && canCreate && (
                          <span role="button" tabIndex={0} className="cc-chip-del" aria-label={`Remove ${t.title}`}
                            onClick={async (e) => { e.stopPropagation(); await api.deleteTask(t.id); toast("Task removed"); refreshAll(); }}>×</span>
                        )}
                      </button>
                    );
                  })}
                  {list.length > 3 && <button className="cc-chip cc-more" onClick={open}>+{list.length - 3} more</button>}
                </div>
              );
            })}
          </div>
          <div className="cc-agenda">
            {cells.filter((d) => d.getMonth() === m && itemsOn(d).length).map((d) => (
              <div key={ymd(d)} className="cc-agenda-row">
                <button className="cc-agenda-date" onClick={() => go(d, "day")} aria-label={`Open ${fmtDate(ymd(d))}`}><small>{DOW[(d.getDay() + 6) % 7]}</small><b>{d.getDate()}</b></button>
                <span className="cc-agenda-items">
                  {itemsOn(d).map((t) => {
                    const s = STAGE[visual(t)];
                    return <button key={t.id} className="cc-chip" style={{ background: s.bg, color: s.fg }} onClick={() => shell.openTask(t.id)}><PlatformBadges task={t} /><span className="cc-chip-text">{t.title}</span></button>;
                  })}
                </span>
              </div>
            ))}
            {!loading && !monthItems.length && <p className="cc-empty-line">Nothing planned this month.</p>}
          </div>
        </div>
      ) : (
        <DayView selected={selected} items={dayItems} monday={monday} occasion={month?.events[ymd(selected)] ?? indByDay.get(selected.getDate())} itemsOn={itemsOn}
          onPick={(d) => go(d)} onPrev={() => shiftDay(-1)} onNext={() => shiftDay(1)} onBack={() => go(selected, "month")} />
      )}

      <div className="cc-legend">{legend.map((k) => <span key={k}><i style={{ background: STAGE[k].solid }} />{stageLabel(k, me.role)}</span>)}</div>
    </div>
  );
}

function DayView({ selected, items, monday, occasion, itemsOn, onPick, onPrev, onNext, onBack }: {
  selected: Date; items: TaskSummary[]; monday: Date; occasion?: string; itemsOn: (d: Date) => TaskSummary[];
  onPick: (d: Date) => void; onPrev: () => void; onNext: () => void; onBack: () => void;
}) {
  const me = useMe();
  const shell = useShell();
  const isClient = me.role === "client";
  const week = Array.from({ length: 7 }, (_, k) => new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + k));
  const posts = items.filter(LIVE);
  const work = items.filter((t) => !LIVE(t));
  const step = (t: TaskSummary) => Math.max(0, PIPELINE.indexOf(t.stage === "changes_requested" ? "working" : t.stage));

  const row = (t: TaskSummary) => (
    <div key={t.id} className="cc-row">
      <div className="cc-row-time">{fmtTime(t.time)}</div>
      <PlatformBadges task={t} size="md" />
      <div className="cc-row-mainwrap">
        <button className="cc-row-main cc-row-open" onClick={() => shell.openTask(t.id)}>
          <span className="cc-row-title">{t.title}</span>
          <span className="cc-row-sub">{t.client.name} · {platformNames(t)} {typeLabel(t.contentType)}{t.round > 1 ? ` · Round ${t.round}` : ""}</span>
        </button>
        <div className="cc-row-status"><StagePill task={t} role={me.role} />{!isClient && t.dueAt && <span className="cc-due">Due {fmtDateTime(t.dueAt)}</span>}</div>
      </div>
      {!isClient && (
        <>
          <div className="cc-assignee"><Avatars users={t.assignees} /></div>
          <div className="cc-steps" role="img" aria-label={`Stage ${step(t) + 1} of ${PIPELINE.length}`}>
            {PIPELINE.map((s, k) => <span key={s} className={k < step(t) ? "done" : k === step(t) ? "current" : ""} />)}
          </div>
        </>
      )}
      <button className="cc-link-btn" onClick={() => shell.openTask(t.id)}>{isClient && t.stage === "client_approval" && !t.clientApproved ? "Review" : "Open"}</button>
    </div>
  );

  return (
    <div className="cc-dayview">
      <div className="cc-card cc-day-top">
        <div className="cc-day-top-row">
          <button className="cc-btn" onClick={onBack}><Icon name="left" size={16} />Back to month</button>
          <h2>{selected.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}{occasion && <span className="cc-occasion">{occasion}</span>}</h2>
          <button className="cc-btn cc-icon-btn" onClick={onPrev} aria-label="Previous day"><Icon name="left" /></button>
          <button className="cc-btn cc-icon-btn" onClick={onNext} aria-label="Next day"><Icon name="chevron" /></button>
        </div>
        <div className="cc-week">
          {week.map((d, k) => {
            const n = itemsOn(d).length;
            return (
              <button key={ymd(d)} className="cc-week-day" aria-pressed={sameDay(d, selected)} onClick={() => onPick(d)} aria-label={`${d.toDateString()}, ${plural(n, "item")}`}>
                <span className="cc-week-dow">{DOW[k]}</span><strong>{d.getDate()}</strong><span className="cc-week-count">{n ? plural(n, "item") : "—"}</span>
              </button>
            );
          })}
        </div>
      </div>
      <div className="cc-day-lists">
        <section className="cc-card cc-list">
          <div className="cc-list-head"><h3>Scheduled & posted</h3><span>{posts.length}</span></div>
          {posts.map(row)}
          {!posts.length && <p className="cc-empty-line">Nothing going live on this date.</p>}
        </section>
        <section className="cc-card cc-list">
          <div className="cc-list-head"><h3>{isClient ? "Waiting for your review" : "Creatives & tasks"}</h3><span>{work.length}</span></div>
          {work.map(row)}
          {!work.length && <p className="cc-empty-line">{isClient ? "Nothing waiting for you on this date." : "No creatives or tasks for this date."}</p>}
        </section>
      </div>
    </div>
  );
}
