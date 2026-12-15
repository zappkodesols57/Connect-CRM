import { useEffect, useState, useTransition } from "react";
import { Link, useParams } from "react-router";
import { useAuth } from "../auth/AuthContext";
import { ChatThread } from "../components/Chat";
import { useToast } from "../components/Toast";
import { Icon } from "../components/ui";
import { useApi } from "../hooks/useApi";
import { api } from "../lib/api";
import { PLATFORM_LABEL } from "../lib/constants";
import { formatDate, formatDateTime, safeUrl } from "../lib/format";
import type { ReviewAction, Status, Thread } from "../types";

const STAGES: { name: string; reached: Status[] }[] = [
  { name: "Created", reached: ["draft", "progress", "changes", "tl", "admin", "client", "approved", "posted"] },
  { name: "In production", reached: ["progress", "changes", "tl", "admin", "client", "approved", "posted"] },
  { name: "Team Lead review", reached: ["tl", "admin", "client", "approved", "posted"] },
  { name: "Admin / Manager", reached: ["admin", "client", "approved", "posted"] },
  { name: "Client review", reached: ["client", "approved", "posted"] },
  { name: "Scheduled", reached: ["approved", "posted"] },
  { name: "Posted", reached: ["posted"] }
];

const HEADLINE: Record<Status, string> = {
  draft: "Draft", progress: "In production", changes: "Changes requested", tl: "Awaiting Team Lead review",
  admin: "Awaiting Admin review", client: "Waiting for client", approved: "Approved · scheduled", posted: "Posted"
};

type Tab = "brief" | "specs" | "pins" | "activity";

export default function CreativePage() {
  const id = Number(useParams().id);
  const { user } = useAuth();
  const toast = useToast();
  const creative = useApi(() => api.creative(id), [id]);
  const [thread, setThread] = useState<Thread>("team");
  const messages = useApi(() => api.messages(id, thread), [id, thread]);
  const [tab, setTab] = useState<Tab>("brief");
  const [version, setVersion] = useState<number | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [chatOpen, setChatOpen] = useState(false);
  const [busy, startTransition] = useTransition();

  const c = creative.data;
  useEffect(() => { if (c && !c.threads.includes(thread)) setThread(c.threads[0]); }, [c, thread]);
  useEffect(() => { document.body.classList.toggle("chat-open", chatOpen); return () => document.body.classList.remove("chat-open"); }, [chatOpen]);

  if (creative.error) return <main className="content"><h1>Creative not found</h1><Link to="/calendar">← Back to calendar</Link></main>;
  if (!c || !user) return <div className="page-loading" role="status">Loading…</div>;

  const latest = c.versions[c.versions.length - 1]?.number ?? 1;
  const shown = c.versions.find((v) => v.number === (version ?? latest));
  let currentIdx = 0;
  STAGES.forEach((s, i) => { if (s.reached.includes(c.status)) currentIdx = i; });
  if (c.status === "posted") currentIdx = STAGES.length;
  const can = new Set(c.allowedActions);

  function act(action: ReviewAction, comment = "") {
    startTransition(async () => {
      try {
        creative.setData(await api.review(id, action, comment));
        await messages.reload();
        setRejecting(false); setReason("");
        toast(action === "reject" ? "Sent back with your changes" : action === "submit" ? "Submitted for review" : "Approved and moved to the next step");
      } catch {
        toast("That action isn’t allowed right now");
      }
    });
  }

  async function uploadVersion(file: File) {
    try { creative.setData(await api.uploadVersion(id, file)); setVersion(null); toast("New version uploaded"); }
    catch { toast("Upload failed"); }
  }

  const media = shown?.url
    ? /\.(mp4|mov|webm)$/i.test(shown.url)
      ? <video src={safeUrl(shown.url)} controls playsInline style={{ width: "100%", height: "100%", objectFit: "cover", position: "absolute", inset: 0 }} />
      : <img src={safeUrl(shown.url)} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", position: "absolute", inset: 0 }} />
    : null;

  return (
    <div className="creative-page">
      <title>{`${c.title} · connectCRM`}</title>
      <main className="creative-main">
        <nav className="breadcrumb" aria-label="Breadcrumb">
          <Link to="/calendar">← Calendar</Link><span>/</span><Link to={`/calendar?client=${c.client.id}`}>{c.client.name}</Link><span>/</span>
          <span>{formatDate(c.postAt, { weekday: "short", day: "numeric", month: "short" })}</span>
        </nav>

        <div className="page-head" style={{ alignItems: "flex-start" }}>
          <div className="stack" style={{ gap: 8 }}>
            <div className="row" style={{ gap: 8 }}>
              <span className="badge" style={{ background: "#FDF2F8", color: "#9F1239" }}>{PLATFORM_LABEL[c.platform]} · {c.format}</span>
              <span className={`badge st-${c.status}`}>{HEADLINE[c.status]}</span>
              <span className="badge st-draft">Version {version ?? latest}</span>
            </div>
            <h1>{c.title}</h1>
            <p className="small" style={{ color: "var(--gray-600)" }}>
              {[...c.team.map((t) => `${t.role}: ${t.name}`), `Due ${formatDate(c.due)}`, `Posting ${formatDateTime(c.postAt)}`].join(" · ")}
            </p>
          </div>
          {can.size > 0 && (
            <div className="row action-bar">
              {can.has("submit") && <button className="btn btn-primary" disabled={busy} onClick={() => act("submit")}>Submit for review</button>}
              {can.has("reject") && <button className="btn btn-danger-outline" disabled={busy} onClick={() => setRejecting((r) => !r)}>Request changes</button>}
              {can.has("approve") && (
                <button className="btn btn-success" disabled={busy} onClick={() => act("approve")}>
                  {c.status === "tl" ? "Approve & send to Admin" : c.status === "admin" ? "Approve & send to client" : "Approve"}
                </button>
              )}
            </div>
          )}
        </div>

        <ol className="stepper" style={{ listStyle: "none", margin: 0 }} aria-label="Approval progress">
          {STAGES.map((s, i) => {
            const cls = i < currentIdx ? "done" : i === currentIdx ? "current" : "";
            return (
              <li key={s.name} className={`step ${cls}`} aria-current={cls === "current" ? "step" : undefined}>
                <span className="step-dot">{i < currentIdx ? "✓" : i + 1}</span><span><b>{s.name}</b></span>
              </li>
            );
          })}
        </ol>

        {rejecting && (
          <div className="change-box stack" style={{ gap: 10 }}>
            <label className="field" style={{ color: "var(--danger)", fontWeight: 600 }}>What needs to change? (sent to the editor as a change request)
              <textarea value={reason} onChange={(e) => setReason(e.target.value)} autoFocus placeholder="e.g. Make the “14 days to go” text bigger in the first 2 seconds" />
            </label>
            <div className="row" style={{ justifyContent: "flex-end", gap: 8 }}>
              <button className="btn btn-sm" type="button" onClick={() => setRejecting(false)}>Cancel</button>
              <button className="btn btn-sm" style={{ background: "var(--danger)", color: "#fff", borderColor: "var(--danger)" }} disabled={busy}
                onClick={() => (reason.trim() ? act("reject", reason.trim()) : toast("Add what needs to change"))}>Send back to editor</button>
            </div>
          </div>
        )}

        <div className="creative-body">
          <div className="stack" style={{ gap: 12 }}>
            <div className="media-preview">
              {media}
              <span className="eyebrow" style={{ color: "#FDE7C9", opacity: 0.75, position: "relative" }}>{c.client.name}</span>
              <div className="stack" style={{ gap: 8, position: "relative" }}><span className="headline">{c.title}</span></div>
              <div className="player" style={{ position: "relative" }}>
                <button aria-label="Play preview"><Icon name="play" /></button><div className="bar"><span /></div><span>v{version ?? latest}</span>
              </div>
            </div>
            <div className="versions" role="group" aria-label="Versions">
              {c.versions.map((v) => (
                <button key={v.number} aria-pressed={v.number === (version ?? latest)} onClick={() => setVersion(v.number)}>
                  v{v.number}{v.number === latest ? " · latest" : ""}
                </button>
              ))}
            </div>
            <label className="btn" style={{ borderStyle: "dashed", width: "100%", cursor: "pointer" }}>Upload new version
              <input type="file" className="sr-only" accept="image/*,video/*,.pdf" onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadVersion(f); e.target.value = ""; }} />
            </label>
          </div>

          <div className="card" style={{ paddingTop: 0 }}>
            <div className="tabs" role="tablist">
              {([["brief", "Brief & caption"], ["specs", "Specs"], ["pins", `Pinned comments (${c.pins.length})`], ["activity", "Activity"]] as [Tab, string][]).map(([k, label]) => (
                <button key={k} className="tab" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{label}</button>
              ))}
            </div>
            {tab === "brief" && (
              <div className="stack">
                <div className="stack" style={{ gap: 6 }}><span className="eyebrow">Brief</span><p style={{ fontSize: 14, lineHeight: 1.6, color: "var(--gray-700)" }}>{c.brief || "—"}</p></div>
                <div className="stack" style={{ gap: 6 }}><span className="eyebrow">Caption</span>
                  <div className="caption-box">{c.caption}<br /><span className="hashtags">{c.hashtags}</span></div></div>
              </div>
            )}
            {tab === "specs" && (
              <div className="spec-grid">
                <div><span>Format</span><b>{c.format} · {c.specs}</b></div>
                <div><span>CTA</span><b>{c.cta || "—"}</b></div>
                <div><span>Audio</span><b>{c.audio || "—"}</b></div>
              </div>
            )}
            {tab === "pins" && (
              <div className="stack" style={{ gap: 10 }}>
                {c.pins.length ? c.pins.map((p) => (
                  <div className="row small" key={p.n} style={{ alignItems: "flex-start", flexWrap: "nowrap" }}>
                    <span className="pin" style={{ position: "static", width: 22, height: 22, fontSize: 11, border: 0 }}>{p.n}</span><span><b>{p.author}:</b> {p.text}</span>
                  </div>
                )) : <p className="small muted">No pinned comments.</p>}
              </div>
            )}
            {tab === "activity" && (
              <div className="stack small" style={{ gap: 8, color: "var(--gray-600)" }}>
                {c.activity.map((a, i) => <span key={i}>{formatDateTime(a.at)} — {a.text}</span>)}
              </div>
            )}
          </div>
        </div>
      </main>

      <aside className="chat" id="chat" aria-label="Creative discussion">
        <div className="chat-head">
          <div className="row" style={{ justifyContent: "space-between" }}>
            <h2 style={{ fontSize: 17 }}>Discussion</h2>
            <button className="btn icon-btn chat-close" aria-label="Close chat" style={{ display: "none" }} onClick={() => setChatOpen(false)}>✕</button>
          </div>
          <div className="tabs" role="tablist">
            {c.threads.includes("team") && <button className="tab" role="tab" aria-selected={thread === "team"} onClick={() => setThread("team")}>Team chat · internal</button>}
            <button className="tab" role="tab" aria-selected={thread === "client"} onClick={() => setThread("client")}>Client suggestions</button>
          </div>
          <div className={`chat-note ${thread === "team" ? "internal" : "client"}`}>
            {thread === "team" ? "Internal only — clients never see this thread." : "Visible to the client. Keep it final and polished."}
          </div>
        </div>
        <ChatThread key={thread} thread={thread} user={user} messages={messages.data ?? []}
          onSend={async (msg) => { const saved = await api.sendMessage(id, msg); messages.setData((prev) => [...(prev ?? []), saved]); }}
          onError={toast} />
      </aside>
      <button className="btn btn-primary chat-fab" aria-controls="chat" onClick={() => setChatOpen(true)}>
        Chat · {(messages.data ?? []).filter((m) => !m.system).length}
      </button>
    </div>
  );
}
