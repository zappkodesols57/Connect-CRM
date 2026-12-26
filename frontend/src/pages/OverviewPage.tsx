import { useState } from "react";
import { useMe } from "../auth/AuthContext";
import { MonthSwitcher } from "../components/MonthSwitcher";
import { Link } from "react-router";
import { Avatar, Bar, ClientDot, Empty, ErrorBox, PlatformBadge, Skeleton, StagePill } from "../components/ui";
import { Header, useShell } from "../layout/AppShell";
import { api } from "../lib/api";
import { MONTHS, STAGE, type Visual } from "../lib/constants";
import { duration, fmtClock, fmtDate, minutesBetween, monthLabel, thisMonth } from "../lib/format";
import { useData } from "../lib/useData";
import { FestiveBanner, useFestive } from "../components/festive/Festive";
import { Snow } from "../components/festive/Snow";
import { CardSnow } from "../components/festive/art";

const STAGE_BARS: Visual[] = ["created", "assigned", "working", "changes_requested", "approval_1", "approval_2", "approval_3", "client_approval", "posted"];

/** "10:00 am" or "10:00 am – 6:30 pm" for a day with several posts */
function postTimes(first: string | null, last: string | null) {
  if (!first || !last) return "—";
  const a = fmtClock(first), b = fmtClock(last);
  return a === b ? a : `${a} – ${b}`;
}

/** Admin / Manager home: KPIs, pipeline, daily output, client progress, team workload, waiting approvals. */
export default function OverviewPage() {
  const me = useMe();
  const shell = useShell();
  const { effectOn } = useFestive();
  const [month, setMonth] = useState(thisMonth());
  const [range, setRange] = useState<"today" | "yesterday" | "weekly" | "monthly" | "yearly">("today");
  const { data, error, reload } = useData(() => api.dashboard(month, range), [month, range]);
  const now = new Date();
  const { data: todayEvents } = useData(() => api.industryEvents(now.getMonth() + 1), []);
  const todayFestivals = (todayEvents ?? []).filter((e) => e.day === now.getDate() && e.kind === "festival");
  const hr = now.getHours();
  const greeting = hr < 12 ? "Good morning" : hr < 17 ? "Good afternoon" : hr < 21 ? "Good evening" : "Good night";
  const [, m] = month.split("-").map(Number);

  const byStage = data?.byStage ?? {};
  const posted = byStage.posted ?? 0;
  const inApproval = (byStage.approval_1 ?? 0) + (byStage.approval_2 ?? 0) + (byStage.approval_3 ?? 0);


  return (
    <>
      <Header crumb="Workspace" title="Overview" actions={
        <MonthSwitcher month={month} onChange={(m) => { setMonth(m); setRange("monthly"); }} />
      } />
      <div className="cc-content">
        {error && <ErrorBox message={error} onRetry={reload} />}
        {!data && !error && <Skeleton rows={6} />}
        {data && (
          <>
            <div className="cc-toolbar" style={{ marginBottom: 14 }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: "var(--zc-navy)" }}>
                  {greeting}, {me.name}
                </h2>
                {todayFestivals.length > 0 && (
                  <span style={{ display: "inline-block", marginTop: 4, fontSize: 13, fontWeight: 600, color: "var(--zc-coral)" }}>
                    🎉 Happy {todayFestivals.map((e) => e.title).join(" & ")}!
                  </span>
                )}
              </div>
              <span className="cc-spacer" />
              <div className="cc-segmented" role="group" aria-label="Date filter">
                {(["today", "yesterday", "weekly", "monthly", "yearly"] as const).map((r) => (
                  <button key={r} type="button" aria-pressed={range === r} onClick={() => setRange(r)}>
                    {r.charAt(0).toUpperCase() + r.slice(1)}
                  </button>
                ))}
              </div>
            </div>

            <div className="ov-kpis" style={{ gridTemplateColumns: "repeat(5, minmax(0, 1fr))" }}>
              <Kpi n={data.clients.length} label="Active clients" sub="Workspace" />
              <Kpi n={data.total} label="Total tasks" sub={`${range} view`} />
              <Kpi n={byStage.created ?? 0} label="Tasks created" sub="Unassigned" />
              <Kpi n={byStage.assigned ?? 0} label="Assigned" sub="In queue" />
              <Kpi n={byStage.working ?? 0} label="Working" sub="In progress" tone="ok" />
              <Kpi n={byStage.changes_requested ?? 0} label="Rejected" sub="Needs changes" tone={(byStage.changes_requested ?? 0) ? "bad" : undefined} />
              <Link to="/rejected" style={{ textDecoration: "none" }}><Kpi n={data.rejectionCount ?? 0} label="Rejection count" sub={`Total times rejected: ${data.totalRejections ?? 0}`} tone={(data.rejectionCount ?? 0) ? "bad" : undefined} /></Link>
              <Kpi n={inApproval} label="Pending approvals" sub="1st · 2nd · 3rd" tone="warn" />
              <Kpi n={posted} label="Posts published" sub={data.total ? `${Math.round((posted / data.total) * 100)}% of plan` : "—"} tone="ok" />
              <FestiveBanner />
            </div>

            <div className="ov-grid">
              <section className="cc-card ov-card ov-span2">
                <div className="ov-head"><h3>Pipeline</h3><span className="cc-muted cc-small">Tasks by stage · {range === "monthly" ? MONTHS[m - 1] : range === "yearly" ? month.slice(0, 4) : { today: "Today", yesterday: "Yesterday", weekly: "This week" }[range]}</span></div>
                <div className="ov-stage-list">
                  {STAGE_BARS.map((s) => {
                    const n = byStage[s] ?? 0;
                    return (
                      <div key={s} className="ov-stage-row">
                        <span className="ov-stage-label">{STAGE[s].label}</span>
                        <div className="ov-stage-track" title={`${STAGE[s].label}: ${n}`}><span style={{ width: `${data.total ? (n / data.total) * 100 : 0}%`, background: STAGE[s].solid }} /></div>
                        <b className="ov-num">{n}</b>
                      </div>
                    );
                  })}
                </div>
              </section>

              <section className="cc-card ov-card ov-span2">
                <div className="ov-head"><h3>Daily output</h3>
                  <span className="ov-legend"><span><i style={{ background: "#C7D2FE" }} />Planned</span><span><i style={{ background: "#4F46E5" }} />Posted</span></span>
                </div>
                {(() => {
                  const cols = data.days.length > 45
                    ? Array.from(
                        data.days.reduce((acc, d) => {
                          const key = d.date.slice(0, 7);
                          const cur = acc.get(key) ?? { date: key, planned: 0, posted: 0, label: MONTHS[Number(d.date.slice(5, 7)) - 1]?.slice(0, 3) ?? key };
                          cur.planned += d.planned;
                          cur.posted += d.posted;
                          acc.set(key, cur);
                          return acc;
                        }, new Map<string, { date: string; planned: number; posted: number; label: string }>()).values()
                      )
                    : data.days.map((d) => ({ ...d, label: data.days.length <= 10 || Number(d.date.slice(8)) % 5 === 1 ? String(Number(d.date.slice(8))) : "" }));
                  const colMax = Math.max(1, ...cols.map((c) => c.planned));
                  return (
                    <div style={{ display: "flex", alignItems: "stretch", gap: 8 }}>
                      <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", paddingBottom: 18, fontSize: 11, color: "#667085", textAlign: "right", minWidth: 20 }} aria-hidden="true">
                        <span>{colMax}</span>
                        <span>{Math.round(colMax / 2)}</span>
                        <span>0</span>
                      </div>
                      <div className="ov-columns" style={{ flex: 1 }} role="img" aria-label={`Planned and posted items per day in ${monthLabel(month)}`}>
                        {cols.map((d) => (
                          <div key={d.date} className="ov-col" title={`${d.date}: ${d.planned} planned, ${d.posted} posted`}>
                            <div className="ov-col-bar" style={{ height: `${(d.planned / colMax) * 100}%` }}>
                              <span style={{ height: d.planned ? `${(d.posted / d.planned) * 100}%` : 0 }} />
                            </div>
                            <small>{d.label}</small>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}
                <details className="ov-table-toggle"><summary>Show as table</summary>
                  <table className="cc-table cc-table-compact"><thead><tr><th>Date</th><th>Post time</th><th className="cc-num">Planned</th><th className="cc-num">Posted</th></tr></thead>
                    <tbody>{data.days.filter((d) => d.planned).map((d) => <tr key={d.date}><td>{fmtDate(d.date)}</td><td>{postTimes(d.firstAt, d.lastAt)}</td><td className="cc-num">{d.planned}</td><td className="cc-num">{d.posted}</td></tr>)}</tbody></table>
                </details>
              </section>

              <section className="cc-card ov-card ov-span2">
                <div className="ov-head"><h3>Clients</h3><Link to="/clients" className="cc-small">All clients →</Link></div>
                {data.clients.length ? (
                  <table className="ov-clients">
                    <thead><tr><th>Client</th><th>Progress</th><th className="cc-num">Done</th><th className="cc-num">In review</th></tr></thead>
                    <tbody>
                      {[...data.clients].sort((a, b) => b.total - a.total).map((c) => (
                        <tr key={c.id}>
                          <td><Link to={`/clients/${c.id}`} className="ov-client"><ClientDot c={c} />{c.name}</Link></td>
                          <td><div className="cc-mini-progress"><Bar pct={c.pct} label={`${c.name} progress`} /><span>{c.pct}%</span></div></td>
                          <td className="cc-num">{c.done}/{c.total}</td>
                          <td className="cc-num">{c.review}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : <Empty title="No clients yet" />}
              </section>

              <section className="cc-card ov-card">
                <div className="ov-head"><h3>Waiting for approval</h3><Link to="/approvals" className="cc-small">Open queues →</Link></div>
                {data.waiting.length ? (
                  <ul className="ov-waiting">
                    {data.waiting.map((t) => {
                      const mins = minutesBetween(t.stageChangedAt);
                      return (
                        <li key={t.id}>
                          <button className="ov-waiting-row" onClick={() => shell.openTask(t.id)}>
                            <PlatformBadge p={t.platform} />
                            <span className="ov-waiting-t"><b>{t.title}</b><small>{t.client.name} · waiting {duration(mins)}</small></span>
                            <StagePill task={t} />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : <Empty title="Nothing waiting 🎉" />}
              </section>

              <section className="cc-card ov-card">
                <div className="ov-head"><h3>Team workload</h3><Link to="/team" className="cc-small">Team →</Link></div>
                <ul className="ov-team">
                  {[...data.team].sort((a, b) => b.open - a.open).map((u) => (
                    <li key={u.id}>
                      <Avatar u={u} size={28} />
                      <span className="ov-team-t"><b>{u.name}</b><small>{u.designation}</small></span>
                      <span className="ov-team-n">{u.open} open{u.overdue ? <em> · {u.overdue} overdue</em> : null}</span>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          </>
        )}
      </div>
      {effectOn && <Snow variant="app" />}
    </>
  );
}

function Kpi({ n, label, sub, tone }: { n: number; label: string; sub: string; tone?: "ok" | "warn" | "bad" }) {
  const { effectOn } = useFestive();
  return (
    <div className={`cc-card ov-kpi${tone ? ` is-${tone}` : ""}`} style={{ position: "relative", overflow: "visible" }}>
      {effectOn && <CardSnow on="kpi" />}
      <span>{label}</span>
      <strong>{n}</strong>
      <small>{sub}</small>
    </div>
  );
}
