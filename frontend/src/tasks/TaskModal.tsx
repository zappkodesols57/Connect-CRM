import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { useMe } from "../auth/AuthContext";
import { Icon } from "../components/Icon";
import { toast } from "../components/Toast";
import { Avatar, Avatars, ClientDot, ErrorBox, PlatformBadge, Skeleton } from "../components/ui";
import { api } from "../lib/api";
import { ACTION_LABEL, CONTENT_TYPES, PIPELINE, PLATFORM, STAGE, STAGE_OWNER, UPLOAD_LIMIT_TEXT, stageLabel, typeLabel, visual, type Visual } from "../lib/constants";
import { domain, duration, fmtDate, fmtDateTime, fromLocalInput, isLink, minutesBetween, monthLabel, plural, safeUrl, toLocalInput } from "../lib/format";
import { ApiError, refreshAll } from "../lib/http";
import type { Action, Media, Priority, TaskDetail, TaskEvent, TeamUser, TimePayload } from "../lib/types";
import { CommentsPanel } from "./CommentsPanel";

const PRIORITY: Record<Priority, { label: string; color: string }> = {
  low: { label: "Low", color: "#667085" }, normal: { label: "Normal", color: "#175CD3" },
  high: { label: "High", color: "#B54708" }, urgent: { label: "Urgent", color: "#B42318" }
};

/** ClickUp-style task modal. Opened with ?task=ID on any page. */
const spanDaysHours = (ms: number) => {
  const mins = Math.max(1, Math.floor(Math.abs(ms) / 60000));
  const d = Math.floor(mins / 1440), h = Math.floor((mins % 1440) / 60), m = mins % 60;
  return d > 0 ? `${d}d${h > 0 ? ` ${h}h` : ""}` : h > 0 ? `${h}h ${m}m` : `${m}m`;
};

/** "Overdue by 2 days", counted in calendar days */
const overdueText = (iso: string) => {
  const day = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  const days = Math.round((day(new Date()) - day(new Date(iso))) / 86400000);
  return days < 1 ? "Overdue today" : `Overdue by ${plural(days, "day")}`;
};

const dueBadge = (task: TaskDetail) => {
  if (!task.dueAt) return null;
  const dueMs = new Date(task.dueAt).getTime();
  const isDone = ["task_done", "approval_1", "approval_2", "ready_for_client", "client_approval", "approved", "posted"].includes(task.stage);
  if (isDone) {
    const doneMs = new Date(task.stageChangedAt || Date.now()).getTime();
    const diff = dueMs - doneMs;
    return diff >= 0
      ? { cls: "tm-badge-green", text: `Done ${spanDaysHours(diff)} early` }
      : { cls: "tm-badge-amber", text: `Done ${spanDaysHours(diff)} late` };
  }
  const diff = dueMs - Date.now();
  return diff <= 0
    ? { cls: "tm-badge-red", text: overdueText(task.dueAt) }
    : { cls: "tm-badge-grey", text: `Due in ${spanDaysHours(diff)}` };
};

const postBadge = (task: TaskDetail) => {
  if (!task.postAt) return null;
  if (task.stage === "posted") {
    return { cls: "tm-badge-green", text: `Posted ${fmtDateTime(task.postAt)}` };
  }
  const diff = new Date(task.postAt).getTime() - Date.now();
  return diff <= 0 ? { cls: "tm-badge-red", text: overdueText(task.postAt) } : null;
};

export function TaskModal({ id, onClose }: { id: number; onClose: () => void }) {
  const me = useMe();
  const internal = me.role !== "client";
  const [task, setTask] = useState<TaskDetail | null>(null);
  const [events, setEvents] = useState<TaskEvent[]>([]);
  const [time, setTime] = useState<TimePayload | null>(null);
  const [copied, setCopied] = useState(false);
  const [draftDesc, setDraftDesc] = useState("");
  const [draftCap, setDraftCap] = useState("");
  const [savingAll, setSavingAll] = useState(false);
  const synced = useRef({ desc: "", cap: "" });
  useEffect(() => {
    if (!task) return;
    const before = synced.current;
    synced.current = { desc: task.description ?? "", cap: task.caption ?? "" };
    // A live update must not wipe what this person is typing: only untouched text follows the server
    setDraftDesc((d) => (d === before.desc ? task.description ?? "" : d));
    setDraftCap((c) => (c === before.cap ? task.caption ?? "" : c));
  }, [task?.id, task?.description, task?.caption]);
  const textDirty = !!task && (draftDesc !== (task.description ?? "") || draftCap !== (task.caption ?? ""));
  const capOver = draftCap.length > 2200;
  const [error, setError] = useState<string | null>(null);
  const [panel, setPanel] = useState<Action | null>(null);
  const [isNarrow, setIsNarrow] = useState(() => typeof window !== "undefined" && window.matchMedia("(max-width: 1100px)").matches);
  const [activeTab, setActiveTab] = useState<"details" | "comments" | "activity">(() => {
    const t = new URLSearchParams(window.location.search).get("tab");
    if (t === "comments" || t === "activity") return t;
    return typeof window !== "undefined" && window.matchMedia("(max-width: 1100px)").matches ? "details" : "comments";
  });
  const tabScrollRef = useRef<Record<string, number>>({});

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 1100px)");
    const onChange = () => {
      setIsNarrow(mq.matches);
      if (!mq.matches) setActiveTab((prev) => (prev === "details" ? "comments" : prev));
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const switchTab = (next: "details" | "comments" | "activity", focusComposer = false) => {
    if (ref.current) tabScrollRef.current[activeTab] = ref.current.scrollTop;
    setActiveTab(next);
    requestAnimationFrame(() => {
      if (ref.current) ref.current.scrollTop = tabScrollRef.current[next] ?? 0;
      if (focusComposer) setTimeout(() => document.getElementById("cmp-input")?.focus(), 100);
    });
  };
  const [sideOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const t = await api.task(id);
      setTask(t);
      setError(null);
      if (internal) {
        const [ev, tm] = await Promise.all([api.events(id), api.time(id)]);
        setEvents(ev);
        setTime(tm);
      }
    } catch (e) {
      setError(e instanceof ApiError && e.status === 404 ? "This task doesn’t exist or you don’t have access to it." : (e as Error).message);
    }
  }, [id, internal]);
  useEffect(() => {
    load();
    window.addEventListener("cc:data", load); // someone else moved or changed the task
    return () => window.removeEventListener("cc:data", load);
  }, [load]);
  useEffect(() => { if (panel && task && !task.allowedActions.includes(panel)) setPanel(null); }, [task, panel]);

  // dialog behaviour: focus, Esc, focus trap
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector(".cc-menu, .cc-modal-overlay .cc-modal:not(.tm)")) onClose();
      if (e.key === "Tab" && ref.current) {
        const items = [...ref.current.querySelectorAll<HTMLElement>("a[href], button:not([disabled]), input, select, textarea")].filter((x) => x.offsetParent !== null);
        if (!items.length) return;
        if (e.shiftKey && document.activeElement === items[0]) { e.preventDefault(); items[items.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === items[items.length - 1]) { e.preventDefault(); items[0].focus(); }
      }
    };
    document.addEventListener("keydown", key);
    document.body.classList.add("cc-no-scroll");
    return () => { document.removeEventListener("keydown", key); document.body.classList.remove("cc-no-scroll"); opener?.focus?.(); };
  }, [onClose]);

  const updated = (t: TaskDetail) => { setTask(t); setPanel(null); refreshAll(); if (internal) Promise.all([api.events(id), api.time(id)]).then(([e, tm]) => { setEvents(e); setTime(tm); }); };

  async function save(patch: Record<string, unknown>) {
    try { updated(await api.updateTask(id, patch)); toast("Saved"); return true; }
    catch (e) { toast((e as Error).message, "error"); return false; }
  }

  const [starting, setStarting] = useState(false);
  /** Start work happens at once and opens the submit box; every other step opens its form first. */
  async function choose(a: Action | null) {
    if (a !== "start" || !task) return setPanel(a);
    if (starting) return;
    setStarting(true);
    try {
      const t = await api.transition(id, "start", { expectedStage: task.stage });
      toast("Started");
      updated(t);
      if (t.allowedActions.includes("submit")) setPanel("submit");
    } catch (e) {
      toast((e as Error).message, "error");
      load();
    } finally {
      setStarting(false);
    }
  }

  const canEditAll = !!task && internal && (me.role === "admin" || me.role === "manager" || me.isFirstApprover);
  const isAssignee = !!task?.assignees.some((a) => a.id === me.id);
  const canEditText = !!task?.canEditText; // designers read the brief and caption, they don't edit them
  const canAddRefs = canEditAll || isAssignee;

  return (
    <div className="cc-modal-overlay tm-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={ref} className="cc-modal tm" role="dialog" aria-modal="true" aria-labelledby="tm-title" tabIndex={-1}>
        <div className="tm-topbar">
          <div className="tm-crumbs">
            {task ? (
              <>
                <ClientDot c={task.client} />
                {internal ? <Link to={`/clients/${task.client.id}`} className="tm-crumb-client" onClick={onClose}><b>{task.client.name}</b></Link> : <b className="tm-crumb-client">{task.client.name}</b>}
                <span className="tm-hide-sm">/</span>
                <span className="tm-hide-sm">{internal ? <Link to={`/clients/${task.client.id}/calendar/${task.date.slice(0, 7)}`} onClick={onClose}>{monthLabel(task.date.slice(0, 7))}</Link> : <span>{monthLabel(task.date.slice(0, 7))}</span>}</span>
                <span>/</span><span>{fmtDate(task.date)}</span>
              </>
            ) : <span>Loading…</span>}
          </div>
          <span className="cc-spacer" />
          {task && <span className="tm-code">{task.code}</span>}
          {task && <button className="cc-btn cc-btn-sm tm-hide-sm" onClick={() => { navigator.clipboard?.writeText(`${location.origin}${location.pathname}?task=${id}`); toast("Task link copied"); }}><Icon name="link" size={15} />Copy link</button>}
          <button className="cc-icon-btn cc-ghost" aria-label="Close" onClick={onClose}><Icon name="close" /></button>
        </div>

        {isNarrow && internal && (
          <div className="mtabs" role="tablist" aria-label="Task sections" onKeyDown={(e) => {
            const order: ("details" | "comments" | "activity")[] = ["details", "comments", "activity"];
            const idx = order.indexOf(activeTab);
            if (e.key === "ArrowRight") { e.preventDefault(); switchTab(order[(idx + 1) % 3]); }
            else if (e.key === "ArrowLeft") { e.preventDefault(); switchTab(order[(idx + 2) % 3]); }
            else if (e.key === "Home") { e.preventDefault(); switchTab("details"); }
            else if (e.key === "End") { e.preventDefault(); switchTab("activity"); }
          }}>
            <button type="button" role="tab" id="tab-details" aria-selected={activeTab === "details"} aria-controls="panel-details" onClick={() => switchTab("details")}>Details</button>
            <button type="button" role="tab" id="tab-comments" aria-selected={activeTab === "comments"} aria-controls="panel-comments" onClick={() => switchTab("comments")}>Comments</button>
            <button type="button" role="tab" id="tab-activity" aria-selected={activeTab === "activity"} aria-controls="panel-activity" onClick={() => switchTab("activity")}>Activity</button>
          </div>
        )}
        {error ? <div className="tm-pad"><ErrorBox message={error} onRetry={load} /></div> : !task ? <div className="tm-pad"><Skeleton rows={8} /></div> : (
          <div className={`tm-body${internal ? "" : " tm-body-client"}${sideOpen ? " tm-side-open" : ""}`}>
            {(!isNarrow || !internal || activeTab === "details") && (
              <div id={isNarrow ? "panel-details" : "tm-details-panel"} role={isNarrow && internal ? "tabpanel" : undefined} aria-labelledby={isNarrow && internal ? "tab-details" : undefined} className="tm-main">
              <div className="task-chips">
                {(task.platforms?.length ? task.platforms : [task.platform]).map((p) => (
                  <span key={p} className="task-chip">
                    <PlatformBadge p={p} />
                    <span>{PLATFORM[p].name}</span>
                    <span className="chip-muted">· {(task.contentTypes?.length ? task.contentTypes : [task.contentType]).map(typeLabel).join(", ")}</span>
                  </span>
                ))}
                {task.occasion && <span className="task-chip">🎉 {task.occasion}</span>}
                {task.source && (
                  <span className="task-chip task-chip--link" title={`Row ${task.source.row}`}>
                    <Icon name="file" size={15} />
                    <span className="chip-text">{task.source.fileName}</span>
                    <span className="chip-muted">· row {task.source.row}</span>
                  </span>
                )}
              </div>

              <InlineTitle task={task} editable={canEditAll} onSave={(title) => save({ title })} />

              <StageRow task={task} />
              <StageStepper task={task} panel={panel} setPanel={choose} />
              <StageActions task={task} panel={panel} setPanel={choose} busy={starting} />
              {panel && <ActionPanel task={task} action={panel} onDone={updated} onCancel={() => setPanel(null)} onConflict={load} />}

              <Fields task={task} time={time} canEdit={canEditAll} isAssignee={isAssignee} internal={internal} onSave={save} onTime={setTime} />

              <Section title="Description">
                {canEditText ? (
                  <textarea
                    id="tm-description"
                    className="cc-input field"
                    rows={Math.min(12, Math.max(3, draftDesc.split("\n").length + 1))}
                    value={draftDesc}
                    placeholder="Add a brief, script or notes…"
                    onChange={(e) => setDraftDesc(e.target.value)}
                  />
                ) : (
                  <div className="tm-desc field">{task.description ? <p className="tm-pre">{task.description}</p> : <span className="cc-faint">Nothing added.</span>}</div>
                )}
              </Section>

              <Section title="Caption" right={draftCap ? <button className="cc-btn cc-btn-sm" onClick={() => { navigator.clipboard?.writeText(draftCap); setCopied(true); setTimeout(() => setCopied(false), 2000); toast("Caption copied"); }}><Icon name="copy" size={14} />{copied ? "Copied" : "Copy"}</button> : null}>
                {canEditText ? (
                  <>
                    <textarea
                      id="tm-caption"
                      className={`cc-input field${capOver ? " is-error" : ""}`}
                      rows={Math.min(12, Math.max(3, draftCap.split("\n").length + 1))}
                      value={draftCap}
                      placeholder="Write a caption…"
                      onChange={(e) => setDraftCap(e.target.value)}
                    />
                    {capOver && <div className="tm-error-msg" role="alert">Caption is too long ({draftCap.length} of 2200 characters).</div>}
                  </>
                ) : (
                  <div className="tm-desc field">{task.caption ? <p className="tm-pre">{task.caption}</p> : <span className="cc-faint">Nothing added.</span>}</div>
                )}
              </Section>

              {internal && (task.purpose || task.visuals) && (
                <Section title="From the calendar sheet">
                  <dl className="tm-sheet">
                    {task.sr && <><dt>Sr</dt><dd>{task.sr}</dd></>}
                    {task.purpose && <><dt>Purpose</dt><dd>{task.purpose}</dd></>}
                    {task.visuals && <><dt>Visuals</dt><dd className="tm-pre">{task.visuals}</dd></>}
                    {task.sheetStatus && <><dt>Sheet status</dt><dd>{task.sheetStatus}</dd></>}
                  </dl>
                </Section>
              )}

              {internal && <Links task={task} canEdit={canAddRefs} onChange={load} />}
              {internal && <MediaSection task={task} canEdit={canAddRefs} onChange={load} />}
              <Deliverables task={task} />
              {task.feedback.length > 0 && <FeedbackSection task={task} />}
              {internal && <Timeline task={task} events={events} />}
              {internal && time && <TimeLogs time={time} />}
              {canEditText && textDirty && (
                <div style={{ position: "sticky", bottom: 0, zIndex: 4, background: "#fff", borderTop: "1px solid #EAECF0", padding: "12px 0", display: "flex", justifyContent: "flex-end", gap: 10 }}>
                  <button type="button" className="cc-btn" onClick={() => { setDraftDesc(task.description ?? ""); setDraftCap(task.caption ?? ""); }}>Cancel</button>
                  <button type="button" className="cc-btn cc-btn-primary" disabled={capOver || savingAll} onClick={async () => {
                    setSavingAll(true);
                    await save({ description: draftDesc, caption: draftCap });
                    setSavingAll(false);
                  }}>{savingAll ? "Saving…" : "Save"}</button>
                </div>
              )}
              {isNarrow && internal && (
                <button type="button" className="cc-btn tm-view-comments-btn" onClick={() => switchTab("comments", true)}>
                  View comments
                </button>
              )}
            </div>
            )}
            {internal && !isNarrow && <aside id="tm-comments-panel" className="tm-side" aria-label="Comments and activity"><CommentsPanel task={task} events={events} /></aside>}
            {internal && isNarrow && activeTab !== "details" && (
              <div id={`panel-${activeTab}`} role="tabpanel" aria-labelledby={`tab-${activeTab}`} className="tm-side">
                <CommentsPanel task={task} events={events} forcedTab={activeTab} />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ parts */
function Section({ title, count, right, children }: { title: string; count?: number; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="tm-section">
      <div className="tm-section-head"><h2>{title}{count !== undefined && <span className="tm-count">{count}</span>}</h2>{right}</div>
      {children}
    </section>
  );
}

function InlineTitle({ task, editable, onSave }: { task: TaskDetail; editable: boolean; onSave: (t: string) => Promise<boolean> }) {
  const [edit, setEdit] = useState(false);
  const [v, setV] = useState(task.title);
  useEffect(() => setV(task.title), [task.title]);
  if (!edit) return <h1 id="tm-title" className={`tm-title${editable ? " is-editable" : ""}`} onClick={() => editable && setEdit(true)} onKeyDown={(e) => editable && e.key === "Enter" && setEdit(true)} tabIndex={editable ? 0 : undefined}>{task.title}</h1>;
  const done = async () => { if (v.trim() && v.trim() !== task.title) await onSave(v.trim()); setEdit(false); };
  return <input id="tm-title" className="tm-title tm-title-input" autoFocus value={v} maxLength={200} aria-label="Title" onChange={(e) => setV(e.target.value)} onBlur={done} onKeyDown={(e) => { if (e.key === "Enter") done(); if (e.key === "Escape") { e.stopPropagation(); setV(task.title); setEdit(false); } }} />;
}

void _EditableText;
function _EditableText({ id, value, editable, placeholder, maxLength, showSavedMessage, onSave }: { id?: string; value: string; editable: boolean; placeholder: string; maxLength?: number; showSavedMessage?: boolean; onSave: (v: string) => Promise<boolean> }) {
  const [edit, setEdit] = useState(false);
  const [v, setV] = useState(value);
  const [focused, setFocused] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  useEffect(() => setV(value), [value]);

  const dirty = v !== value;
  const overLimit = maxLength !== undefined && v.length > maxLength;

  const handleSave = async () => {
    if (!dirty || overLimit || saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      const ok = await onSave(v);
      if (ok) {
        setEdit(false);
        setFocused(false);
        if (showSavedMessage) {
          setSaved(true);
          setTimeout(() => setSaved(false), 2000);
        }
      } else {
        setSaveError("Could not save changes. Please try again.");
      }
    } catch (err) {
      setSaveError((err as Error).message || "Could not save changes.");
    } finally {
      setSaving(false);
    }
  };

  if (edit) {
    const showBar = focused || dirty || !!saveError;
    return (
      <div className="tm-edit">
        <textarea
          id={id}
          className={`cc-input field${overLimit ? " is-error" : ""}`}
          rows={Math.min(14, Math.max(4, v.split("\n").length + 1))}
          value={v}
          placeholder={placeholder}
          autoFocus
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onChange={(e) => { setV(e.target.value); if (saveError) setSaveError(null); }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.stopPropagation();
              setV(value);
              setSaveError(null);
              setEdit(false);
            } else if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
              e.preventDefault();
              void handleSave();
            }
          }}
        />
        {showBar && (
          <div className="tm-edit-bar">
            <div className="tm-edit-meta">
              {maxLength !== undefined && (
                <span className={`tm-char-count${overLimit ? " is-over" : ""}`}>
                  {v.length} / {maxLength}
                </span>
              )}
              <span className="tm-edit-hint">Ctrl + Enter to save · Esc to cancel</span>
            </div>
            <div className="tm-edit-actions">
              <button type="button" className="cc-btn cc-btn-sm" onClick={() => { setV(value); setSaveError(null); setEdit(false); }}>Cancel</button>
              <button type="button" className="cc-btn cc-btn-sm cc-btn-primary" disabled={!dirty || overLimit || saving} onClick={handleSave}>
                {saving ? "Saving…" : "Save"}
              </button>
            </div>
          </div>
        )}
        {saveError && <div className="tm-error-msg">{saveError}</div>}
      </div>
    );
  }
  return (
    <div>
      <div className={`tm-desc field${editable ? " is-editable" : ""}`} onClick={() => editable && setEdit(true)} role={editable ? "button" : undefined} tabIndex={editable ? 0 : undefined} onKeyDown={(e) => editable && e.key === "Enter" && setEdit(true)}>
        {value ? <p className="tm-pre">{value}</p> : <span className="cc-faint">{editable ? placeholder : "Nothing added."}</span>}
      </div>
      {saved && <div className="tm-saved-msg">✓ Caption saved</div>}
    </div>
  );
}

/** What the next person has to do. The other stages already say it in `waitingOn` ("Manager to re-assign"). */
const NEXT_STEP: Partial<Record<Visual, string>> = {
  assigned: "to start work", working: "to finish and submit", client_approval: "to review",
};

function StageRow({ task }: { task: TaskDetail }) {
  const me = useMe();
  const v = visual(task);
  const s = STAGE[v];
  const acts = task.allowedActions;
  const waitedMin = minutesBetween(task.stageChangedAt);
  return (
    <>
    <div className="tm-stage-row">
      <span className={`status-pill${task.stage === "posted" ? " is-posted" : ""}`} style={task.stage === "posted" ? undefined : { background: s.bg, color: s.fg, borderColor: s.bg }}>{stageLabel(v, me.role)}</span>
      {task.round > 1 && <span className="tm-round">Round {task.round} · rejected {task.round - 1}×</span>}
      {task.stage !== "posted" && (
        <span className={`tm-waiting${acts.length ? " is-you" : ""}`}>
          <Icon name="clock" size={14} />
          <span>{acts.length ? <b>Action required</b> : v.startsWith("approval_") ? <span title={task.waitingOn}>Awaiting approval from the designated approver</span> : <>Waiting for <b>{task.waitingOn || "the next person"}</b> {NEXT_STEP[v]}</>}</span>
          <span className="tm-waiting-time" title={`In this stage since ${fmtDateTime(task.stageChangedAt)}`}>{waitedMin < 1 ? "just now" : `for ${duration(waitedMin)}`}</span>
        </span>
      )}
      {task.stage === "posted" && task.postedUrl && safeUrl(task.postedUrl) && <a className="tm-live-link" href={task.postedUrl} target="_blank" rel="noopener noreferrer">View live post <Icon name="external" size={13} /></a>}
    </div>
    {v === "changes_requested" && (() => {
      const lr = (task as { lastRejection?: { by?: { name?: string }; note?: string } | null }).lastRejection;
      const fb = [...(task.feedback ?? [])].reverse().find((f) => !f.approved && f.body);
      const body = fb?.body || lr?.note;
      const by = fb?.author?.name || lr?.by?.name;
      if (!body) return null;
      return (
        <div style={{ marginTop: 10, padding: "10px 14px", borderRadius: 10, background: "#FEF3F2", border: "1px solid #FECDCA", color: "#B42318", fontSize: 13.5 }}>
          <div style={{ fontWeight: 700, marginBottom: 4 }}>
            Changes requested{by ? ` by ${by}` : ""}
          </div>
          <div style={{ color: "#7A271A", whiteSpace: "pre-wrap" }}>{body}</div>
        </div>
      );
    })()}
    </>
  );
}

/** What this person can do now, right below the pipeline. */
function StageActions({ task, panel, setPanel, busy }: { task: TaskDetail; panel: Action | null; setPanel: (a: Action | null) => void; busy: boolean }) {
  if (!task.allowedActions.length) return null;
  return (
    <div className="tm-stage-actions">
      {task.allowedActions.map((a) => {
        const danger = a === "reject" || a === "client_changes";
        return <button key={a} className={`cc-btn ${danger ? "cc-btn-danger" : a === "approve" || a === "send_to_client" || a === "client_approve" ? "cc-btn-success" : "cc-btn-primary"}`} aria-pressed={panel === a} disabled={busy} onClick={() => setPanel(panel === a ? null : a)}>{a === "start" && busy ? "Starting…" : ACTION_LABEL[a]}</button>;
      })}
    </div>
  );
}

/* Which stage each action leads to (the stepper enables only these for the current user). */
function targetOf(a: Action, t: TaskDetail): Visual {
  switch (a) {
    case "assign": case "reassign": return "assigned";
    case "start": return "working";
    case "submit": return "approval_1";
    case "approve": return t.stage === "approval_1" ? "approval_2" : "approval_3";
    case "send_to_client": return "client_approval";
    case "client_approve": return "ready";
    case "mark_posted": return "posted";
    default: return "changes_requested";
  }
}
const STEPS: Visual[] = ["created", "assigned", "working", "done", "approval_1", "approval_2", "approval_3", "client_approval", "ready", "posted"];
const STEP_LABEL: Partial<Record<Visual, string>> = { approval_1: "1st approval", approval_2: "2nd approval", approval_3: "3rd approval", ready: "Client approved" };

/** Same pipeline for every user. A stage is clickable only if THIS user may move the task there now. */
function StageStepper({ task, panel, setPanel }: { task: TaskDetail; panel: Action | null; setPanel: (a: Action | null) => void }) {
  const cur = visual(task);
  const curIdx = cur === "changes_requested" ? 2 : STEPS.indexOf(cur);
  const byTarget = new Map<Visual, Action>();
  task.allowedActions.forEach((a) => { if (!byTarget.has(targetOf(a, task))) byTarget.set(targetOf(a, task), a); });
  return (
    <div className="tm-stepper-wrap">
      <ol className="tm-stepper" aria-label="Task stages">
        {STEPS.map((s, i) => {
          const action = byTarget.get(s);
          const state = cur === "changes_requested" ? (i < 2 ? "done" : "todo") : i < curIdx ? "done" : i === curIdx ? "current" : "todo";
          const label = STEP_LABEL[s] ?? STAGE[s].label;
          return (
            <li key={s} className={`tm-step step ${state}${action ? " is-enabled" : ""}`}>
              <button type="button" disabled={!action} aria-current={state === "current" ? "step" : undefined} aria-pressed={!!action && panel === action}
                title={action ? `Move to: ${label}` : state === "todo" ? `Done by ${STAGE_OWNER[s] ?? "—"}` : label}
                onClick={() => action && setPanel(panel === action ? null : action)}>
                <span className="tm-step-dot step-dot">{state === "done" || state === "current" ? "✓" : i + 1}</span>
                <span className="tm-step-label step-label">{label}</span>
              </button>
            </li>
          );
        })}
      </ol>
      <div className="tm-stepper-side">
        {cur === "changes_requested" && <span className="tm-round">Changes requested · round {task.round}</span>}
        {!task.allowedActions.length && task.stage !== "posted" && <span className="cc-muted cc-small">Only {task.waitingOn || "someone else"} can move this task now.</span>}
      </div>
    </div>
  );
}

/** Inline form for the chosen workflow action. */
function ActionPanel({ task, action, onDone, onCancel, onConflict }: { task: TaskDetail; action: Action; onDone: (t: TaskDetail) => void; onCancel: () => void; onConflict: () => void }) {
  const [people, setPeople] = useState<TeamUser[] | null>(null);
  const [assignees, setAssignees] = useState<number[]>(task.assignees.map((a) => a.id));
  const defDue = task.dueAt ?? new Date(new Date(task.postAt).getTime() - 2 * 86400000).toISOString();
  const [due, setDue] = useState(toLocalInput(defDue));
  const [note, setNote] = useState("");
  const [links, setLinks] = useState("");
  const [files, setFiles] = useState<Media[]>([]);
  const [uploading, setUploading] = useState(false);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const assign = action === "assign" || action === "reassign";
  const needNote = action === "reject" || action === "client_changes";
  const approving = action === "approve" || action === "send_to_client" || action === "client_approve";

  useEffect(() => { if (assign) api.users({ role: "employee" }).then(setPeople, () => setPeople([])); }, [assign]);
  const dueErr = assign && due && new Date(due) >= new Date(task.postAt) ? `Due date must be before the post date (${fmtDateTime(task.postAt)}).` : null;

  const linkList = links.split(/\s+/).filter(Boolean);
  const badLink = linkList.find((l) => !isLink(l));
  const linkErr = badLink ? `“${badLink.slice(0, 60)}” is not a valid link. Start with http:// or https://` : null;

  async function upload(list: FileList | null) {
    if (!list) return;
    setUploading(true);
    try { for (const f of [...list]) { const m = await api.upload(task.id, f, "deliverable"); setFiles((x) => [...x, m]); } }
    catch (e) { setErr((e as Error).message); }
    setUploading(false);
  }

  async function go() {
    setErr(null);
    if (needNote && !note.trim()) return setErr("Please write what needs to change.");
    if (assign && !assignees.length) return setErr("Choose at least one person.");
    if (dueErr) return setErr(dueErr);
    if (action === "submit" && linkErr) return; // shown under the field
    if (action === "submit" && !files.length && !linkList.length) return setErr("Attach at least one file or link with your work.");
    setBusy(true);
    try {
      const body: Record<string, unknown> = { note, expectedStage: task.stage };
      if (assign) Object.assign(body, { assignees, dueAt: fromLocalInput(due) });
      if (action === "submit") Object.assign(body, { mediaIds: files.map((f) => f.id), links: linkList });
      if (action === "mark_posted") body.postedUrl = url;
      const t = action === "client_approve" || action === "client_changes"
        ? await api.portalDecide(task.id, action === "client_approve" ? "approve" : "changes", note)
        : await api.transition(task.id, action, body);
      toast({ assign: "Assigned", reassign: "Re-assigned", start: "Started", submit: "Submitted for first approval", approve: "Approved", reject: "Sent back for changes", send_to_client: "Sent to the client", client_approve: "Approved — thank you!", client_changes: "Feedback sent to the team", mark_posted: "Marked as posted" }[action]);
      onDone(t);
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) { toast(e.message, "error"); onConflict(); onCancel(); }
      else setErr(e instanceof ApiError && e.fields ? Object.values(e.fields).join(" ") : (e as Error).message);
      setBusy(false);
    }
  }

  const simple = action === "approve" || action === "send_to_client" || action === "client_approve";
  const members = people?.filter((p) => p.clients.includes(task.client.id) || assignees.includes(p.id)) ?? [];
  const others = people?.filter((p) => !members.includes(p)) ?? [];
  return (
    <div className={`tm-action${needNote ? " is-danger" : ""}${action === "submit" ? " is-compact" : ""}`} role="group" aria-label={ACTION_LABEL[action]}>
      <h3>{ACTION_LABEL[action]}{action === "reassign" && <span className="cc-muted"> — keep, change or add people</span>}</h3>
      {assign && (
        <>
          <fieldset className="tm-people"><legend>Assignees</legend>
            {!people ? <span className="cc-muted">Loading team…</span> : [...members, ...others].map((p) => (
              <label key={p.id} className={`tm-person${members.includes(p) ? "" : " is-other"}`}>
                <input type="checkbox" checked={assignees.includes(p.id)} onChange={() => setAssignees((a) => (a.includes(p.id) ? a.filter((x) => x !== p.id) : [...a, p.id]))} />
                <Avatar u={p} size={24} /><span>{p.name}<small>{p.designation}{members.includes(p) ? "" : " · not on this client"}</small></span>
              </label>
            ))}
          </fieldset>
          <label className="cc-field">Due date & time
            <input className="cc-input" type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} aria-invalid={!!dueErr} />
            <small className={dueErr ? "cc-err" : "cc-muted"}>{dueErr ?? `Must be before the post date · ${fmtDateTime(task.postAt)}`}</small>
          </label>
        </>
      )}
      {action === "submit" && (
        <>
          <div className="tm-upload-row">
            <label className="cc-btn"><Icon name="upload" size={16} />{uploading ? "Uploading…" : "Upload files"}<input type="file" multiple hidden accept="image/*,video/*,.pdf,.zip" onChange={(e) => upload(e.target.files)} /></label>
            <small className="cc-muted">{UPLOAD_LIMIT_TEXT}</small>
            {files.map((f) => <span key={f.id} className="cc-tag">{f.name}</span>)}
          </div>
          <label className="cc-field">Links (Drive, Canva, Frame.io…) — one per line
            <textarea className="cc-input" rows={2} value={links} onChange={(e) => setLinks(e.target.value)} placeholder="https://" aria-invalid={!!linkErr} />
            {linkErr && <small className="cc-err" role="alert">{linkErr}</small>}
          </label>
        </>
      )}
      {action === "mark_posted" && <label className="cc-field">Live post URL<input className="cc-input" type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.instagram.com/p/…" /></label>}
      <label className="cc-field">{needNote ? "Reason or suggested changes (required)" : action === "send_to_client" ? "Message to the client (optional)" : approving ? "Suggestions / note (optional)" : "Note (optional)"}
        <textarea className="cc-input" rows={needNote ? 3 : 2} value={note} onChange={(e) => setNote(e.target.value)} autoFocus={needNote} />
      </label>
      {action === "approve" && task.stage === "approval_1" && <p className="cc-muted cc-small">Next: Second approval by a Manager, then the Admin sends it to the client.</p>}
      {needNote && action === "reject" && <p className="cc-muted cc-small">The task goes back to the team as “Changes requested” (round {task.round + 1}) and must be re-assigned.</p>}
      {err && <div className="cc-alert cc-alert-danger" role="alert">{err}</div>}
      <div className="tm-action-bar">
        <button className="cc-btn" onClick={onCancel}>Cancel</button>
        <button className={`cc-btn ${needNote ? "cc-btn-danger-solid" : "cc-btn-primary"}`} disabled={busy || uploading} onClick={go}>{busy ? "Saving…" : simple ? `Confirm: ${ACTION_LABEL[action]}` : ACTION_LABEL[action]}</button>
      </div>
    </div>
  );
}

function Fields({ task, time, canEdit, isAssignee, internal, onSave, onTime }: { task: TaskDetail; time: TimePayload | null; canEdit: boolean; isAssignee: boolean; internal: boolean; onSave: (p: Record<string, unknown>) => Promise<boolean>; onTime: (t: TimePayload) => void }) {
  const [editing, setEditing] = useState<string | null>(null);
  const running = time?.running?.taskId === task.id;
  const timer = async () => { try { onTime(await api.timer(task.id, running ? "stop" : "start")); } catch (e) { toast((e as Error).message, "error"); } };

  const dateEditor = (field: "dueAt" | "postAt") => (
    <input className="cc-input cc-input-sm" type="datetime-local" autoFocus defaultValue={toLocalInput(task[field])} aria-label={field === "dueAt" ? "Due date" : "Post date"}
      onKeyDown={(e) => e.key === "Escape" && (e.stopPropagation(), setEditing(null))}
      onBlur={async (e) => { const v = fromLocalInput(e.target.value); if (v !== task[field]) await onSave({ [field]: v }); setEditing(null); }} />
  );

  return (
    <div className="tm-fields">
      {internal && <Field icon="users" label="Assignees"><Avatars users={task.assignees} max={4} />{task.assignees.length > 0 && <span className="tm-names">{task.assignees.map((a) => a.name).join(", ")}</span>}</Field>}
      <Field icon="flag" label="Client"><ClientDot c={task.client} />{task.client.name}</Field>
      {internal && <Field icon="calendar" label="Due date" onEdit={canEdit ? () => setEditing("dueAt") : undefined}>
        {editing === "dueAt" ? dateEditor("dueAt") : task.dueAt ? (() => { const b = dueBadge(task); return <><span className={b?.cls === "tm-badge-red" ? "cc-err" : ""}>{fmtDateTime(task.dueAt)}</span>{b && <span className={b.cls}>{b.text}</span>}</>; })() : <span className="cc-faint">Set when assigning</span>}
      </Field>}
      <Field icon="today" label="Post date" onEdit={canEdit ? () => setEditing("postAt") : undefined}>
        {editing === "postAt" ? dateEditor("postAt") : (() => { const b = postBadge(task); return <>{fmtDateTime(task.postAt)}{b && <span className={b.cls}>{b.text}</span>}</>; })()}
      </Field>
      <Field icon="flag" label="Priority">
        {canEdit ? (
          <span className="prop-select has-dot">
            <span className="prio-dot" style={{ background: PRIORITY[task.priority].color }} />
            <select value={task.priority} onChange={(e) => onSave({ priority: e.target.value })} aria-label="Priority">
              {(Object.keys(PRIORITY) as Priority[]).map((p) => <option key={p} value={p}>{PRIORITY[p].label}</option>)}
            </select>
            <Icon name="down" size={16} className="chev" />
          </span>
        ) : <b style={{ color: PRIORITY[task.priority].color }}>{PRIORITY[task.priority].label}</b>}
      </Field>
      {internal && <Field icon="clock" label="Time tracked">
        <span>{duration(time?.totalMinutes ?? task.trackedMinutes ?? 0)}{task.estimateMinutes ? ` / ${duration(task.estimateMinutes)} est.` : ""}</span>
        {isAssignee && <button className={`cc-btn cc-btn-sm${running ? " cc-btn-danger" : ""}`} onClick={timer}><Icon name={running ? "stop" : "play"} size={13} />{running ? "Stop timer" : "Start timer"}</button>}
      </Field>}
      <Field icon="tag" label="Type" >
        {task.contentTypes && task.contentTypes.length > 1 ? (
          <span>{task.contentTypes.map(typeLabel).join(", ")}</span>
        ) : canEdit ? (
          <span className="prop-select">
            <select value={task.contentType} onChange={(e) => onSave({ contentType: e.target.value })} aria-label="Content type">
              {CONTENT_TYPES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
            </select>
            <Icon name="down" size={16} className="chev" />
          </span>
        ) : typeLabel(task.contentType)}
      </Field>
      <Field icon="flag" label="Platform">
        <span style={{ display: "inline-flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          {(task.platforms?.length ? task.platforms : [task.platform]).map((p) => (
            <span key={p} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}><PlatformBadge p={p} />{PLATFORM[p].name}</span>
          ))}
        </span>
      </Field>
      {internal && <Field icon="user" label="Created by">{task.createdBy ? <><Avatar u={task.createdBy} size={22} /><span style={{ flex: 1, minWidth: 0 }}>{task.createdBy.name} · {fmtDateTime(task.createdAt)}</span></> : "—"}</Field>}
    </div>
  );
}

function Field({ icon, label, children, onEdit }: { icon: string; label: string; children: React.ReactNode; onEdit?: () => void }) {
  return (
    <div className="tm-field">
      <div className="tm-field-label"><Icon name={icon} size={16} />{label}</div>
      <div className={`tm-field-value${onEdit ? " is-editable" : ""}`} onClick={onEdit} onKeyDown={(e) => onEdit && e.key === "Enter" && onEdit()} role={onEdit ? "button" : undefined} tabIndex={onEdit ? 0 : undefined}>{children}</div>
    </div>
  );
}

function Links({ task, canEdit, onChange }: { task: TaskDetail; canEdit: boolean; onChange: () => void }) {
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [linkErr, setLinkErr] = useState<string | null>(null);
  async function add() {
    if (!isLink(url.trim())) { setLinkErr("Enter a valid link starting with http:// or https://"); return; }
    setLinkErr(null);
    try { await api.addLink(task.id, url.trim(), title.trim()); setUrl(""); setTitle(""); onChange(); } catch (e) { setLinkErr((e as Error).message); }
  }
  return (
    <Section title="Reference links" count={task.links?.length ?? 0}>
      <div className="tm-links">
        {task.links?.map((l) => (
          <div key={l.id} className="tm-link-row">
            <span className="tm-link-ico"><Icon name="link" size={16} /></span>
            <div className="tm-link-t"><a href={safeUrl(l.url) ?? "#"} target="_blank" rel="noopener noreferrer">{l.title || domain(l.url)}</a><span>{domain(l.url)}{l.addedBy ? ` · ${l.addedBy.name}` : ""}</span></div>
            {canEdit && <button className="cc-icon-btn cc-ghost cc-xs" aria-label={`Remove ${l.title || l.url}`} onClick={async () => { await api.removeLink(l.id); onChange(); }}><Icon name="trash" size={15} /></button>}
          </div>
        ))}
        {!task.links?.length && !canEdit && <span className="cc-faint">No links yet.</span>}
        {canEdit && (
          <>
            <div className="tm-add-link">
              <input className={`cc-input field${linkErr ? " is-error" : ""}`} type="url" placeholder="Paste a link, e.g. https://instagram.com/p/…" value={url} onChange={(e) => { setUrl(e.target.value); if (linkErr) setLinkErr(null); }} aria-label="Link URL" />
              <input className="cc-input field" placeholder="Title (optional)" value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Link title" />
              <button className="cc-btn cc-btn-primary" onClick={add}>Add</button>
            </div>
            {linkErr && <div className="tm-error-msg">{linkErr}</div>}
          </>
        )}
      </div>
    </Section>
  );
}

function Thumb({ m }: { m: Media }) {
  return (
    <a className={`tm-thumb tm-thumb-${m.kind}`} href={m.url} target="_blank" rel="noopener noreferrer" title={m.name}>
      {m.kind === "image" ? <img src={m.url} alt={m.name} loading="lazy" /> : <span className="tm-thumb-ico"><Icon name={m.kind === "video" ? "play" : "file"} size={22} /></span>}
      <span className="tm-thumb-name">{m.name}</span>
    </a>
  );
}

function MediaSection({ task, canEdit, onChange }: { task: TaskDetail; canEdit: boolean; onChange: () => void }) {
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  async function upload(list: FileList | null) {
    if (!list?.length) return;
    setBusy(true);
    try { for (const f of [...list]) await api.upload(task.id, f, "reference"); onChange(); } catch (e) { toast((e as Error).message, "error"); }
    setBusy(false);
  }
  return (
    <Section title="Reference media" count={task.media?.length ?? 0}>
      <div className="tm-media">
        {task.media?.map((m) => <Thumb key={m.id} m={m} />)}
        {canEdit && (
          <label className={`tm-thumb tm-thumb-add${drag ? " is-drag" : ""}`} onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={(e) => { e.preventDefault(); setDrag(false); upload(e.dataTransfer.files); }}>
            <Icon name="upload" size={20} />{busy ? "Uploading…" : "Drop or click to add images, videos, PDFs"}<small className="cc-muted">{UPLOAD_LIMIT_TEXT}</small>
            <input type="file" multiple hidden accept="image/jpeg,image/png,image/webp,image/gif,video/*,.pdf" onChange={(e) => upload(e.target.files)} />
          </label>
        )}
        {!task.media?.length && !canEdit && <span className="cc-faint">No media yet.</span>}
      </div>
    </Section>
  );
}

function Deliverables({ task }: { task: TaskDetail }) {
  const me = useMe();
  if (!task.deliverables.length) return me.role === "client" ? null : <Section title="Submitted work" count={0}><span className="cc-faint">Nothing submitted yet.</span></Section>;
  const badge = { pending: ["In review", "#B54708", "#FFFAEB"], approved: ["Approved", "#067647", "#ECFDF3"], rejected: ["Rejected", "#B42318", "#FEF3F2"] } as const;
  return (
    <Section title={me.role === "client" ? "Creative" : "Submitted work"} count={task.deliverables.length}>
      {task.deliverables.map((d) => (
        <div key={d.id} className="tm-deliverable">
          <span className="tm-v">v{d.version}</span>
          <div className="tm-deliverable-t">
            <b>{d.submittedBy ? `${d.submittedBy.name} · ` : ""}{fmtDateTime(d.submittedAt)}{d.round > 1 ? ` · Round ${d.round}` : ""}</b>
            {d.note && <span>{d.note}</span>}
            {d.result === "rejected" && d.resultNote && <span className="cc-err">Rejected: {d.resultNote}</span>}
            <div className="tm-deliverable-files">
              {d.files.map((f) => <Thumb key={f.id} m={f} />)}
            </div>
            <div className="tm-deliverable-links">
              {d.links.map((l) => safeUrl(l) && <a key={l} className="cc-tag" href={l} target="_blank" rel="noopener noreferrer"><Icon name="link" size={12} />{domain(l)}</a>)}
            </div>
          </div>
          {me.role !== "client" && <span className="tm-badge" style={{ color: badge[d.result][1], background: badge[d.result][2] }}>{badge[d.result][0]}</span>}
        </div>
      ))}
    </Section>
  );
}

function FeedbackSection({ task }: { task: TaskDetail }) {
  return (
    <Section title="Client feedback" count={task.feedback.length}>
      {task.feedback.map((f) => (
        <div key={f.id} className={`tm-feedback${f.approved ? " is-ok" : ""}`}>
          <b>{f.approved ? "Approved" : "Changes requested"}</b> · {f.author?.name ?? "Client"} · {fmtDateTime(f.createdAt)}
          {f.body && <p>{f.body}</p>}
          {f.attachment && <a href={f.attachment.url} target="_blank" rel="noopener noreferrer">{f.attachment.name}</a>}
        </div>
      ))}
    </Section>
  );
}

const ACTION_TEXT: Record<string, string> = {
  create: "Task created", import: "Imported from calendar", assign: "Assigned", reassign: "Re-assigned", start: "Started working",
  submit: "Task done — submitted", auto: "Sent for first approval", approve: "Approved", reject: "Rejected", send_to_client: "Sent to client",
  client_approve: "Client approved", client_changes: "Client requested changes", posted: "Posted"
};

function Timeline({ task, events }: { task: TaskDetail; events: TaskEvent[] }) {
  const rows = events.filter((e) => e.action !== "edit" && e.action !== "upload");
  const currentIdx = PIPELINE.indexOf(task.stage === "changes_requested" ? "working" : task.stage);
  const upcoming = task.stage === "posted" ? [] : PIPELINE.slice(currentIdx + 1).filter((s) => s !== "done");
  const first = rows[0]?.at;
  const total = first ? minutesBetween(first, task.stage === "posted" ? rows[rows.length - 1].at : new Date()) : 0;
  return (
    <Section title="Pipeline & timeline" right={first ? <span className="cc-muted cc-small">Total so far: {duration(total)}</span> : null}>
      <ol className="tm-timeline">
        {rows.map((e, i) => {
          const last = i === rows.length - 1;
          const rejected = e.action === "reject" || e.action === "client_changes";
          const round = rejected ? e.round - 1 : e.round; // sending back is saved with the next round's number
          const spent = i > 0 ? minutesBetween(rows[i - 1].at, e.at) : 0;
          // An approval is named after the step that was approved, not the one that comes next
          const approved = e.action === "approve" || e.action === "send_to_client" ? STAGE[e.fromStage as keyof typeof STAGE]?.label : "";
          const stageName = e.toStage ? STAGE[(e.toStage === "client_approval" && e.action === "client_approve" ? "ready" : e.toStage) as keyof typeof STAGE]?.label : "";
          return (
            <li key={e.id} className={`tm-tl ${rejected ? "reject" : last && task.stage !== "posted" ? "current" : "done"}`}>
              <span className="tm-dot">{rejected ? "✕" : last && task.stage !== "posted" ? "•" : "✓"}</span>
              <div className="tm-tl-text">
                <b>{approved ? `${approved} done${e.action === "send_to_client" ? " · Sent to client" : ""}` : ACTION_TEXT[e.action] ?? e.action}{!approved && stageName && !rejected && e.action !== "auto" ? ` · ${stageName}` : ""}</b>
                <p>{e.actor ? e.actor.name : e.action === "auto" ? [task.createdBy?.name, "Admin"].filter(Boolean).join(" / ") : "System"}{round > 1 ? ` · Round ${round}` : ""}{e.assignees.length && (e.action === "assign" || e.action === "reassign") ? ` → ${e.assignees.join(", ")}` : ""}</p>
                {e.note && <div className={rejected ? "tm-note-bad" : "tm-note"}>{e.note}</div>}
                {last && task.stage !== "posted" && <p className="tm-since">since {fmtDateTime(e.at)} · {duration(minutesBetween(e.at))} waiting</p>}
              </div>
              <div className="tm-tl-time"><b>{fmtDateTime(e.at)}</b>{i > 0 && <span>{duration(spent)}</span>}</div>
            </li>
          );
        })}
        {upcoming.map((s, i) => (
          <li key={s} className="tm-tl todo">
            <span className="tm-dot">{currentIdx + i + 2}</span>
            <div className="tm-tl-text"><b>{STAGE[s].label}</b></div>
            <div className="tm-tl-time">—</div>
          </li>
        ))}
      </ol>
    </Section>
  );
}

function TimeLogs({ time }: { time: TimePayload }) {
  if (!time.entries.length) return <Section title="Time logs"><span className="cc-faint">No time logged yet. Assignees can start a timer above.</span></Section>;
  return (
    <Section title="Time logs" count={time.entries.length}>
      <div className="cc-table-wrap" tabIndex={0} role="region" aria-label="Time logs">
        <table className="tm-tlog">
          <thead><tr><th>Person</th><th>When</th><th className="tm-hide-sm">Note</th><th className="cc-num">Duration</th></tr></thead>
          <tbody>
            {time.entries.map((e) => (
              <tr key={e.id}>
                <td><span className="tm-person-cell"><Avatar u={e.user} size={22} />{e.user.name}</span></td>
                <td>{fmtDateTime(e.startedAt)}{e.endedAt ? "" : " · running"}</td>
                <td className="tm-hide-sm">{e.note || (e.manual ? "Manual entry" : "")}</td>
                <td className="cc-num">{e.endedAt ? duration(e.minutes) : "…"}</td>
              </tr>
            ))}
          </tbody>
          <tfoot><tr><td colSpan={3}>Total{time.estimateMinutes ? ` (estimate ${duration(time.estimateMinutes)})` : ""}</td><td className="cc-num">{duration(time.totalMinutes)}</td></tr></tfoot>
        </table>
      </div>
    </Section>
  );
}

