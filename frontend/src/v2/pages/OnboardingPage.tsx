import { useActionState, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { apiFetch } from "../../api/http";
import { ConfirmModal } from "../components/ConfirmModal";
import { useToast } from "../components/Toast";
import { PlatformTag } from "../components/ui";
import { api } from "../lib/api";
import { ApiError } from "../lib/http";
import type { ClientSummary, Platform } from "../types";

interface Row { platform: Platform; format: string; label: string; count: number }

const PLATFORM_ROWS: { platform: Platform; name: string; rows: [string, string, number][] }[] = [
  { platform: "ig", name: "Instagram", rows: [["post", "Posts / carousels", 8], ["story", "Stories", 10], ["reel", "Reels", 6]] },
  { platform: "fb", name: "Facebook", rows: [["post", "Posts", 4], ["reel", "Reels (cross-post)", 0]] },
  { platform: "yt", name: "YouTube", rows: [["video", "Long videos", 1], ["short", "Shorts", 1]] },
  { platform: "gb", name: "Google Business Profile", rows: [["post", "Posts / offers", 4]] },
  { platform: "wb", name: "Website", rows: [["blog", "Blogs", 2], ["banner", "Banners", 0]] }
];

const TONES = ["Warm", "Playful", "Premium", "Formal", "Local"];

export default function OnboardingPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const [logo, setLogo] = useState<string | null>(null);
  const [tone, setTone] = useState<Set<string>>(new Set(["Warm", "Local"]));
  const [colors, setColors] = useState<string[]>([]);
  const [draftColor, setDraftColor] = useState("#4F46E5");
  const [guidelineFiles, setGuidelineFiles] = useState<File[]>([]);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [rows, setRows] = useState<Row[]>(PLATFORM_ROWS.flatMap((p) => p.rows.map(([format, label, count]) => ({ platform: p.platform, format, label, count }))));
  const [clients, setClients] = useState<ClientSummary[]>([]);
  const [selectedClient, setSelectedClient] = useState<ClientSummary | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ClientSummary | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [importingId, setImportingId] = useState<number | null>(null);
  const total = rows.reduce((s, r) => s + r.count, 0);

  const loadClients = () => {
    api.clients().then((r) => setClients(Array.isArray(r) ? r : [])).catch(() => setClients([]));
  };
  useEffect(() => { loadClients(); }, []);

  const handleDeleteClient = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await apiFetch(`/api/crm/clients/${deleteTarget.id}/`, { method: "DELETE" });
      if (res.ok) {
        toast("Client deleted successfully.");
        if (selectedClient?.id === deleteTarget.id) setSelectedClient(null);
        setDeleteTarget(null);
        loadClients();
      } else {
        toast("Could not delete client.");
      }
    } catch {
      toast("Unable to reach server.");
    } finally {
      setDeleting(false);
    }
  };

  const handleImportHistory = async (clientId: number, file: File) => {
    setImportingId(clientId);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("client", String(clientId));
      const res = await apiFetch("/api/content/calendars/import/", { method: "POST", body: fd });
      if (res.ok) {
        toast("History calendar imported successfully!");
      } else {
        toast("Could not import calendar file. Please check the format.");
      }
    } catch {
      toast("Unable to reach server.");
    } finally {
      setImportingId(null);
    }
  };

  // React 19 form action: FormData has every named field + logo + guideline files
  const [error, save, saving] = useActionState(async (_prev: string | null, fd: FormData) => {
    const rawName = String(fd.get("name") || "").trim();
    if (!fd.get("slug")) {
      const slug = rawName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || `client-${Date.now()}`;
      fd.set("slug", slug);
    }
    fd.set("deliverables", JSON.stringify(rows.filter((r) => r.count > 0).map(({ platform, format, count }) => ({ platform, format, count }))));
    fd.set("tone", JSON.stringify([...tone]));
    fd.set("brand_colors", JSON.stringify(colors));
    fd.delete("guidelines");
    guidelineFiles.forEach((f) => fd.append("guidelines", f));
    try {
      const client = await api.createClient(fd);
      toast("Client saved — calendar ready");
      navigate(`/calendar?client=${client.id}`);
      return null;
    } catch (e) {
      const data = e instanceof ApiError ? (e.data as Record<string, string[]> | null) : null;
      return data ? `Please check: ${Object.keys(data).join(", ")}` : "Couldn’t save the client.";
    }
  }, null);

  const setCount = (i: number, v: string) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, count: Math.max(0, parseInt(v, 10) || 0) } : r)));

  return (
    <main className="content">
      <title>Client onboarding · connectCRM</title>
      <div className="page-head"><div><h1 style={{ marginTop: 6 }}>New client onboarding</h1></div></div>
      <div className="wizard">
        <div className="stack" style={{ gap: 14 }}>
          <section className="card" style={{ padding: 14, gap: 8 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <strong style={{ fontSize: 13.5 }}>Clients ({clients.length})</strong>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setSelectedClient(null)}
              >
                + New
              </button>
            </div>
            <div className="stack" style={{ gap: 6, maxHeight: 260, overflowY: "auto" }}>
              {clients.length === 0 ? (
                <span className="small muted">No clients yet.</span>
              ) : (
                clients.map((c) => {
                  const active = selectedClient?.id === c.id;
                  return (
                    <div
                      key={c.id}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 6,
                        padding: "6px 8px",
                        borderRadius: 8,
                        background: active ? "var(--primary-50)" : "var(--gray-50)",
                        border: `1px solid ${active ? "var(--primary-300)" : "transparent"}`,
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedClient(c)}
                        style={{ border: 0, background: "none", textAlign: "left", fontWeight: 600, fontSize: 13, cursor: "pointer", flex: 1, color: "var(--ink)" }}
                      >
                        {c.name}
                      </button>
                      <label
                        title="Import history calendar (.xlsx, .csv)"
                        style={{ fontSize: 11.5, fontWeight: 600, color: "#4F46E5", cursor: "pointer", padding: "2px 6px", borderRadius: 6, background: "#EEF2FF" }}
                      >
                        {importingId === c.id ? "…" : "Import"}
                        <input
                          type="file"
                          accept=".xlsx,.xls,.csv"
                          style={{ display: "none" }}
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleImportHistory(c.id, f);
                          }}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(c)}
                        aria-label={`Delete ${c.name}`}
                        title="Delete client"
                        style={{ border: 0, background: "none", color: "#B42318", cursor: "pointer", fontSize: 14, fontWeight: 700 }}
                      >
                        ×
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>

        <form key={selectedClient?.id ?? "new"} className="stack" style={{ gap: 18 }} action={save}>
          {error && <div className="alert alert-danger" role="alert">{error}</div>}

          <section className="card" id="s-business">
            <h2>Business details</h2>
            <div className="row" style={{ alignItems: "flex-start", gap: 20 }}>
              <label className="logo-drop" style={{ cursor: "pointer" }}>
                {logo ? <img src={logo} alt="Client logo preview" /> : <span>Upload<br />client logo</span>}
                <input type="file" name="logo" accept="image/*" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; setLogo(f ? URL.createObjectURL(f) : null); }} />
              </label>
              <div className="form-grid" style={{ flex: "1 1 400px" }}>
                <label className="field">Client / brand name<input name="name" required placeholder="e.g. Brew Haven Café" /></label>
                <label className="field">Industry<select name="industry">{["Food & Beverage", "Healthcare", "Real estate", "Education", "Retail / E-commerce", "Other"].map((o) => <option key={o}>{o}</option>)}</select></label>
                <label className="field">Website<input name="website" type="url" placeholder="https://" /></label>
                <label className="field">Primary contact<input name="contact_name" /></label>
                <label className="field">Contact email<input name="contact_email" type="email" /></label>
                <label className="field">Contract period<input name="contract_period" placeholder="Dec 2026 – Nov 2027" /></label>
              </div>
            </div>
            <label className="field">About the client<textarea name="about" /></label>
          </section>

          <section className="card" id="s-audience">
            <h2>Audience &amp; goals</h2>
            <div className="form-grid">
              <label className="field">Target audience<textarea name="audience" placeholder="Who are we talking to? Age, city, interests…" /></label>
              <label className="field">Monthly goals<textarea name="goals" placeholder="e.g. +8% followers, more Google reviews" /></label>
            </div>
            <div className="row tone" role="group" aria-label="Tone of voice" style={{ gap: 8 }}>
              <span className="small" style={{ fontWeight: 500, color: "var(--gray-700)" }}>Tone of voice</span>
              {TONES.map((t) => (
                <button key={t} type="button" className="chip" aria-pressed={tone.has(t)}
                  onClick={() => setTone((s) => { const n = new Set(s); n.has(t) ? n.delete(t) : n.add(t); return n; })}>{t}</button>
              ))}
            </div>
          </section>

          <section className="card" id="s-deliverables" style={{ borderColor: "var(--primary-300)", boxShadow: "0 0 0 4px var(--primary-50)" }}>
            <div className="card-head"><h2>Monthly deliverables</h2><span className="small" style={{ color: "var(--gray-600)" }}>Total per month: <b style={{ color: "var(--ink)" }}>{total}</b> creatives</span></div>
            <div className="platform-grid">
              {PLATFORM_ROWS.map((p) => (
                <div className="platform-card" key={p.platform}>
                  <div className="row" style={{ gap: 8 }}><PlatformTag platform={p.platform} /><b>{p.name}</b></div>
                  {rows.map((r, i) => r.platform === p.platform && (
                    <div className="qty" key={`${r.platform}-${r.format}`}>
                      <label htmlFor={`q-${i}`}>{r.label}</label>
                      <input id={`q-${i}`} type="number" min={0} inputMode="numeric" value={r.count} onChange={(e) => setCount(i, e.target.value)} />
                    </div>
                  ))}
                </div>
              ))}
            </div>
            <div className="form-grid">
              <label className="field">Preferred posting days<input name="posting_days" placeholder="Mon, Wed, Fri" /></label>
              <label className="field">Preferred posting time<input name="posting_time" type="time" defaultValue="18:30" /></label>
              <label className="field">Client approval needed<select name="approval_rule"><option value="all">Yes — every creative</option><option value="video">Only reels &amp; videos</option><option value="none">No</option></select></label>
            </div>
          </section>

          <section className="card" id="s-brand">
            <h2>Brand guidelines &amp; specifications</h2>
            <div className="form-grid">
              <div className="field"><span>Brand colours</span>
                <div className="swatches">
                  {colors.map((c, idx) => (
                    <div key={`${c}-${idx}`} style={{ position: "relative", display: "inline-flex" }}>
                      <label
                        className="swatch"
                        style={{ background: c, position: "relative", cursor: "pointer" }}
                        title={`Edit ${c}`}
                      >
                        <input
                          type="color"
                          value={c}
                          onChange={(e) => {
                            const val = e.target.value;
                            setColors((cs) => cs.map((x, i) => (i === idx ? val : x)));
                          }}
                          style={{ position: "absolute", inset: 0, opacity: 0, width: "100%", height: "100%", cursor: "pointer" }}
                        />
                      </label>
                      <button
                        type="button"
                        aria-label={`Remove ${c}`}
                        onClick={() => setColors((cs) => cs.filter((_, i) => i !== idx))}
                        style={{
                          position: "absolute",
                          top: -6,
                          right: -6,
                          width: 16,
                          height: 16,
                          borderRadius: 999,
                          border: "1px solid #D0D5DD",
                          background: "#fff",
                          color: "#B42318",
                          fontSize: 11,
                          lineHeight: "14px",
                          fontWeight: 700,
                          cursor: "pointer",
                          padding: 0,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                  <label className="chip" style={{ cursor: "pointer", position: "relative" }}>
                    + Add
                    <input
                      type="color"
                      value={draftColor}
                      onChange={(e) => setDraftColor(e.target.value)}
                      onBlur={(e) => {
                        const val = e.target.value;
                        setColors((cs) => (cs.includes(val) ? cs : [...cs, val]));
                      }}
                      style={{ position: "absolute", inset: 0, opacity: 0, width: "100%", height: "100%", cursor: "pointer" }}
                    />
                  </label>
                </div>
              </div>
              <label className="field">Fonts<input name="fonts" placeholder="Headings, body" /></label>
              <label className="field">Do’s<textarea name="dos" /></label>
              <label className="field">Don’ts<textarea name="donts" /></label>
            </div>
            <div className="field">
              <span>Brand guidelines</span>
              <div
                style={{
                  position: "relative",
                  border: "1px solid var(--gray-300)",
                  borderRadius: 12,
                  background: "#fff",
                  padding: "10px 12px 44px",
                }}
              >
                <textarea
                  name="brand_guidelines_text"
                  rows={4}
                  placeholder="Write brand voice, visual style, or client-specific guidelines..."
                  style={{
                    width: "100%",
                    border: 0,
                    outline: "none",
                    resize: "vertical",
                    padding: 0,
                    background: "transparent",
                    fontSize: 14,
                  }}
                />

                {/* Attached files inside the box */}
                {guidelineFiles.length > 0 && (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
                    {guidelineFiles.map((f, idx) => {
                      const sizeStr = f.size >= 1024 * 1024
                        ? `${(f.size / (1024 * 1024)).toFixed(2)} MB`
                        : f.size >= 1024
                        ? `${Math.round(f.size / 1024)} KB`
                        : `${f.size} B`;
                      return (
                        <span
                          key={`${f.name}-${idx}`}
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 6,
                            padding: "4px 10px",
                            borderRadius: 999,
                            background: "var(--gray-100)",
                            border: "1px solid var(--gray-200)",
                            fontSize: 12,
                            fontWeight: 500,
                          }}
                        >
                          {f.name} <span className="muted">({sizeStr})</span>
                          <button
                            type="button"
                            onClick={() => setGuidelineFiles((prev) => prev.filter((_, i) => i !== idx))}
                            aria-label={`Remove ${f.name}`}
                            style={{ border: 0, background: "none", color: "#B42318", fontWeight: 700, cursor: "pointer", padding: 0 }}
                          >
                            ×
                          </button>
                        </span>
                      );
                    })}
                  </div>
                )}

                {/* Bottom-left + Attach button & popover */}
                <div style={{ position: "absolute", left: 10, bottom: 8 }}>
                  <button
                    type="button"
                    onClick={() => setAttachMenuOpen((o) => !o)}
                    aria-label="Attach images or documents"
                    title="Attach images or documents"
                    style={{
                      width: 30,
                      height: 30,
                      borderRadius: 999,
                      border: "1px solid var(--gray-300)",
                      background: "var(--gray-50)",
                      color: "var(--ink)",
                      fontSize: 18,
                      lineHeight: 1,
                      fontWeight: 600,
                      cursor: "pointer",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    +
                  </button>

                  {attachMenuOpen && (
                    <div
                      style={{
                        position: "absolute",
                        left: 0,
                        bottom: 36,
                        background: "#fff",
                        border: "1px solid var(--gray-200)",
                        borderRadius: 10,
                        boxShadow: "0 8px 24px rgba(16, 24, 40, 0.12)",
                        padding: 6,
                        minWidth: 160,
                        zIndex: 20,
                        display: "flex",
                        flexDirection: "column",
                        gap: 4,
                      }}
                    >
                      <label
                        style={{ padding: "8px 10px", borderRadius: 8, fontSize: 13, fontWeight: 500, cursor: "pointer", display: "block" }}
                      >
                        Images (all types)
                        <input
                          type="file"
                          multiple
                          accept="image/*"
                          style={{ display: "none" }}
                          onChange={(e) => {
                            const picked = Array.from(e.target.files ?? []);
                            if (picked.length > 0) setGuidelineFiles((prev) => [...prev, ...picked]);
                            e.target.value = "";
                            setAttachMenuOpen(false);
                          }}
                        />
                      </label>
                      <label
                        style={{ padding: "8px 10px", borderRadius: 8, fontSize: 13, fontWeight: 500, cursor: "pointer", display: "block" }}
                      >
                        Documents (PDF, Word, TXT)
                        <input
                          type="file"
                          multiple
                          accept=".pdf,.doc,.docx,.txt"
                          style={{ display: "none" }}
                          onChange={(e) => {
                            const picked = Array.from(e.target.files ?? []);
                            if (picked.length > 0) setGuidelineFiles((prev) => [...prev, ...picked]);
                            e.target.value = "";
                            setAttachMenuOpen(false);
                          }}
                        />
                      </label>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </section>

          <section className="card" id="s-team">
            <h2>Team &amp; client access</h2>
            <div className="form-grid">
              <label className="field">Team Lead (username)<input name="team_lead" placeholder="riya.sharma" /></label>
              <label className="field">Team members (usernames, comma separated)<input name="members" placeholder="aman.verma, neha.kapoor" /></label>
              <label className="field">Approving manager (username)<input name="manager" placeholder="manish.jain" /></label>
              <label className="field">Client portal login (email)<input name="portal_email" type="email" /></label>
            </div>
          </section>

          <div className="form-actions">
            <button type="button" className="btn" onClick={() => toast("Drafts: connect to your API")}>Save draft</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? "Saving…" : "Save & generate calendar"}</button>
          </div>
        </form>
      </div>
      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete client?"
        message={`Are you sure you want to delete "${deleteTarget?.name ?? ""}"? This action cannot be undone.`}
        confirmLabel="Delete"
        danger
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDeleteClient}
      />
    </main>
  );
}
