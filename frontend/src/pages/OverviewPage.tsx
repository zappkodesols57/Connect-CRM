import { useState } from "react";
import { Link } from "react-router";
import { Avatar, Bar, ClientDot, Empty, ErrorBox, PlatformBadge, Skeleton, StagePill } from "../components/ui";
import { Header, useShell } from "../layout/AppShell";
import { api } from "../lib/api";
import { MONTHS, STAGE, type Visual } from "../lib/constants";
import { duration, minutesBetween, monthKey, monthLabel, thisMonth } from "../lib/format";
import { useData } from "../lib/useData";

const STAGE_BARS: Visual[] = ["created", "assigned", "working", "changes_requested", "approval_1", "approval_2", "approval_3", "client_approval", "posted"];

/** Admin / Manager home: KPIs, pipeline, daily output, client progress, team workload, waiting approvals. */
export default function OverviewPage() {
  const shell = useShell();
  const [month, setMonth] = useState(thisMonth());
  const { data, error, reload } = useData(() => api.dashboard(month), [month]);
  const [y, m] = month.split("-").map(Number);
  const shift = (n: number) => { const d = new Date(y, m - 1 + n, 1); setMonth(monthKey(d.getFullYear(), d.getMonth())); };

  const byStage = data?.byStage ?? {};
  const posted = byStage.posted ?? 0;
  const inApproval = (byStage.approval_1 ?? 0) + (byStage.approval_2 ?? 0) + (byStage.approval_3 ?? 0);
  const withClient = byStage.client_approval ?? 0;
  const notStarted = (byStage.created ?? 0) + (byStage.changes_requested ?? 0);
  const maxDay = Math.max(1, ...(data?.days.map((d) => d.planned) ?? [1]));

  return (
    <>
      <Header crumb="Workspace" title="Overview" actions={
        <div className="cc-month-switch" role="group" aria-label="Month">
          <button className="cc-btn cc-icon-btn cc-btn-sm" onClick={() => shift(-1)} aria-label="Previous month">‹</button>
          <span>{monthLabel(month)}</span>
          <button className="cc-btn cc-icon-btn cc-btn-sm" onClick={() => shift(1)} aria-label="Next month">›</button>
        </div>
      } />
      <div className="cc-content">
        {error && <ErrorBox message={error} onRetry={reload} />}
        {!data && !error && <Skeleton rows={6} />}
        {data && (
          <>
            <div className="ov-kpis">
              <Kpi n={data.total} label="Planned this month" sub={`${data.clients.length} active clients`} />
              <Kpi n={posted} label="Posted" sub={data.total ? `${Math.round((posted / data.total) * 100)}% of plan` : "—"} tone="ok" />
              <Kpi n={inApproval} label="In internal approval" sub="1st · 2nd · 3rd" tone="warn" />
              <Kpi n={withClient} label="With the client" sub="Waiting or ready to post" />
              <Kpi n={notStarted} label="Needs assignment" sub="New or changes requested" tone={notStarted ? "bad" : undefined} />
            </div>

            <div className="ov-grid">
              <section className="cc-card ov-card ov-span2">
                <div className="ov-head"><h3>Pipeline</h3><span className="cc-muted cc-small">Tasks by stage · {MONTHS[m - 1]}</span></div>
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
                <div className="ov-columns" role="img" aria-label={`Planned and posted items per day in ${monthLabel(month)}`}>
                  {data.days.map((d) => (
                    <div key={d.date} className="ov-col" title={`${Number(d.date.slice(8))} ${MONTHS[m - 1].slice(0, 3)}: ${d.planned} planned, ${d.posted} posted`}>
                      <div className="ov-col-bar" style={{ height: `${(d.planned / maxDay) * 100}%` }}>
                        <span style={{ height: d.planned ? `${(d.posted / d.planned) * 100}%` : 0 }} />
                      </div>
                      <small>{Number(d.date.slice(8)) % 5 === 1 ? Number(d.date.slice(8)) : ""}</small>
                    </div>
                  ))}
                </div>
                <details className="ov-table-toggle"><summary>Show as table</summary>
                  <table className="cc-table cc-table-compact"><thead><tr><th>Date</th><th className="cc-num">Planned</th><th className="cc-num">Posted</th></tr></thead>
                    <tbody>{data.days.filter((d) => d.planned).map((d) => <tr key={d.date}><td>{d.date}</td><td className="cc-num">{d.planned}</td><td className="cc-num">{d.posted}</td></tr>)}</tbody></table>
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
    </>
  );
}

function Kpi({ n, label, sub, tone }: { n: number; label: string; sub: string; tone?: "ok" | "warn" | "bad" }) {
  return <div className={`cc-card ov-kpi${tone ? ` is-${tone}` : ""}`}><span>{label}</span><strong>{n}</strong><small>{sub}</small></div>;
}
