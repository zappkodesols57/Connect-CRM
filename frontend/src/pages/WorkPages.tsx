import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { useMe } from "../auth/AuthContext";
import { Icon } from "../components/Icon";
import { toast } from "../components/Toast";
import { Avatar, Avatars, ClientDot, Empty, ErrorBox, PlatformBadge, Skeleton, StagePill } from "../components/ui";
import { VideoPlayer } from "../components/VideoPlayer";
import { Header, useShell } from "../layout/AppShell";
import { api } from "../lib/api";
import { STAGE, typeLabel, visual, type Visual } from "../lib/constants";
import { duration, fmtDateTime, minutesBetween, monthLabel, plural } from "../lib/format";
import { refreshAll } from "../lib/http";
import { useData } from "../lib/useData";
import type { SearchResults, TaskSummary } from "../lib/types";
import { WorkflowHistory } from "../tasks/WorkflowHistory";

/* ======================================================================= My tasks (by due date) */
const GROUPS = ["Overdue", "Today", "Tomorrow", "This week", "Later", "No due date"] as const;
function groupOf(t: TaskSummary): (typeof GROUPS)[number] {
  if (!t.dueAt) return "No due date";
  const due = new Date(t.dueAt), now = new Date();
  if (due < now) return "Overdue";
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diff = Math.round((day(due) - day(now)) / 86400000);
  return diff === 0 ? "Today" : diff === 1 ? "Tomorrow" : diff <= 7 ? "This week" : "Later";
}

export function MyTasksPage() {
  const shell = useShell();
  const [client, setClient] = useState<number | null>(null);
  const { data, error, reload } = useData(() => api.queue("my-tasks"), []);
  const list = (data ?? []).filter((t) => !client || t.client.id === client);
  const clients = [...new Map((data ?? []).map((t) => [t.client.id, t.client])).values()];
  return (
    <>
      <Header crumb="My work" title="My tasks" />
      <div className="cc-content">
        <div className="cc-filters">
          <button className="cc-filter-chip" aria-pressed={!client} onClick={() => setClient(null)}>All clients <b>{data?.length ?? 0}</b></button>
          {clients.map((c) => (
            <button key={c.id} className="cc-filter-chip" aria-pressed={client === c.id} onClick={() => setClient(client === c.id ? null : c.id)}>
              <ClientDot c={c} size={18} />{c.name} <b>{data!.filter((t) => t.client.id === c.id).length}</b>
            </button>
          ))}
        </div>
        {error && <ErrorBox message={error} onRetry={reload} />}
        {!data && !error && <Skeleton rows={6} />}
        {data && !list.length && <Empty title="You’re all caught up">No tasks assigned to you right now.</Empty>}
        {GROUPS.map((g) => {
          const rows = list.filter((t) => groupOf(t) === g);
          if (!rows.length) return null;
          return (
            <section key={g} className="cc-card wk-group">
              <h2 className={g === "Overdue" ? "cc-err" : ""}>{g} <span className="cc-nav-count">{rows.length}</span></h2>
              {rows.map((t) => <TaskRow key={t.id} t={t} onOpen={() => shell.openTask(t.id)} due />)}
            </section>
          );
        })}
      </div>
    </>
  );
}

function TaskRow({ t, onOpen, due, waiting, actions }: { t: TaskSummary; onOpen: () => void; due?: boolean; waiting?: boolean; actions?: React.ReactNode }) {
  const overdue = t.dueAt && new Date(t.dueAt) < new Date();
  const mins = minutesBetween(t.stageChangedAt);
  return (
    <div className="wk-row">
      <ClientDot c={t.client} />
      <button className="wk-main" onClick={onOpen}>
        <span className="wk-title">{t.title}</span>
        <span className="wk-sub"><PlatformBadge p={t.platform} />{t.client.name} · {typeLabel(t.contentType)} · Post {fmtDateTime(t.postAt)}</span>
      </button>
      <div className="wk-meta">
        <StagePill task={t} />
        {t.round > 1 && <span className="tm-round">Round {t.round}</span>}
        {due && t.dueAt && <span className={overdue ? "cc-err" : "cc-muted"}>Due {fmtDateTime(t.dueAt)}</span>}
        {waiting && <span className={mins > 1440 ? "cc-err" : "cc-muted"}>Waiting {duration(mins)}</span>}
        <Avatars users={t.assignees} />
      </div>
      {actions}
    </div>
  );
}

/* ======================================================================= Approval queues */
const TABS = [
  { key: "approval-1", label: "First approval", who: "First approver (or Manager)" },
  { key: "approval-2", label: "Second approval", who: "Manager" },
  { key: "approval-3", label: "Third approval", who: "Admin" },
  { key: "needs-assignment", label: "Needs assignment", who: "" },
  { key: "with-client", label: "With client", who: "" },
  { key: "ready-to-post", label: "Ready to post", who: "" }
];

export function ApprovalsPage() {
  const me = useMe();
  const shell = useShell();
  const [params, setParams] = useSearchParams();
  // Same tabs and lists for everyone; the Approve / Reject buttons appear only where the user has permission.
  const visibleTabs = TABS;
  const fallback = me.role === "admin" ? "approval-3" : me.role === "manager" ? "approval-2" : "approval-1";
  const tab = visibleTabs.some((t) => t.key === params.get("tab")) ? params.get("tab")! : fallback;
  const { data, error, reload } = useData(() => api.queue(tab), [tab]);
  const [rejecting, setRejecting] = useState<number | null>(null);
  const [reason, setReason] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const activeId = selectedId && data?.some((t) => t.id === selectedId) ? selectedId : data?.[0]?.id ?? null;
  const { data: detail } = useData(() => (activeId ? api.task(activeId) : Promise.resolve(null)), [activeId]);

  async function act(t: TaskSummary, action: "approve" | "send_to_client" | "reject") {
    try {
      await api.transition(t.id, action, { expectedStage: t.stage, note: action === "reject" ? reason : "" });
      toast(action === "reject" ? "Sent back for changes" : action === "send_to_client" ? "Sent to the client" : "Approved");
      setRejecting(null); setReason("");
      refreshAll();
    } catch (e) { toast((e as Error).message, "error"); reload(); }
  }

  const info = TABS.find((x) => x.key === tab)!;
  return (
    <>
      <Header crumb="Workflow" title="Approvals" actions={
        data ? <span className="cc-tag" style={{ background: "#EEF2FF", color: "#5B47D6", fontWeight: 600, padding: "6px 12px" }}>Total approvals: {data.length}</span> : null
      } />
      <div className="cc-content">
        <nav className="cc-page-tabs" aria-label="Queues">
          {visibleTabs.map((t) => <button key={t.key} aria-current={tab === t.key ? "page" : undefined} onClick={() => setParams({ tab: t.key })}>{t.label}</button>)}
        </nav>
        <p className="cc-muted cc-small">{info.who ? `Waiting on: ${info.who}. Oldest first.` : tab === "needs-assignment" ? "New tasks and tasks sent back for changes — assign or re-assign them." : tab === "with-client" ? "Sent to the client, waiting for their review." : "Approved by the client — mark as posted with the live link."}</p>
        {error && <ErrorBox message={error} onRetry={reload} />}
        {!data && !error && <Skeleton rows={5} />}
        {data && !data.length && <Empty title="Nothing here right now 🎉" />}
        {data && data.length > 0 && (
          <div style={{ display: "grid", gridTemplateColumns: "minmax(280px, 360px) minmax(0, 1fr)", gap: 16, alignItems: "start" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {data.map((t) => {
                const isSel = t.id === activeId;
                return (
                  <button key={t.id} type="button" onClick={() => setSelectedId(t.id)} className="cc-card" style={{ textAlign: "left", padding: "12px 14px", cursor: "pointer", borderColor: isSel ? "#5B47D6" : "#EAECF0", background: isSel ? "#F5F3FF" : "#fff" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 4 }}>
                      <b style={{ fontSize: 13.5, color: "#11103A" }}>{t.title}</b>
                      <StagePill task={t} />
                    </div>
                    <div className="cc-muted cc-small">{t.client.name} · {t.platform.toUpperCase()} · {t.contentType}</div>
                    <div className="cc-muted cc-small" style={{ marginTop: 4 }}>Goes live {fmtDateTime(t.postAt)}</div>
                  </button>
                );
              })}
            </div>

            {detail && (
              <div className="cc-card" style={{ padding: 24, borderRadius: 16, boxShadow: "0 4px 16px -6px rgba(17,16,58,.08)", display: "flex", flexDirection: "column", gap: 18 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, paddingBottom: 14, borderBottom: "1px solid #EAECF0" }}>
                  <div>
                    <h3 style={{ margin: "0 0 6px", fontSize: 20, fontWeight: 700, color: "#11103A", letterSpacing: "-0.01em" }}>{detail.title}</h3>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <span className="cc-muted cc-small" style={{ fontWeight: 600, color: "#344054" }}>{detail.client.name}</span>
                      <span style={{ fontFamily: "ui-monospace, monospace", fontSize: 11.5, fontWeight: 600, color: "#667085", background: "#F2F4F7", padding: "2px 7px", borderRadius: 6 }}>{detail.code}</span>
                    </div>
                  </div>
                  <StagePill task={detail} />
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 12, background: "#F9FAFB", border: "1px solid #EAECF0", borderRadius: 12, padding: "12px 14px" }}>
                  <div><div style={{ fontSize: 11, fontWeight: 600, color: "#667085", textTransform: "uppercase" }}>Platform</div><div style={{ fontSize: 13.5, fontWeight: 600, color: "#11103A", marginTop: 2 }}>{detail.platform.toUpperCase()}</div></div>
                  <div><div style={{ fontSize: 11, fontWeight: 600, color: "#667085", textTransform: "uppercase" }}>Type</div><div style={{ fontSize: 13.5, fontWeight: 600, color: "#11103A", marginTop: 2, textTransform: "capitalize" }}>{detail.contentType}</div></div>
                  <div><div style={{ fontSize: 11, fontWeight: 600, color: "#667085", textTransform: "uppercase" }}>Scheduled</div><div style={{ fontSize: 13.5, fontWeight: 600, color: "#11103A", marginTop: 2 }}>{fmtDateTime(detail.postAt)}</div></div>
                </div>

                {detail.description && (
                  <div>
                    <div style={{ fontSize: 11.5, fontWeight: 600, color: "#667085", textTransform: "uppercase", marginBottom: 4 }}>Brief</div>
                    <div style={{ fontSize: 14, lineHeight: 1.55, color: "#344054", whiteSpace: "pre-wrap" }}>{detail.description}</div>
                  </div>
                )}

                {detail.deliverables?.length > 0 && (
                  <div>
                    <div style={{ fontSize: 11.5, fontWeight: 600, color: "#667085", textTransform: "uppercase", marginBottom: 8 }}>Submitted Creative</div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                      {detail.deliverables.flatMap((d) => d.files).map((f) => (
                        f.kind === "video" || /\.(mp4|webm|mov|m4v)$/i.test(f.name) ? (
                          <VideoPlayer key={f.id} src={f.url} name={f.name} />
                        ) : (
                          <a key={f.id} href={f.url} target="_blank" rel="noopener noreferrer" style={{ display: "block", border: "1px solid #EAECF0", borderRadius: 12, overflow: "hidden", maxWidth: 200 }}>
                            {f.kind === "image" ? <img src={f.url} alt={f.name} style={{ width: 200, height: 130, objectFit: "cover", display: "block" }} /> : <span style={{ display: "block", padding: "10px 12px", fontSize: 12.5 }}>{f.name}</span>}
                          </a>
                        )
                      ))}
                      {detail.deliverables.flatMap((d) => d.links ?? []).map((lnk, idx) => {
                        const href = lnk.startsWith("http") ? lnk : `https://${lnk}`;
                        return (
                          <a key={`lnk-${idx}`} href={href} target="_blank" rel="noopener noreferrer" className="cc-btn cc-btn-sm" style={{ textDecoration: "none", background: "#F4F1FB", borderColor: "#D5DCFB", color: "#5B47D6" }}>
                            🔗 {lnk}
                          </a>
                        );
                      })}
                    </div>
                  </div>
                )}

                {detail.media && detail.media.length > 0 && (
                  <div>
                    <div style={{ fontSize: 11.5, fontWeight: 600, color: "#667085", textTransform: "uppercase", marginBottom: 8 }}>Submitted Links &amp; Media</div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                      {detail.media.map((m) => (
                        <a key={m.id} href={m.url} target="_blank" rel="noopener noreferrer" className="cc-btn cc-btn-sm" style={{ textDecoration: "none" }}>
                          {m.name || m.url}
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {detail.caption && (
                  <div style={{ background: "#F8FAFC", border: "1px solid #EAECF0", borderRadius: 12, padding: 14 }}>
                    <div style={{ fontSize: 11.5, fontWeight: 600, color: "#667085", textTransform: "uppercase", marginBottom: 6 }}>Caption</div>
                    <p style={{ margin: 0, fontSize: 14, lineHeight: 1.55, color: "#11103A", whiteSpace: "pre-wrap" }}>{detail.caption}</p>
                  </div>
                )}

                <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", borderTop: "1px solid #EAECF0", paddingTop: 14 }}>
                  <button className="cc-btn" onClick={() => shell.openTask(detail.id)}>Open full task</button>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                    {detail.allowedActions?.includes("reject") && (
                      rejecting === detail.id ? (
                        <div style={{ display: "flex", gap: 8 }}>
                          <input className="cc-input" placeholder="Reason for changes…" value={reason} onChange={(e) => setReason(e.target.value)} />
                          <button className="cc-btn cc-btn-danger" disabled={!reason.trim()} onClick={() => act(detail, "reject")}>Send back</button>
                          <button className="cc-btn" onClick={() => setRejecting(null)}>Cancel</button>
                        </div>
                      ) : (
                        <button className="cc-btn cc-btn-danger" onClick={() => { setRejecting(detail.id); setReason(""); }}>Request changes</button>
                      )
                    )}
                    {detail.allowedActions?.includes("approve") && <button className="cc-btn cc-btn-primary" onClick={() => act(detail, "approve")}>Approve</button>}
                    {detail.allowedActions?.includes("send_to_client") && <button className="cc-btn cc-btn-primary" onClick={() => act(detail, "send_to_client")}>Approve & send to client</button>}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: 11.5, fontWeight: 600, color: "#667085", textTransform: "uppercase", marginBottom: 8 }}>Workflow history</div>
                  <WorkflowHistory key={detail.id} task={detail} />
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </>
  );
}

/* ======================================================================= Search */
export function SearchPage() {
  const shell = useShell();
  const [params] = useSearchParams();
  const q = (params.get("q") ?? "").trim();
  const { data, error, reload } = useData(() => (q ? api.search(q) : Promise.resolve({} as Partial<SearchResults>)), [q]);
  const total = Object.values(data ?? {}).reduce((n, s) => n + s.total, 0);
  return (
    <>
      <Header crumb="Search" title={q ? `Results for “${q}”` : "Search"} />
      <div className="cc-content" key={q}>
        {error && <ErrorBox message={error} onRetry={reload} />}
        {!data && !error && <Skeleton rows={4} />}
        {data && q && <p className="cc-muted">{plural(total, "result")} found</p>}
        <Found q={q} kind="clients" title="Clients" first={data?.clients} row={(c) => (
          <Link className="wk-row wk-found" key={c.id} to={`/clients/${c.id}`}><ClientDot c={c} /><span className="wk-main"><span className="wk-title">{c.name}</span><span className="wk-sub">{c.industry || "Client"}</span></span></Link>
        )} />
        <Found q={q} kind="tasks" title="Tasks and posts" first={data?.tasks} row={(t) => <TaskRow key={t.id} t={t} due onOpen={() => shell.openTask(t.id)} />} />
        <Found q={q} kind="calendars" title="Calendars" first={data?.calendars} row={(c) => (
          <Link className="wk-row wk-found" key={c.id} to={`/clients/${c.client.id}/calendar/${c.month}`}><ClientDot c={c.client} /><span className="wk-main"><span className="wk-title">{monthLabel(c.month)}</span><span className="wk-sub">{c.client.name} · {plural(c.itemCount, "item")}</span></span></Link>
        )} />
        <Found q={q} kind="people" title="Team" first={data?.people} row={(u) => <PersonSearchRow key={u.id} u={u as SearchPerson} onOpenTask={shell.openTask} />} />
        <Found q={q} kind="chat" title="Chat messages" first={data?.chat} row={(m) => (
          <Link className="wk-row wk-found" key={m.id} to={`/chat?channel=${m.channelId}`}>{m.author ? <Avatar u={m.author} /> : <Icon name="message" />}<span className="wk-main"><span className="wk-title">{m.text}</span><span className="wk-sub">{m.author?.name ?? "Former user"} · {m.isDirect ? "Direct message with " : "#"}{m.channel} · {fmtDateTime(m.createdAt)}</span></span></Link>
        )} />
        {data && !total && <Empty title={q ? "No matches" : "Type something to search"}>Search looks in clients, tasks, calendars, team and chat.</Empty>}
      </div>
    </>
  );
}

type SearchPerson = SearchResults["people"]["items"][number] & {
  taskGroups?: { pending: TaskSummary[]; working: TaskSummary[]; upcoming: TaskSummary[] };
};

function PersonSearchRow({ u, onOpenTask }: { u: SearchPerson; onOpenTask: (id: number) => void }) {
  const [tab, setTab] = useState<"pending" | "working" | "upcoming" | null>(null);
  const groups = u.taskGroups ?? { pending: [], working: [], upcoming: [] };
  const list = tab ? groups[tab] : [];
  const byClient = new Map<number, { client: TaskSummary["client"]; items: TaskSummary[] }>();
  for (const t of list) {
    const entry = byClient.get(t.client.id) ?? { client: t.client, items: [] };
    entry.items.push(t);
    byClient.set(t.client.id, entry);
  }

  return (
    <div style={{ borderBottom: "1px solid #EAECF0", paddingBottom: 10, marginBottom: 8 }}>
      <div className="wk-row wk-found" style={{ justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
        <Link to="/team" style={{ display: "flex", alignItems: "center", gap: 10, textDecoration: "none", color: "inherit" }}>
          <Avatar u={u} />
          <span className="wk-main">
            <span className="wk-title">{u.name}</span>
            <span className="wk-sub">{u.designation || u.role} · @{u.username}</span>
          </span>
        </Link>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {(["pending", "working", "upcoming"] as const).map((k) => (
            <button
              key={k}
              type="button"
              className={`cc-btn cc-btn-sm${tab === k ? " cc-btn-primary" : ""}`}
              onClick={() => setTab((cur) => (cur === k ? null : k))}
            >
              {k.charAt(0).toUpperCase() + k.slice(1)} ({groups[k].length})
            </button>
          ))}
        </div>
      </div>
      {tab && (
        <div style={{ marginTop: 8, paddingLeft: 12, display: "flex", flexDirection: "column", gap: 8 }}>
          {byClient.size === 0 ? (
            <span className="cc-muted cc-small">No {tab} tasks.</span>
          ) : (
            Array.from(byClient.values()).map(({ client, items }) => (
              <div key={client.id} style={{ background: "#F9FAFB", border: "1px solid #EAECF0", borderRadius: 10, padding: "8px 10px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 4, fontWeight: 600, fontSize: 13 }}>
                  <ClientDot c={client} />
                  <span>{client.name}</span>
                  <span className="cc-muted cc-small">({items.length})</span>
                </div>
                {items.map((t) => (
                  <TaskRow key={t.id} t={t} due onOpen={() => onOpenTask(t.id)} />
                ))}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

/** One group of search results. The server sends 20 at a time; "Show more" fetches the next ones. */
function Found<K extends keyof SearchResults>({ q, kind, title, first, row }: { q: string; kind: K; title: string; first?: SearchResults[K]; row: (item: SearchResults[K]["items"][number]) => React.ReactNode }) {
  type Item = SearchResults[K]["items"][number];
  const [more, setMore] = useState<Item[]>([]);
  const [busy, setBusy] = useState(false);
  if (!first?.total) return null;
  const items = [...(first.items as Item[]), ...more];
  async function next() {
    setBusy(true);
    try {
      const part = (await api.search(q, kind, items.length))[kind];
      setMore((m) => [...m, ...((part?.items ?? []) as Item[])]);
    } catch (e) { toast((e as Error).message, "error"); }
    setBusy(false);
  }
  return (
    <section className="cc-card wk-group">
      <h2>{title} <span className="cc-nav-count">{first.total}</span></h2>
      {items.map(row)}
      {items.length < first.total && <button type="button" className="cc-btn cc-btn-sm wk-more" disabled={busy} onClick={next}>{busy ? "Loading…" : "Show more"}</button>}
    </section>
  );
}

/* ======================================================================= Filtered task list (opened from progress numbers and footer counts) */
const FINISHED: Visual[] = ["ready", "posted"];
const IN_REVIEW: Visual[] = ["approval_1", "approval_2", "approval_3", "client_approval"];
/** Same groups as month_progress() in backend/clients/views.py. */
const TASK_GROUPS: Record<string, { label: string; match: (v: Visual) => boolean }> = {
  planned: { label: "Planned", match: () => true },
  finished: { label: "Scheduled / posted", match: (v) => FINISHED.includes(v) },
  review: { label: "In approval", match: (v) => IN_REVIEW.includes(v) },
  production: { label: "In production", match: (v) => !FINISHED.includes(v) && !IN_REVIEW.includes(v) }
};

/** /tasks?client=9&month=2026-12&show=assigned · /tasks?client=9&month=2026-12&type=banner · /tasks?due=overdue */
export function TaskListPage() {
  const shell = useShell();
  const [params] = useSearchParams();
  const clientId = Number(params.get("client")) || undefined;
  const month = params.get("month") ?? undefined;
  const due = params.get("due") ?? undefined;
  const type = params.get("type");
  const show = params.get("show") ?? "planned";
  const { data, error, reload } = useData(() => api.tasks({ client: clientId, month, due }), [clientId, month, due]);
  const group = TASK_GROUPS[show] ?? { label: STAGE[show as Visual]?.label ?? "Tasks", match: (v: Visual) => v === show };
  const rows = (data ?? []).filter((t) => group.match(visual(t)) && (!type || t.contentType === type));
  const client = shell.clients.find((c) => c.id === clientId);
  const label = due === "overdue" ? "Overdue tasks" : due === "today" ? "Due today" : type ? typeLabel(type) : group.label;
  return (
    <>
      <Header crumb={client ? <><Link to="/clients">Clients</Link> / <Link to={`/clients/${client.id}`}>{client.name}</Link></> : "Workspace"}
        title={month && /^\d{4}-\d{2}$/.test(month) ? `${label} · ${monthLabel(month)}` : label} />
      <div className="cc-content">
        {error && <ErrorBox message={error} onRetry={reload} />}
        {!data && !error && <Skeleton rows={4} />}
        {data && <p className="cc-muted">{plural(rows.length, "task")}</p>}
        {rows.length > 0 && <div className="cc-card wk-group">{rows.map((t) => <TaskRow key={t.id} t={t} due onOpen={() => shell.openTask(t.id)} />)}</div>}
        {data && !rows.length && <Empty title="No tasks here">Nothing matches this list right now.</Empty>}
      </div>
    </>
  );
}

export function NotFoundPage() {
  return (
    <>
      <Header title="Page not found" />
      <div className="cc-content"><Empty title="This page doesn’t exist."><a className="cc-btn" href="/"><Icon name="home" size={16} />Go home</a></Empty></div>
    </>
  );
}

/* ======================================================================= Rejected Tasks */
export function RejectedPage() {
  const shell = useShell();
  const { data, error, reload } = useData(() => api.rejectedTasks(), []);
  return (
    <>
      <Header crumb="Workflow" title="Rejected tasks" actions={
        data ? <span className="cc-tag" style={{ background: "#FEF3F2", color: "#B42318", fontWeight: 600, padding: "6px 12px" }}>{data.length} active</span> : null
      } />
      <div className="cc-content">
        {error && <ErrorBox message={error} onRetry={reload} />}
        {!data && !error && <Skeleton rows={5} />}
        {data && !data.length && <Empty title="No rejected tasks">All rejected tasks have been resolved or approved.</Empty>}
        {data && data.length > 0 && (
          <div className="cc-card wk-group">
            {data.map((t) => (
              <div key={t.id} style={{ padding: "12px 16px", borderBottom: "1px solid #F2F4F7", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <b style={{ fontSize: 14, color: "#11103A" }}>{t.title}</b>
                    <span className="cc-tag" style={{ background: "#FEF3F2", color: "#B42318", fontSize: 11.5 }}>Rejected {t.rejectionCount}×</span>
                  </div>
                  <div className="cc-muted cc-small" style={{ marginTop: 2 }}>{t.client.name} · {t.platform.toUpperCase()} · {t.contentType}</div>
                  {t.lastReason && <div style={{ marginTop: 6, fontSize: 13, color: "#344054", background: "#F9FAFB", border: "1px solid #EAECF0", borderRadius: 8, padding: "6px 10px" }}>{t.lastReason}</div>}
                </div>
                <button type="button" className="cc-btn cc-btn-sm" onClick={() => shell.openTask(t.id)}>Open task</button>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
