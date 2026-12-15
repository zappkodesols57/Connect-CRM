import { useState } from "react";
import { useSearchParams } from "react-router";
import { useMe } from "../auth/AuthContext";
import { Icon } from "../components/Icon";
import { toast } from "../components/Toast";
import { Avatars, ClientDot, Empty, ErrorBox, PlatformBadge, Skeleton, StagePill } from "../components/ui";
import { Header, useShell } from "../layout/AppShell";
import { api } from "../lib/api";
import { NEXT_LABEL, typeLabel } from "../lib/constants";
import { duration, fmtDate, fmtDateTime, minutesBetween, plural } from "../lib/format";
import { refreshAll } from "../lib/http";
import { useData } from "../lib/useData";
import type { TaskSummary } from "../lib/types";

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
        <span className="wk-sub"><PlatformBadge p={t.platform} />{t.client.name} · {typeLabel(t.contentType)} · Post {fmtDate(t.postAt, { day: "numeric", month: "short" })}</span>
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
      <Header crumb="Workflow" title="Approvals" />
      <div className="cc-content">
        <nav className="cc-page-tabs" aria-label="Queues">
          {visibleTabs.map((t) => <button key={t.key} aria-current={tab === t.key ? "page" : undefined} onClick={() => setParams({ tab: t.key })}>{t.label}</button>)}
        </nav>
        <p className="cc-muted cc-small">{info.who ? `Waiting on: ${info.who}. Oldest first.` : tab === "needs-assignment" ? "New tasks and tasks sent back for changes — assign or re-assign them." : tab === "with-client" ? "Sent to the client, waiting for their review." : "Approved by the client — mark as posted with the live link."}</p>
        {error && <ErrorBox message={error} onRetry={reload} />}
        {!data && !error && <Skeleton rows={5} />}
        {data && !data.length && <Empty title="Nothing here right now 🎉" />}
        {data && data.length > 0 && (
          <div className="cc-card wk-group">
            {data.map((t) => {
              const canApprove = t.allowedActions?.includes("approve");
              const canSend = t.allowedActions?.includes("send_to_client");
              const canReject = t.allowedActions?.includes("reject");
              return (
                <div key={t.id}>
                  <TaskRow t={t} waiting onOpen={() => shell.openTask(t.id)} actions={
                    <div className="wk-actions">
                      {canReject && <button className="cc-btn cc-btn-sm cc-btn-danger" onClick={() => { setRejecting(rejecting === t.id ? null : t.id); setReason(""); }}>Reject / suggest changes</button>}
                      {canApprove && <button className="cc-btn cc-btn-sm cc-btn-success" onClick={() => act(t, "approve")}>{NEXT_LABEL[t.stage] ?? "Approve"}</button>}
                      {canSend && <button className="cc-btn cc-btn-sm cc-btn-success" onClick={() => act(t, "send_to_client")}>Approve & send to client</button>}
                      {!canApprove && !canSend && !canReject && <button className="cc-btn cc-btn-sm" onClick={() => shell.openTask(t.id)}>{t.allowedActions?.length ? "Open" : `Waiting on ${t.waitingOn}`}</button>}
                    </div>
                  } />
                  {rejecting === t.id && (
                    <div className="wk-reject">
                      <label className="cc-field">Reason or suggested changes (required)<textarea className="cc-input" rows={2} autoFocus value={reason} onChange={(e) => setReason(e.target.value)} /></label>
                      <div className="tm-action-bar"><button className="cc-btn cc-btn-sm" onClick={() => setRejecting(null)}>Cancel</button><button className="cc-btn cc-btn-sm cc-btn-danger-solid" disabled={!reason.trim()} onClick={() => act(t, "reject")}>Request changes</button></div>
                    </div>
                  )}
                </div>
              );
            })}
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
  const q = params.get("q") ?? "";
  const { data, error } = useData(() => (q ? api.tasks({ search: q }) : Promise.resolve([])), [q]);
  return (
    <>
      <Header crumb="Search" title={`Results for “${q}”`} />
      <div className="cc-content">
        {error && <ErrorBox message={error} />}
        {!data && <Skeleton rows={4} />}
        {data && <p className="cc-muted">{plural(data.length, "task")} found</p>}
        {data && data.length > 0 && <div className="cc-card wk-group">{data.map((t) => <TaskRow key={t.id} t={t} due onOpen={() => shell.openTask(t.id)} />)}</div>}
        {data && !data.length && <Empty title="No matches">Try a word from the title or caption.</Empty>}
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
