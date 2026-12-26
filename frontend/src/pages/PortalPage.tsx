import { useState } from "react";
import { useMe } from "../auth/AuthContext";
import { Icon } from "../components/Icon";
import { toast } from "../components/Toast";
import { Empty, ErrorBox, PlatformBadge, Skeleton, StagePill } from "../components/ui";
import { Header, useShell } from "../layout/AppShell";
import { api } from "../lib/api";
import { PLATFORM, typeLabel } from "../lib/constants";
import { domain, fmtDateTime, safeUrl } from "../lib/format";
import { refreshAll } from "../lib/http";
import { useData } from "../lib/useData";
import type { TaskDetail } from "../lib/types";

/** Client portal → To review. Only creatives the Admin sent; no internal data. */
export default function PortalPage() {
  const me = useMe();
  const [all, setAll] = useState(false);
  const { data, error, reload } = useData(() => api.portal(all), [all]);
  return (
    <>
      <Header crumb={me.clientName} title={all ? "All shared creatives" : "To review"} />
      <div className="cc-content">
        <div className="cc-segmented pt-switch" role="group" aria-label="Show">
          <button aria-pressed={!all} onClick={() => setAll(false)}>Waiting for me</button>
          <button aria-pressed={all} onClick={() => setAll(true)}>Everything shared</button>
        </div>
        {error && <ErrorBox message={error} onRetry={reload} />}
        {!data && !error && <Skeleton rows={4} />}
        {data && !data.length && <Empty title={all ? "Nothing shared yet" : "Nothing waiting for your review 🎉"}>New creatives from your agency will appear here.</Empty>}
        <div className="pt-grid">{data && [...data].sort((a, b) => (b.postAt || b.date).localeCompare(a.postAt || a.date) || b.id - a.id).map((t) => <ReviewCard key={t.id} t={t} />)}</div>
      </div>
    </>
  );
}

function ReviewCard({ t }: { t: TaskDetail }) {
  const shell = useShell();
  const [mode, setMode] = useState<"idle" | "changes">("idle");
  const [note, setNote] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const d = t.deliverables[0];
  const img = d?.files.find((f) => f.kind === "image");
  const video = d?.files.find((f) => f.kind === "video");
  const waiting = t.stage === "client_approval" && !t.clientApproved;

  async function decide(decision: "approve" | "changes") {
    if (decision === "changes" && !note.trim()) { toast("Please tell the team what to change.", "error"); return; }
    setBusy(true);
    try {
      await api.portalDecide(t.id, decision, note, file);
      toast(decision === "approve" ? "Approved — thank you!" : "Your feedback was sent to the team.");
      refreshAll();
    } catch (e) { toast((e as Error).message, "error"); setBusy(false); }
  }

  return (
    <article className="cc-card pt-card">
      <div className="pt-media">
        {img ? <img src={img.url} alt={`Creative: ${t.title}`} /> : video ? <video src={video.url} controls preload="metadata" /> : (
          <div className="pt-placeholder"><PlatformBadge p={t.platform} size="md" /><span>{typeLabel(t.contentType)}</span></div>
        )}
      </div>
      <div className="pt-body">
        <div className="pt-meta"><PlatformBadge p={t.platform} />{PLATFORM[t.platform].name} · {typeLabel(t.contentType)}<StagePill task={t} role="client" /></div>
        <h3><button className="cc-link-btn pt-title" onClick={() => shell.openTask(t.id)}>{t.title}</button></h3>
        <p className="cc-muted cc-small"><Icon name="today" size={14} /> Goes live {fmtDateTime(t.postAt)}</p>
        {d && d.links.length > 0 && <div className="pt-links">{d.links.map((l) => safeUrl(l) && <a key={l} className="cc-tag" href={l} target="_blank" rel="noopener noreferrer"><Icon name="link" size={12} />{domain(l)}</a>)}</div>}
        {t.caption && <div className="pt-caption"><b>Caption</b><p className="tm-pre">{t.caption}</p></div>}
        {waiting && mode === "idle" && (
          <div className="pt-actions">
            <button className="cc-btn cc-btn-danger" onClick={() => setMode("changes")}>Request changes</button>
            <button className="cc-btn cc-btn-success" disabled={busy} onClick={() => decide("approve")}>Approve</button>
          </div>
        )}
        {waiting && mode === "changes" && (
          <div className="pt-changes">
            <label className="cc-field">What would you like changed?<textarea className="cc-input" rows={3} value={note} autoFocus onChange={(e) => setNote(e.target.value)} /></label>
            <label className="cc-btn cc-btn-sm"><Icon name="clip" size={14} />{file ? file.name : "Attach a reference (optional)"}<input type="file" hidden accept="image/*,.pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></label>
            <div className="pt-actions"><button className="cc-btn" onClick={() => setMode("idle")}>Cancel</button><button className="cc-btn cc-btn-danger-solid" disabled={busy || !note.trim()} onClick={() => decide("changes")}>Send feedback</button></div>
          </div>
        )}
        {t.feedback.length > 0 && <p className="cc-small cc-muted">Your last note: “{t.feedback[t.feedback.length - 1].body || "Approved"}”</p>}
      </div>
    </article>
  );
}
