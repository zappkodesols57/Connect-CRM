import { useEffect, useState, useTransition } from "react";
import { useAuth } from "../auth/AuthContext";
import { MessageItem } from "../components/Chat";
import { useToast } from "../components/Toast";
import { EmptyState } from "../components/ui";
import { useApi } from "../hooks/useApi";
import { api } from "../lib/api";
import { PLATFORM_LABEL } from "../lib/constants";
import { formatDate, formatDateTime } from "../lib/format";
import type { Review } from "../types";

const BADGE: Record<Review["status"], [string, string]> = {
  pending: ["Pending", "st-tl"],
  approved: ["Approved", "st-approved"],
  changes: ["Changes sent", "st-changes"]
};

export default function PortalPage() {
  const { user, logout } = useAuth();
  const toast = useToast();
  const reviews = useApi(() => api.reviews(), []);
  const [selected, setSelected] = useState<number | null>(null);
  const [suggesting, setSuggesting] = useState(false);
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, startTransition] = useTransition();

  const list = reviews.data ?? [];
  useEffect(() => {
    if (list.length && !list.some((r) => r.id === selected)) setSelected(list.find((r) => r.status === "pending")?.id ?? list[0].id);
  }, [list, selected]);

  const r = list.find((x) => x.id === selected);
  const clientName = user?.roleLabel.replace(/^Client · /, "") ?? "";
  const pending = list.filter((x) => x.status === "pending").length;

  function approve() {
    if (!r) return;
    startTransition(async () => {
      try { await api.review(r.id, "approve"); toast("Thanks! Creative approved."); await reviews.reload(); }
      catch { toast("Couldn’t approve — please refresh"); }
    });
  }

  function sendSuggestion() {
    if (!r || !text.trim()) { toast("Write your suggestion first"); return; }
    startTransition(async () => {
      try {
        if (file) await api.sendMessage(r.id, { thread: "client", text: "Reference attached", files: [file] });
        await api.review(r.id, "reject", text.trim()); // server saves it in the client thread
        setText(""); setFile(null); setSuggesting(false);
        toast("Suggestion sent to the agency");
        await reviews.reload();
      } catch {
        toast("Couldn’t send — please try again");
      }
    });
  }

  return (
    <div className="client-portal">
      <title>Content approvals · connectCRM</title>
      <header className="portal-head">
        <div className="row" style={{ gap: 12, flexWrap: "nowrap" }}>
          <span className="client-logo" style={{ width: 40, height: 40, fontSize: 15 }}>{clientName.split(/\s+/).map((w) => w[0]).join("").slice(0, 2)}</span>
          <div><b style={{ fontFamily: "var(--font-display)" }}>{clientName}</b><div className="small" style={{ color: "#57534E" }}>Content approvals · connectCRM</div></div>
        </div>
        <nav className="portal-nav" aria-label="Client portal">
          <a href="#review" className="is-active" aria-current="page">To review <span className="badge btn-accent" style={{ padding: "1px 7px", marginLeft: 4 }}>{pending}</span></a>
          <a href="#calendar">Calendar</a><a href="#reports">Posted &amp; reports</a>
          <a href="/login" onClick={(e) => { e.preventDefault(); logout(); }}>Sign out</a>
        </nav>
      </header>

      <div className="portal-wrap" id="review">
        <aside className="stack" style={{ gap: 8 }}>
          <span className="eyebrow" style={{ paddingLeft: 4 }}>Ready for your review</span>
          <div className="review-list">
            {list.length ? list.map((x) => (
              <button key={x.id} className="review-item" aria-current={x.id === selected} onClick={() => { setSelected(x.id); setSuggesting(false); }}>
                <span className="queue-thumb" style={{ background: x.thumb, width: 46, height: 56 }} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <b style={{ display: "block", fontSize: 14, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{x.title}</b>
                  <span className="small muted">{PLATFORM_LABEL[x.platform]} {x.format} · {formatDate(x.postAt)}</span>
                </span>
                <span className={`badge ${BADGE[x.status][1]}`}>{BADGE[x.status][0]}</span>
              </button>
            )) : <EmptyState>{reviews.loading ? "Loading…" : "Nothing to review right now."}</EmptyState>}
          </div>
        </aside>

        {r && (
          <main className="review-detail">
            <div id="reviewPreview" style={{ background: r.thumb, aspectRatio: r.ratio, borderRadius: 18, color: "#FDE7C9", display: "flex", flexDirection: "column", justifyContent: "flex-end", padding: 24, gap: 8, maxHeight: 640 }}>
              <span className="eyebrow" style={{ color: "#FDE7C9", opacity: 0.8 }}>{PLATFORM_LABEL[r.platform]} {r.format}</span>
              <b style={{ font: "700 28px/1.1 var(--font-display)" }}>{r.title}</b>
            </div>
            <div className="stack">
              <div><span className="small" style={{ color: "#57534E" }}>Scheduled for {formatDateTime(r.postAt)}</span><h1 style={{ marginTop: 4 }}>{r.title}</h1></div>
              <div className="caption-box" style={{ background: "#fff", borderColor: "#E7E5E4", whiteSpace: "pre-line" }}>{r.caption}</div>

              {r.status === "pending" ? (
                <div className="row">
                  <button className="btn btn-success" style={{ flex: 1, minHeight: 48 }} disabled={busy} onClick={approve}>Approve creative</button>
                  <button className="btn" style={{ flex: 1, minHeight: 48 }} onClick={() => setSuggesting((s) => !s)}>Suggest changes</button>
                </div>
              ) : (
                <div className="alert" style={{ background: "var(--success-bg)", color: "var(--success)", fontWeight: 600 }}>
                  {r.status === "approved" ? "Approved — the agency will post it as scheduled." : "Suggestion sent — the agency will share a revised version."}
                </div>
              )}

              {suggesting && (
                <div className="card" style={{ borderColor: "#E7E5E4" }}>
                  <label className="field">Your suggestion for the agency
                    <textarea value={text} onChange={(e) => setText(e.target.value)} autoFocus placeholder="e.g. Please mention the ₹199 combo price on the last frame" />
                  </label>
                  <div className="row">
                    <label className="btn btn-sm" style={{ cursor: "pointer" }}>{file ? file.name : "Attach image / PDF"}
                      <input type="file" className="sr-only" accept="image/*,.pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
                    </label>
                    <span className="spacer" />
                    <button className="btn btn-accent" disabled={busy} onClick={sendSuggestion}>Send suggestion</button>
                  </div>
                </div>
              )}

              <div className="stack" style={{ gap: 12 }}>
                <b style={{ fontSize: 14 }}>Suggestions on this creative</b>
                <div className="stack" style={{ gap: 14 }}>
                  {r.thread.length ? r.thread.map((m) => <MessageItem key={m.id} m={m} />) : <p className="small muted">No suggestions yet.</p>}
                </div>
                <span className="small" style={{ color: "#78716C" }}>Only final creatives approved by the agency appear here.</span>
              </div>
            </div>
          </main>
        )}
      </div>
    </div>
  );
}
