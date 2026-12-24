import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Link, NavLink, useNavigate, useParams, useSearchParams } from "react-router";
import { useMe } from "../auth/AuthContext";
import { Icon } from "../components/Icon";
import { Menu, MenuItem } from "../components/Menu";
import { ClientHeaderActions } from "../components/ClientHeaderActions";
import { Modal } from "../components/Modal";
import { toast } from "../components/Toast";
import { Bar, ClientDot, Empty, ErrorBox, Skeleton } from "../components/ui";
import { Header, useShell } from "../layout/AppShell";
import { api } from "../lib/api";
import { MONTHS, PLATFORM, STAGE, typeLabel, type Visual } from "../lib/constants";
import { fmtDate, monthKey, monthLabel, thisMonth } from "../lib/format";
import { refreshAll } from "../lib/http";
import { useData } from "../lib/useData";
import type { CalendarImportRow, ClientFull } from "../lib/types";
import { Calendar } from "./CalendarPage";

const STAGE_ORDER: Visual[] = ["posted", "ready", "client_approval", "approval_3", "approval_2", "approval_1", "changes_requested", "working", "assigned", "created"];

/* ======================================================================= all clients */
export function ClientsListPage() {
  const shell = useShell();
  const me = useMe();
  const [q, setQ] = useState("");
  const [showActive, setShowActive] = useState(true);
  const staff = me.role === "admin" || me.role === "manager";
  const canOnboard = staff || !!me.canOnboardClient;
  const canImportCal = staff || !!me.canAddCalendarHistory;
  const { data, error, reload } = useData(() => api.clients(showActive), [showActive]);
  const list = (data ?? []).filter((c) => (c.name + c.industry).toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <>
      <Header crumb="Workspace" title="Clients" actions={(canOnboard || canImportCal) ? <div className="cc-row cc-gap-sm cc-hide-sm">{canImportCal && <Link className="cc-btn cc-btn-ghost" to="#" onClick={(e) => { e.preventDefault(); shell.openImport("new"); }}><Icon name="upload" size={16} />Import from Excel</Link>}{canOnboard && <Link className="cc-btn cc-btn-primary" to="/clients/new"><Icon name="plus" size={16} />Add client</Link>}</div> : null} />
      <div className="cc-content">
        <div className="cc-toolbar">
          <label className="cc-search-inline"><span className="cc-sr-only">Search clients</span><Icon name="search" size={16} />
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search clients…" /></label>
          {staff && (
            <div className="cc-seg" role="group" aria-label="Client status">
              <button type="button" className={showActive ? "on" : ""} onClick={() => setShowActive(true)}>Active</button>
              <button type="button" className={!showActive ? "on" : ""} onClick={() => setShowActive(false)}>Discontinued</button>
            </div>
          )}
        </div>
        {error && <ErrorBox message={error} onRetry={reload} />}
        {!data && !error && <Skeleton rows={4} />}
        <div className="cc-client-grid">
          {list.map((c) => {
            const last = c.calendars[0];
            return (
              <Link key={c.id} className="cc-card cc-client-card" to={`/clients/${c.id}`}>
                <div className="cc-client-card-head">
                  <ClientDot c={c} size={40} />
                  <div className="cc-client-title"><b>{c.name}</b><span className="cc-muted">{c.industry || "Client"}</span></div>
                </div>
                <div className="cc-client-card-progress">
                  <div className="cc-type-label"><span>{MONTHS[new Date().getMonth()]} progress</span><span>{c.progress.total ? `${c.progress.done}/${c.progress.total} · ${c.progress.pct}%` : "Nothing planned"}</span></div>
                  <Bar pct={c.progress.pct} label={`${c.name} progress`} />
                </div>
                <div className="cc-client-card-foot cc-muted">
                  <span>{c.calendars.length} {c.calendars.length === 1 ? "calendar" : "calendars"}</span>
                  <span>{last ? `Latest: ${monthLabel(last.month)}` : "No imports yet"}</span>
                </div>
              </Link>
            );
          })}
        </div>
        {data && !list.length && <Empty title={q ? `No clients match “${q}”` : "No clients yet"}>{staff && !q ? "Import a client’s Excel calendar to add them." : null}</Empty>}
      </div>
    </>
  );
}

/* ======================================================================= client details */
function useClient(id: number) {
  return useData(() => api.client(id), [id]);
}

function ClientHeaderCard({ c }: { c: ClientFull }) {
  const shell = useShell();
  const nav = useNavigate();
  const [confirmStatus, setConfirmStatus] = useState(false);
  return (
    <div className="cc-card cc-client-head">
      <ClientDot c={c} size={48} />
      <div className="cc-client-title">
        <h2>{c.name}</h2>
        <span className="cc-muted">{[c.industry, c.teamLead && `Team lead: ${c.teamLead.name}`].filter(Boolean).join(" · ") || "Client"}</span>
      </div>
      <div className="cc-head-actions">
        <ClientHeaderActions
          calendarLabel={`Open ${MONTHS[new Date().getMonth()]} calendar`}
          onOpenCalendar={() => nav(`/clients/${c.id}/calendar/${thisMonth()}`)}
          onAddTask={() => shell.newTask({ clientId: c.id })}
          onEditDetails={() => nav(`/clients/${c.id}/edit`)}
          onImportCalendar={() => shell.openImport(c.id)}
          onTeamChat={c.isActive ? () => nav(`/chat?client=${c.id}`) : undefined}
          onDiscontinue={c.canEdit ? () => setConfirmStatus(true) : undefined}
        />
      </div>
      {confirmStatus && (
        <Modal title={c.isActive ? `Discontinue ${c.name}?` : `Reactivate ${c.name}?`} onClose={() => setConfirmStatus(false)} footer={
          <>
            <button type="button" className="cc-btn cc-btn-ghost" onClick={() => setConfirmStatus(false)}>Cancel</button>
            <button type="button" className="cc-btn" style={c.isActive ? { background: "#FEF2F2", color: "#B91C1C", borderColor: "#FECACA" } : undefined}
              onClick={async () => {
                await api.saveClient(c.id, { isActive: !c.isActive });
                toast(c.isActive ? `${c.name} discontinued` : `${c.name} reactivated`);
                setConfirmStatus(false);
                refreshAll();
              }}>
              {c.isActive ? "Confirm discontinue" : "Confirm reactivate"}
            </button>
          </>
        }>
          <p style={{ margin: 0, padding: "16px 22px", color: "var(--cc-text-2)", fontSize: 14, lineHeight: 1.5 }}>
            {c.isActive
              ? "Discontinuing this client hides them from the active sidebar and pauses new calendars and portal logins. All existing data is preserved."
              : "Reactivating this client restores them to the active sidebar, calendars, and portal."}
          </p>
        </Modal>
      )}
    </div>
  );
}

function Tabs({ c }: { c: ClientFull }) {
  return (
    <nav className="cc-page-tabs" aria-label="Client sections">
      <NavLink end to={`/clients/${c.id}`}>Overview</NavLink>
      <NavLink to={`/clients/${c.id}/calendars`}>Calendars <span className="cc-nav-count">{c.calendars.length}</span></NavLink>
    </nav>
  );
}

export function ClientPage({ tab }: { tab: "overview" | "calendars" }) {
  const id = Number(useParams().id);
  const { data: c, error, reload } = useClient(id);
  const crumb = <><Link to="/clients">Clients</Link> / {c?.name ?? "…"}</>;
  return (
    <>
      <Header crumb={crumb} title={tab === "overview" ? "Overview" : "Calendars"} />
      <div className="cc-content">
        {error && <ErrorBox message={error} onRetry={reload} />}
        {!c && !error && <Skeleton rows={5} />}
        {c && (
          <>
            <ClientHeaderCard c={c} />
            <Tabs c={c} />
            {tab === "overview" ? <Overview c={c} /> : <CalendarsTab c={c} />}
          </>
        )}
      </div>
    </>
  );
}

function Overview({ c }: { c: ClientFull }) {
  const nav = useNavigate();
  const month = thisMonth();
  const { data } = useData(() => api.clientOverview(c.id, month), [c.id, month]);
  const rows: [string, ReactNode][] = [
    ["Industry", c.industry],
    ["Contact person", c.contactName],
    ["Contact number", c.contactNumber && <a href={`tel:${c.contactNumber.replace(/\s/g, "")}`}>{c.contactNumber}</a>],
    ["Email", c.contactEmail && <a href={`mailto:${c.contactEmail}`}>{c.contactEmail}</a>],
    ["WhatsApp", c.contactPhone && <a href={`tel:${c.contactPhone.replace(/\s/g, "")}`}>{c.contactPhone}</a>],
    ["Website", /^https?:\/\//.test(c.website) && <a href={c.website} target="_blank" rel="noopener noreferrer">{c.website.replace(/^https?:\/\//, "")}</a>],
    ["Team lead", c.teamLead?.name],
    ["Team", c.members.length ? c.members.map((m) => m.name).join(", ") : null],
    ["Client approval", { all: "Every creative", video: "Reels & videos only", none: "Not needed" }[c.approvalRule]],
    ["Client since", fmtDate(c.createdAt)]
  ];
  const p = data?.progress;
  const listUrl = (q: string) => `/tasks?client=${c.id}&month=${month}&${q}`;
  const stages = data ? STAGE_ORDER.map((s) => [s, data.byStage[s] ?? 0] as const).filter(([, n]) => n > 0) : [];
  return (
    <div className="cc-progress-grid">
      <div className="cc-card cc-progress-main">
        <div className="cc-progress-head"><h3>{monthLabel(month)} progress</h3><strong>{p ? `${p.pct}%` : "…"}</strong></div>
        {!data ? <Skeleton rows={4} /> : !p?.total ? <Empty title="Nothing planned this month">Import this month’s calendar or add tasks.</Empty> : (
          <>
            <div className="cc-stackbar" role="img" aria-label={stages.map(([s, n]) => `${STAGE[s].label} ${n}`).join(", ")}>
              {stages.map(([s, n]) => <span key={s} style={{ flex: n, background: STAGE[s].solid }} title={`${STAGE[s].label}: ${n}`} />)}
            </div>
            <div className="cc-bar-legend">{stages.map(([s, n]) => <Link key={s} to={listUrl(`show=${s}`)}><i style={{ background: STAGE[s].solid }} />{STAGE[s].label} {n}</Link>)}</div>
            <div className="cc-kpis">
              <Link to={listUrl("show=planned")}><strong>{p.total}</strong><span>planned</span></Link>
              <Link to={listUrl("show=finished")}><strong>{p.done}</strong><span>scheduled / posted</span></Link>
              <Link to={listUrl("show=review")}><strong>{p.review}</strong><span>in approval</span></Link>
              <Link to={listUrl("show=production")}><strong>{p.production}</strong><span>in production</span></Link>
            </div>
            <div className="cc-type-list">
              {data.byType.map((t) => (
                <div key={t.type} className="cc-type-row">
                  <Link className="cc-type-label" to={listUrl(`type=${t.type}`)}><span>{typeLabel(t.type)}</span><span className="cc-muted">{t.done}/{t.total}</span></Link>
                  <Bar pct={(t.done / t.total) * 100} label={`${typeLabel(t.type)} done`} />
                </div>
              ))}
            </div>
          </>
        )}
        {(() => {
          const quotas = data?.quotas ?? [];
          if (!quotas.length) return null;
          const totalTarget = quotas.reduce((s, q) => s + q.perMonth, 0);
          const totalPlanned = quotas.reduce((s, q) => s + q.planned, 0);
          const remaining = Math.max(0, totalTarget - totalPlanned);
          return (
            <>
              <div className="cc-row cc-between" style={{ marginTop: 18, marginBottom: 8 }}>
                <h4 style={{ margin: 0 }}>Monthly deliverables (Target vs Added)</h4>
                <span className="cc-small cc-muted">
                  <b>{totalPlanned}</b> / {totalTarget} added · <b>{remaining}</b> remaining
                </span>
              </div>
              <div className="cc-type-list">
                {quotas.map((q) => {
                  const left = Math.max(0, q.perMonth - q.planned);
                  return (
                    <div key={`${q.platform}-${q.contentType}`} className="cc-type-row">
                      <div className="cc-type-label">
                        <span>{PLATFORM[q.platform]?.name ?? q.platform} · {typeLabel(q.contentType)}</span>
                        <span className="cc-muted">{q.planned} / {q.perMonth} ({left === 0 ? "✓ Done" : `${left} left`})</span>
                      </div>
                      <Bar pct={q.perMonth ? Math.min(100, (q.planned / q.perMonth) * 100) : 0} label={`${q.platform} ${q.contentType} planned`} />
                    </div>
                  );
                })}
              </div>
            </>
          );
        })()}
      </div>
      <div className="cc-side-col">
        <div className="cc-card cc-details">
          <h3>Client details</h3>
          <dl>{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v || <span className="cc-muted">Not added</span>}</dd></div>)}</dl>
          {c.platforms.length > 0 && <div className="cc-platform-chips">{c.platforms.map((pl) => <span key={pl} className="cc-tag">{PLATFORM[pl].name}</span>)}</div>}
        </div>
        <div className="cc-card cc-details">
          <div className="cc-section-head"><h3>Latest calendar</h3><Link to={`/clients/${c.id}/calendars`} className="cc-small">All calendars →</Link></div>
          {data?.latest ? (
            <div className="cc-latest">
              <span className="cc-file-ico">XLSX</span>
              <div className="cc-cal-text"><b>{monthLabel(data.latest.month)}</b><span className="cc-muted">{data.latest.fileName} · {data.latest.itemCount} items</span></div>
              <button className="cc-btn cc-btn-sm" onClick={() => nav(`/clients/${c.id}/calendar/${data.latest!.month}`)}>Open</button>
            </div>
          ) : <p className="cc-muted">No calendar imported yet.</p>}
        </div>
      </div>
    </div>
  );
}

function CalendarsTab({ c }: { c: ClientFull }) {
  const shell = useShell();
  const nav = useNavigate();
  const today = new Date();
  const [pickY, setPickY] = useState(today.getFullYear());
  const [pickM, setPickM] = useState(today.getMonth());
  const [confirm, setConfirm] = useState<number | null>(null);
  const { data, error, reload } = useData(() => api.clientCalendars(c.id), [c.id]);
  const years = [today.getFullYear() - 1, today.getFullYear(), today.getFullYear() + 1];

  async function remove(row: CalendarImportRow) {
    try {
      await api.removeImport(row.id);
      toast(`${monthLabel(row.month)} calendar removed`);
      setConfirm(null);
      refreshAll();
    } catch (e) { toast((e as Error).message, "error"); }
  }

  return (
    <div className="cc-card cc-cal-history">
      <div className="cc-cal-history-head">
        <div><h3>Calendar history</h3><p className="cc-muted">Every month imported for {c.name}. Open one to see it in month and day view.</p></div>
        <div className="cc-open-month">
          <label><span className="cc-sr-only">Month</span><select className="cc-select cc-select-sm" value={pickM} onChange={(e) => setPickM(Number(e.target.value))}>{MONTHS.map((n, i) => <option key={n} value={i}>{n}</option>)}</select></label>
          <label><span className="cc-sr-only">Year</span><select className="cc-select cc-select-sm" value={pickY} onChange={(e) => setPickY(Number(e.target.value))}>{years.map((y) => <option key={y}>{y}</option>)}</select></label>
          <button className="cc-btn cc-btn-sm" onClick={() => nav(`/clients/${c.id}/calendar/${monthKey(pickY, pickM)}`)}>Open month</button>
          {c.canImport && <button className="cc-btn cc-btn-sm cc-btn-primary" onClick={() => shell.openImport(c.id, monthKey(pickY, pickM))}>+ Import</button>}
        </div>
      </div>
      {error && <ErrorBox message={error} onRetry={reload} />}
      {!data && !error && <Skeleton rows={3} />}
      {data && (data.length ? (
        <div className="cc-table-wrap" role="region" aria-label="Imported calendars" tabIndex={0}>
          <table className="cc-table">
            <thead><tr>
              <th scope="col" style={{ width: "16%" }}>Month</th><th scope="col" style={{ width: "22%" }}>Source file</th>
              <th scope="col" className="cc-num" style={{ width: "7%" }}>Items</th><th scope="col" style={{ width: "15%" }}>Progress</th>
              <th scope="col" style={{ width: "15%" }}>Imported</th><th scope="col" style={{ width: "25%" }}><span className="cc-sr-only">Actions</span></th>
            </tr></thead>
            <tbody>
              {data.map((r) => (
                <tr key={r.id}>
                  <th scope="row"><Link className="cc-month-link" to={`/clients/${c.id}/calendar/${r.month}`}>{monthLabel(r.month)}</Link>{r.month === thisMonth() && <span className="cc-tag cc-tag-now">This month</span>}</th>
                  <td><div className="cc-file-cell"><span className="cc-file-ico">XLSX</span><a className="cc-file-name" href={`/api/calendar-imports/${r.id}/`}>{r.fileName}</a></div></td>
                  <td className="cc-num">{r.itemCount}</td>
                  <td><div className="cc-mini-progress"><Bar pct={r.progress?.pct ?? 0} label={`${monthLabel(r.month)} progress`} /><span>{r.progress?.pct ?? 0}%</span></div></td>
                  <td><div className="cc-small">{fmtDate(r.importedAt)}</div><div className="cc-small cc-muted">{r.importedBy ? `by ${r.importedBy.name}` : ""}</div></td>
                  <td>
                    <div className="cc-row-actions">
                      {confirm === r.id ? (
                        <span className="cc-confirm" role="alert">Remove {monthLabel(r.month)} and its {r.itemCount} tasks?
                          <button className="cc-btn cc-btn-sm cc-btn-danger" onClick={() => remove(r)}>Remove</button>
                          <button className="cc-btn cc-btn-sm" onClick={() => setConfirm(null)}>Cancel</button>
                        </span>
                      ) : (
                        <>
                          <button className="cc-btn cc-btn-sm cc-btn-primary" onClick={() => nav(`/clients/${c.id}/calendar/${r.month}`)}>Open</button>
                          {c.canImport && <button className="cc-btn cc-btn-sm" onClick={() => shell.openImport(c.id, r.month)}>Re-import</button>}
                          <Menu label="Export" icon="download" text="Export" className="cc-btn cc-btn-sm">
                            {(close) => (
                              <>
                                <MenuItem icon="file" onClick={() => { close(); window.open(`/api/clients/${c.id}/export-calendar/?month=${r.month}&fmt=xlsx`, "_blank"); }}>Excel (.xlsx)</MenuItem>
                                <MenuItem icon="file" onClick={() => { close(); window.open(`/api/clients/${c.id}/export-calendar/?month=${r.month}&fmt=docx`, "_blank"); }}>Word (.doc)</MenuItem>
                                <MenuItem icon="external" onClick={() => { close(); window.open(`/api/clients/${c.id}/export-calendar/?month=${r.month}&fmt=pdf`, "_blank"); }}>PDF</MenuItem>
                              </>
                            )}
                          </Menu>
                          {c.canImport && <button className="cc-btn cc-btn-sm cc-btn-danger" onClick={() => setConfirm(r.id)} aria-label={`Remove ${monthLabel(r.month)} calendar`}>Remove</button>}
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty title="No calendars imported yet">
          {c.canImport ? <button className="cc-btn cc-btn-primary" onClick={() => shell.openImport(c.id)}>Import calendar</button> : "Ask your manager to import this client’s calendar."}
        </Empty>
      ))}
    </div>
  );
}

/* ======================================================================= one client's month */
export function ClientCalendarPage() {
  const { id: idParam, month = thisMonth() } = useParams();
  const id = Number(idParam);
  const nav = useNavigate();
  const shell = useShell();
  const [params, setParams] = useSearchParams();
  const { data: c } = useClient(id);
  const { data: cals } = useData(() => api.clientCalendars(id), [id]);
  const [shown, setShown] = useState(month);
  const cal = cals?.find((x) => x.month === shown);

  // Arriving from a link: show the 1st of that month (unless the URL already has a date in it).
  // Also runs when a link to the month already on screen drops the date, otherwise the page stays blank.
  const ready = Boolean(params.get("date"));
  useEffect(() => {
    if (!/^\d{4}-\d{2}$/.test(month)) return;
    if (!params.get("date")) setParams((p) => { p.set("date", `${month}-01`); if (!p.get("view")) p.set("view", "month"); return p; }, { replace: true });
  }, [month, ready]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep the path in step with the month being viewed (no extra history entries)
  const onMonthChange = useCallback((key: string) => {
    setShown(key);
    if (key !== month) nav({ pathname: `/clients/${id}/calendar/${key}`, search: location.search }, { replace: true });
  }, [id, month, nav]);

  const crumb = <><Link to="/clients">Clients</Link> / <Link to={`/clients/${id}`}>{c?.name ?? "…"}</Link> / <Link to={`/clients/${id}/calendars`}>Calendars</Link></>;
  return (
    <>
      <Header crumb={crumb} title={`${monthLabel(shown)} calendar`} />
      <div className="cc-content cc-content-tight">
        <div className="cc-card cc-cal-bar">
          <Link className="cc-btn" to={`/clients/${id}/calendars`}><Icon name="left" size={16} />Calendars</Link>
          {c && <ClientDot c={c} size={36} />}
          <div className="cc-cal-bar-text">
            <b>{c?.name ?? "…"} · {monthLabel(shown)}</b>
            <span className="cc-muted">{cal ? `Imported from ${cal.fileName} on ${fmtDate(cal.importedAt)} · ${cal.itemCount} items` : "No calendar imported for this month"}</span>
          </div>
          <Menu label="Export calendar" icon="download" text="Export" className="cc-btn">
            {(close) => (
              <>
                <MenuItem icon="file" onClick={() => { close(); window.open(`/api/clients/${id}/export-calendar/?month=${shown}&fmt=xlsx`, "_blank"); }}>Export Excel (.xlsx)</MenuItem>
                <MenuItem icon="file" onClick={() => { close(); window.open(`/api/clients/${id}/export-calendar/?month=${shown}&fmt=docx`, "_blank"); }}>Export Word (.doc)</MenuItem>
                <MenuItem icon="external" onClick={() => { close(); window.open(`/api/clients/${id}/export-calendar/?month=${shown}&fmt=pdf`, "_blank"); }}>Export PDF</MenuItem>
              </>
            )}
          </Menu>
          {c?.canImport && <button className="cc-btn" onClick={() => shell.openImport(id, shown)}>{cal ? "Re-import" : "+ Import this month"}</button>}
        </div>
      </div>
      {ready && <Calendar key={id} lockedClientId={id} onMonthChange={onMonthChange} />}
    </>
  );
}
