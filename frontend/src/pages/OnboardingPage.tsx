import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { Header } from "../layout/AppShell";
import { Icon } from "../components/Icon";
import { api } from "../lib/api";
import { PLATFORM } from "../lib/constants";
import { ApiError } from "../lib/http";
import type { ClientFileRow, ContentType, DeliverableQuota, Platform, TeamUser, Weekday } from "../lib/types";

const STEPS = [
  "Business details",
  "Audience & goals",
  "Monthly deliverables",
  "Brand guidelines",
  "Team & client access",
  "Review & save",
];

const WEEKDAYS: { key: Weekday; label: string }[] = [
  { key: "mon", label: "Mon" }, { key: "tue", label: "Tue" }, { key: "wed", label: "Wed" },
  { key: "thu", label: "Thu" }, { key: "fri", label: "Fri" }, { key: "sat", label: "Sat" }, { key: "sun", label: "Sun" },
];

const TONE_SUGGESTIONS = ["Warm", "Playful", "Bold", "Minimal", "Educational", "Luxury", "Friendly", "Authoritative"];
const CLIENT_COLORS = ["#4F46E5", "#0E7490", "#9A3412", "#1E7E34", "#9F1239", "#3E4784", "#B54708", "#5925DC"];
const PLATFORM_LIST: { key: Platform; name: string }[] = (Object.keys(PLATFORM) as Platform[]).map((k) => ({ key: k, name: PLATFORM[k].name }));
const PLATFORM_TYPES: Record<Platform, ContentType[]> = {
  ig: ["post", "carousel", "story", "reel"],
  fb: ["post", "carousel", "reel", "story"],
  yt: ["video", "short"],
  gb: ["offer", "post"],
  wb: ["blog", "banner"],
};

export default function OnboardingPage() {
  const { id } = useParams();
  const editId = id ? Number(id) : null;
  const nav = useNavigate();

  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(!!editId);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [users, setUsers] = useState<TeamUser[]>([]);

  // Step 1
  const [name, setName] = useState("");
  const [color, setColor] = useState(CLIENT_COLORS[0]);
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [industry, setIndustry] = useState("");
  const [website, setWebsite] = useState("");
  const [locations, setLocations] = useState("");
  const [contactName, setContactName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [contractStart, setContractStart] = useState("");
  const [contractEnd, setContractEnd] = useState("");
  const [about, setAbout] = useState("");

  // Step 2
  const [audience, setAudience] = useState("");
  const [goals, setGoals] = useState("");
  const [tone, setTone] = useState<string[]>([]);
  const [toneInput, setToneInput] = useState("");

  // Step 3
  const [deliverables, setDeliverables] = useState<DeliverableQuota[]>([]);
  const [handles, setHandles] = useState<Partial<Record<Platform, string>>>({});
  const [postingDays, setPostingDays] = useState<Weekday[]>(["mon", "wed", "fri"]);
  const [postingTime, setPostingTime] = useState("18:30");
  const [approvalRule, setApprovalRule] = useState<"all" | "video" | "none">("all");

  // Step 4
  const [brandColors, setBrandColors] = useState<string[]>(["#4F46E5"]);
  const [colorInput, setColorInput] = useState("#111827");
  const [fonts, setFonts] = useState("");
  const [dos, setDos] = useState("");
  const [donts, setDonts] = useState("");
  const [files, setFiles] = useState<ClientFileRow[]>([]);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);

  // Step 5
  const [teamLeadId, setTeamLeadId] = useState<number | "">("");
  const [approvingManagerId, setApprovingManagerId] = useState<number | "">("");
  const [memberIds, setMemberIds] = useState<number[]>([]);
  const [portalName, setPortalName] = useState("");
  const [portalEmail, setPortalEmail] = useState("");
  const [portalUsername, setPortalUsername] = useState("");
  const [portalPassword, setPortalPassword] = useState("");

  // Step 6
  const nextMonth = (() => {
    const d = new Date();
    d.setMonth(d.getMonth() + 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  })();
  const [genMonth, setGenMonth] = useState(nextMonth);

  useEffect(() => {
    api.users().then(setUsers).catch(() => {});
    if (!editId) return;
    api.client(editId).then((c) => {
      setName(c.name); setColor(c.color); setLogoUrl(c.logoUrl ?? null);
      setIndustry(c.industry); setWebsite(c.website); setLocations(c.locations);
      setContactName(c.contactName); setContactEmail(c.contactEmail); setContactPhone(c.contactPhone);
      setContractStart(c.contractStart ?? ""); setContractEnd(c.contractEnd ?? ""); setAbout(c.about);
      setAudience(c.audience); setGoals(c.goals); setTone(c.tone);
      setDeliverables(c.deliverables); setHandles(c.handles);
      setPostingDays(c.postingDays); setPostingTime(c.postingTime ?? ""); setApprovalRule(c.approvalRule);
      setBrandColors(c.brandColors); setFonts(c.fonts); setDos(c.dos); setDonts(c.donts); setFiles(c.files);
      setTeamLeadId(c.teamLead?.id ?? ""); setApprovingManagerId(c.approvingManager?.id ?? "");
      setMemberIds(c.members.map((m) => m.id));
    }).catch(() => setError("Could not load client.")).finally(() => setLoading(false));
  }, [editId]);

  const employees = users.filter((u) => u.role === "employee" && u.isActive);
  const managers = users.filter((u) => (u.role === "manager" || u.role === "admin") && u.isActive);

  const getQuota = (p: Platform, ct: ContentType) => deliverables.find((d) => d.platform === p && d.contentType === ct)?.perMonth ?? 0;
  const setQuota = (p: Platform, ct: ContentType, val: number) => {
    const n = Math.max(0, Math.min(200, val || 0));
    setDeliverables((prev) => {
      const rest = prev.filter((d) => !(d.platform === p && d.contentType === ct));
      return n > 0 ? [...rest, { platform: p, contentType: ct, perMonth: n }] : rest;
    });
  };

  const toggleDay = (d: Weekday) => setPostingDays((prev) => prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]);
  const toggleTone = (t: string) => setTone((prev) => prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t].slice(0, 12));
  const toggleMember = (uid: number) => setMemberIds((prev) => prev.includes(uid) ? prev.filter((x) => x !== uid) : [...prev, uid]);

  async function save(andGenerate: boolean) {
    setError(null);
    if (name.trim().length < 2) { setError("Enter the client name."); setStep(0); return; }
    setSaving(true);
    try {
      const saved = await api.saveClient(editId, {
        name: name.trim(), color, industry, website, locations,
        contactName, contactEmail, contactPhone,
        contractStart: contractStart || null, contractEnd: contractEnd || null, about,
        audience, goals, tone, deliverables, handles, postingDays,
        postingTime: postingTime || null, approvalRule,
        brandColors, fonts, dos, donts,
        teamLeadId: teamLeadId || null, approvingManagerId: approvingManagerId || null, memberIds,
      });
      if (logoFile) await api.uploadLogo(saved.id, logoFile);
      for (const f of pendingFiles) await api.uploadClientFile(saved.id, f);
      if (portalUsername.trim() && portalPassword) {
        await api.createUser({
          role: "client", clientId: saved.id, name: portalName.trim() || saved.name,
          email: portalEmail.trim(), username: portalUsername.trim(), password: portalPassword,
        });
      }
      if (andGenerate) {
        await api.generateCalendar(saved.id, genMonth, false);
        nav(`/clients/${saved.id}/calendar/${genMonth}`);
      } else {
        nav(`/clients/${saved.id}`);
      }
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not save client.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <div className="cc-page"><Header crumb="Clients" title="Loading…" /></div>;

  return (
    <div className="cc-page">
      <Header crumb="Clients" title={editId ? `Edit ${name || "client"}` : "New client onboarding"} />
      <div className="cc-ob">
        <ol className="cc-ob-steps" aria-label="Onboarding steps">
          {STEPS.map((label, i) => (
            <li key={label} className={i === step ? "is-active" : i < step ? "is-done" : ""}>
              <button type="button" onClick={() => setStep(i)}>
                <span>{i < step ? "✓" : i + 1}</span> {label}
              </button>
            </li>
          ))}
        </ol>

        {error && <div className="cc-alert cc-alert-danger" role="alert">{error}</div>}

        <div className="cc-card cc-ob-body">
          {step === 0 && (
            <div className="cc-grid-2">
              <label className="cc-field">Client name *
                <input className="cc-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Brew Haven Café" required />
              </label>
              <label className="cc-field">Industry
                <input className="cc-input" value={industry} onChange={(e) => setIndustry(e.target.value)} placeholder="e.g. Food & Beverage" />
              </label>
              <label className="cc-field">Website
                <input className="cc-input" value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="https://example.com" />
              </label>
              <label className="cc-field">Location(s)
                <input className="cc-input" value={locations} onChange={(e) => setLocations(e.target.value)} placeholder="e.g. Mumbai, Bengaluru" />
              </label>
              <label className="cc-field">Primary contact name
                <input className="cc-input" value={contactName} onChange={(e) => setContactName(e.target.value)} />
              </label>
              <label className="cc-field">Contact email
                <input className="cc-input" type="email" value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} />
              </label>
              <label className="cc-field">Contact phone
                <input className="cc-input" value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} />
              </label>
              <div className="cc-field">Brand colour
                <div className="cc-row cc-gap-sm">
                  {CLIENT_COLORS.map((c) => (
                    <button key={c} type="button" onClick={() => setColor(c)} aria-label={c}
                      style={{ width: 24, height: 24, borderRadius: 6, background: c, border: color === c ? "2px solid #111" : "1px solid transparent" }} />
                  ))}
                </div>
              </div>
              <label className="cc-field">Contract start
                <input className="cc-input" type="date" value={contractStart} onChange={(e) => setContractStart(e.target.value)} />
              </label>
              <label className="cc-field">Contract end
                <input className="cc-input" type="date" value={contractEnd} onChange={(e) => setContractEnd(e.target.value)} />
              </label>
              <div className="cc-field" style={{ gridColumn: "1 / -1" }}>Logo (PNG, JPG, WebP ≤ 5 MB)
                <div className="cc-row cc-gap-sm">
                  {logoUrl && <img src={logoUrl} alt="Logo" style={{ width: 40, height: 40, borderRadius: 8, objectFit: "cover" }} />}
                  <input type="file" accept=".png,.jpg,.jpeg,.webp" onChange={(e) => setLogoFile(e.target.files?.[0] ?? null)} />
                </div>
              </div>
              <label className="cc-field" style={{ gridColumn: "1 / -1" }}>About the brand
                <textarea className="cc-input" rows={3} value={about} onChange={(e) => setAbout(e.target.value)} />
              </label>
            </div>
          )}

          {step === 1 && (
            <div className="cc-col cc-gap">
              <label className="cc-field">Target audience
                <textarea className="cc-input" rows={3} value={audience} onChange={(e) => setAudience(e.target.value)} placeholder="Who are we talking to?" />
              </label>
              <label className="cc-field">Monthly goals
                <textarea className="cc-input" rows={3} value={goals} onChange={(e) => setGoals(e.target.value)} placeholder="Reach, leads, engagement…" />
              </label>
              <div className="cc-field">Tone of voice
                <div className="cc-row cc-gap-sm" style={{ flexWrap: "wrap" }}>
                  {TONE_SUGGESTIONS.map((t) => (
                    <button key={t} type="button" className={`cc-chip ${tone.includes(t) ? "is-active" : ""}`} onClick={() => toggleTone(t)}>{t}</button>
                  ))}
                  {tone.filter((t) => !TONE_SUGGESTIONS.includes(t)).map((t) => (
                    <button key={t} type="button" className="cc-chip is-active" onClick={() => toggleTone(t)}>{t} ×</button>
                  ))}
                </div>
                <div className="cc-row cc-gap-sm" style={{ marginTop: 8 }}>
                  <input className="cc-input" value={toneInput} onChange={(e) => setToneInput(e.target.value)} placeholder="Add custom tone" />
                  <button type="button" className="cc-btn cc-btn-ghost" onClick={() => { if (toneInput.trim()) { toggleTone(toneInput.trim()); setToneInput(""); } }}>Add</button>
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="cc-col cc-gap">
              <p className="cc-muted cc-small">Set monthly deliverable counts per platform. These are used to auto-generate monthly calendars.</p>
              {PLATFORM_LIST.map((p) => (
                <div key={p.key} className="cc-card" style={{ padding: 12 }}>
                  <div className="cc-row cc-between" style={{ marginBottom: 8 }}>
                    <strong>{p.name}</strong>
                    <input className="cc-input" style={{ maxWidth: 280 }} placeholder={`${p.name} profile URL`}
                      value={handles[p.key] ?? ""} onChange={(e) => setHandles((h) => ({ ...h, [p.key]: e.target.value }))} />
                  </div>
                  <div className="cc-row cc-gap" style={{ flexWrap: "wrap" }}>
                    {PLATFORM_TYPES[p.key].map((ct) => (
                      <label key={ct} className="cc-field" style={{ minWidth: 110 }}>
                        <span className="cc-small" style={{ textTransform: "capitalize" }}>{ct}s / mo</span>
                        <input className="cc-input" type="number" min={0} max={200}
                          value={getQuota(p.key, ct)} onChange={(e) => setQuota(p.key, ct, Number(e.target.value))} />
                      </label>
                    ))}
                  </div>
                </div>
              ))}
              <div className="cc-grid-2">
                <div className="cc-field">Preferred posting days
                  <div className="cc-row cc-gap-sm" style={{ flexWrap: "wrap" }}>
                    {WEEKDAYS.map((w) => (
                      <button key={w.key} type="button" className={`cc-chip ${postingDays.includes(w.key) ? "is-active" : ""}`} onClick={() => toggleDay(w.key)}>{w.label}</button>
                    ))}
                  </div>
                </div>
                <label className="cc-field">Preferred posting time
                  <input className="cc-input" type="time" value={postingTime} onChange={(e) => setPostingTime(e.target.value)} />
                </label>
              </div>
              <label className="cc-field">Client approval rule
                <select className="cc-input" value={approvalRule} onChange={(e) => setApprovalRule(e.target.value as "all" | "video" | "none")}>
                  <option value="all">Every creative</option>
                  <option value="video">Reels & videos only</option>
                  <option value="none">No client approval</option>
                </select>
              </label>
            </div>
          )}

          {step === 3 && (
            <div className="cc-col cc-gap">
              <div className="cc-field">Brand colours
                <div className="cc-row cc-gap-sm" style={{ flexWrap: "wrap" }}>
                  {brandColors.map((c) => (
                    <span key={c} className="cc-chip" style={{ gap: 6 }}>
                      <span style={{ width: 12, height: 12, borderRadius: 3, background: c, display: "inline-block" }} />
                      {c}
                      <button type="button" onClick={() => setBrandColors((prev) => prev.filter((x) => x !== c))}>×</button>
                    </span>
                  ))}
                </div>
                <div className="cc-row cc-gap-sm" style={{ marginTop: 8 }}>
                  <input className="cc-input" style={{ maxWidth: 140 }} value={colorInput} onChange={(e) => setColorInput(e.target.value)} placeholder="#4F46E5" />
                  <button type="button" className="cc-btn cc-btn-ghost" onClick={() => { if (/^#[0-9A-Fa-f]{6}$/.test(colorInput)) setBrandColors((p) => [...new Set([...p, colorInput])]); }}>Add colour</button>
                </div>
              </div>
              <label className="cc-field">Fonts
                <input className="cc-input" value={fonts} onChange={(e) => setFonts(e.target.value)} placeholder="e.g. Space Grotesk, Inter" />
              </label>
              <label className="cc-field">Do’s
                <textarea className="cc-input" rows={3} value={dos} onChange={(e) => setDos(e.target.value)} />
              </label>
              <label className="cc-field">Don’ts
                <textarea className="cc-input" rows={3} value={donts} onChange={(e) => setDonts(e.target.value)} />
              </label>
              <div className="cc-field">Guideline files
                <input type="file" multiple onChange={(e) => setPendingFiles((p) => [...p, ...Array.from(e.target.files ?? [])])} />
                {files.map((f) => <div key={f.id} className="cc-small"><a href={f.url} target="_blank" rel="noreferrer">{f.name}</a></div>)}
                {pendingFiles.map((f, i) => <div key={i} className="cc-small cc-muted">Queued: {f.name}</div>)}
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="cc-col cc-gap">
              <div className="cc-grid-2">
                <label className="cc-field">Team lead (First approver)
                  <select className="cc-input" value={teamLeadId} onChange={(e) => setTeamLeadId(e.target.value ? Number(e.target.value) : "")}>
                    <option value="">None</option>
                    {employees.map((u) => <option key={u.id} value={u.id}>{u.name}{u.isFirstApprover ? " · First approver" : ""}</option>)}
                  </select>
                </label>
                <label className="cc-field">Approving manager (2nd approval)
                  <select className="cc-input" value={approvingManagerId} onChange={(e) => setApprovingManagerId(e.target.value ? Number(e.target.value) : "")}>
                    <option value="">None</option>
                    {managers.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.role})</option>)}
                  </select>
                </label>
              </div>
              <div className="cc-field">Team members
                <div className="cc-row cc-gap-sm" style={{ flexWrap: "wrap" }}>
                  {employees.map((u) => (
                    <button key={u.id} type="button" className={`cc-chip ${memberIds.includes(u.id) ? "is-active" : ""}`} onClick={() => toggleMember(u.id)}>{u.name}</button>
                  ))}
                </div>
              </div>
              <div className="cc-card" style={{ padding: 12 }}>
                <strong>Client portal login (optional)</strong>
                <div className="cc-grid-2" style={{ marginTop: 8 }}>
                  <input className="cc-input" placeholder="Contact name" value={portalName} onChange={(e) => setPortalName(e.target.value)} />
                  <input className="cc-input" type="email" placeholder="Email" value={portalEmail} onChange={(e) => setPortalEmail(e.target.value)} />
                  <input className="cc-input" placeholder="Username" value={portalUsername} onChange={(e) => setPortalUsername(e.target.value)} />
                  <input className="cc-input" type="password" placeholder="Password" value={portalPassword} onChange={(e) => setPortalPassword(e.target.value)} />
                </div>
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="cc-col cc-gap">
              <div className="cc-row cc-between"><div><strong>Business:</strong> {name || "—"} ({industry || "No industry"})</div><button type="button" className="cc-btn cc-btn-ghost cc-xs" onClick={() => setStep(0)}>Edit</button></div>
              <div className="cc-row cc-between"><div><strong>Tone:</strong> {tone.join(", ") || "—"}</div><button type="button" className="cc-btn cc-btn-ghost cc-xs" onClick={() => setStep(1)}>Edit</button></div>
              <div className="cc-row cc-between"><div><strong>Deliverables:</strong> {deliverables.reduce((s, d) => s + d.perMonth, 0)} items/mo across {new Set(deliverables.map((d) => PLATFORM[d.platform]?.name ?? d.platform)).size} platforms</div><button type="button" className="cc-btn cc-btn-ghost cc-xs" onClick={() => setStep(2)}>Edit</button></div>
              <div className="cc-row cc-between"><div><strong>Brand:</strong> {brandColors.join(", ")} · {fonts || "No fonts"}</div><button type="button" className="cc-btn cc-btn-ghost cc-xs" onClick={() => setStep(3)}>Edit</button></div>
              <div className="cc-row cc-between"><div><strong>Team:</strong> {memberIds.length} members</div><button type="button" className="cc-btn cc-btn-ghost cc-xs" onClick={() => setStep(4)}>Edit</button></div>
              <label className="cc-field" style={{ maxWidth: 220 }}>Generate calendar for month
                <input className="cc-input" type="month" value={genMonth} onChange={(e) => setGenMonth(e.target.value)} />
              </label>
            </div>
          )}

          <div className="cc-row cc-between" style={{ marginTop: 20 }}>
            <button type="button" className="cc-btn cc-btn-ghost" disabled={step === 0 || saving} onClick={() => setStep((s) => s - 1)}>Back</button>
            <div className="cc-row cc-gap-sm">
              {step < STEPS.length - 1 ? (
                <button type="button" className="cc-btn cc-btn-primary" onClick={() => setStep((s) => s + 1)}>Next <Icon name="chevronRight" size={16} /></button>
              ) : (
                <>
                  <button type="button" className="cc-btn cc-btn-ghost" disabled={saving} onClick={() => save(false)}>{saving ? "Saving…" : "Save client"}</button>
                  <button type="button" className="cc-btn cc-btn-primary" disabled={saving || deliverables.length === 0} onClick={() => save(true)}>
                    {saving ? "Saving…" : `Save & generate ${genMonth} calendar`}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
