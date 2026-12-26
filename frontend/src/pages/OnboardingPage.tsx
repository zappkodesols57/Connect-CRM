import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { useMe } from "../auth/AuthContext";
import { Header } from "../layout/AppShell";
import { Icon } from "../components/Icon";
import { BrandColorModal } from "../components/BrandColorModal";
import { LogoCropper } from "../components/LogoCropper";
import { PeopleSelect } from "../components/PeopleSelect";
import { PhoneField } from "../components/PhoneField";
import { PlatformBadge } from "../components/ui";
import { api } from "../lib/api";
import { ApiError, refreshAll } from "../lib/http";
import { phoneError } from "../lib/phone";
import type { ClientFileRow, ContentType, DeliverableQuota, Platform, TeamUser, UserBrief } from "../lib/types";
import { emailError, PASSWORD_HINT, passwordError } from "../lib/userRules";
import { TextField } from "./TeamUserForms";

const PLATFORM_CARDS: { key: Platform; name: string; items: { ct: ContentType; label: string }[] }[] = [
  { key: "ig", name: "Instagram", items: [{ ct: "post", label: "Posts" }, { ct: "carousel", label: "Carousels" }, { ct: "reel", label: "Reels" }, { ct: "story", label: "Stories" }] },
  { key: "fb", name: "Facebook", items: [{ ct: "post", label: "Posts" }, { ct: "reel", label: "Reels" }] },
  { key: "yt", name: "YouTube", items: [{ ct: "video", label: "Videos" }, { ct: "short", label: "Shorts" }] },
  { key: "gb", name: "Google Business", items: [{ ct: "offer", label: "Offers / Posts" }] },
  { key: "wb", name: "Website", items: [{ ct: "blog", label: "Blogs" }, { ct: "banner", label: "Banners" }] },
];

const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp"];
const sameIds = (a: number[], b: number[]) => a.length === b.length && a.every((x) => b.includes(x));

const MAX_COLORS = 12; // same limit as the server
const COLOR_IDEAS = ["#4F46E5", "#0E7490", "#F59E0B", "#DC2626", "#059669", "#DB2777", "#111827", "#7C3AED", "#2563EB", "#EA580C", "#65A30D", "#6B7280"];
const isHex = (v: string) => /^#[0-9A-F]{6}$/i.test(v);
// Same types and size as the server (backend/tasks/files.py)
const FILE_TYPES = [".png", ".jpg", ".jpeg", ".webp", ".gif", ".pdf", ".docx", ".xlsx", ".pptx", ".txt", ".zip"];
const MAX_FILE_MB = 20;

const fmtSize = (bytes: number) => bytes < 1024 ? `${bytes} B` : bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

export default function OnboardingPage() {
  const { id } = useParams();
  const editId = id ? Number(id) : null;
  const nav = useNavigate();

  const [loading, setLoading] = useState(!!editId);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [users, setUsers] = useState<TeamUser[]>([]);

  // #s-business
  const [name, setName] = useState("");
  const [industry, setIndustry] = useState("");
  const [clientState, setClientState] = useState("");
  const [website, setWebsite] = useState("");
  const [contactNumber, setContactNumber] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [saved, setSaved] = useState({ number: "", phone: "" }); // an older number that breaks the new rules doesn't block other edits
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [logoRemoved, setLogoRemoved] = useState(false); // the saved logo is deleted when the form is saved
  const logoPreview = useMemo(() => (logoFile ? URL.createObjectURL(logoFile) : null), [logoFile]);

  // #s-brand
  const [brandColors, setBrandColors] = useState<string[]>([]);
  const [colorModalOpen, setColorModalOpen] = useState(false);
  const [newColor, setNewColor] = useState("#5A3E99");
  const [guidelines, setGuidelines] = useState("");
  const [existingFiles, setExistingFiles] = useState<ClientFileRow[]>([]);
  const [attachedFiles, setAttachedFiles] = useState<File[]>([]);
  const [fileError, setFileError] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);

  // #s-deliverables
  const [enabledPlatforms, setEnabledPlatforms] = useState<Platform[]>(["ig", "fb"]);
  const [teamIds, setTeamIds] = useState<number[]>([]);
  const [allTeams, setAllTeams] = useState<{ id: number; name: string }[]>([]);
  const [deliverables, setDeliverables] = useState<DeliverableQuota[]>([]);

  // #s-team
  const [teamLeadId, setTeamLeadId] = useState<number | null>(null);
  const [memberIds, setMemberIds] = useState<number[]>([]);
  const [managerId, setManagerId] = useState<number | null>(null);
  const isAdmin = useMe().role === "admin"; // only an Admin may add or change the client's login
  const [portalEmail, setPortalEmail] = useState("");
  const [portalPassword, setPortalPassword] = useState("");
  const [savedPortalEmail, setSavedPortalEmail] = useState<string | null>(null); // null = this client has no login yet
  const [portalOn, setPortalOn] = useState(true); // can the client sign in?
  const [savedPortalOn, setSavedPortalOn] = useState(true);
  const [tried, setTried] = useState(false);
  // Team as loaded from the server (edit only). Unchanged fields are not sent, so a save can never clear them.
  const [savedTeam, setSavedTeam] = useState<{ lead: UserBrief | null; manager: UserBrief | null; members: UserBrief[] }>({ lead: null, manager: null, members: [] });

  const nextMonth = (() => {
    const d = new Date();
    d.setMonth(d.getMonth() + 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  })();

  useEffect(() => {
    api.teams().then(setAllTeams, () => setAllTeams([]));
    api.users().then(setUsers, () => setError("Could not load the team list. Reload the page to choose the team."));
    if (!editId) return;
    api.client(editId).then((c) => {
      setTeamLeadId(c.teamLead?.id ?? null); setManagerId(c.approvingManager?.id ?? null); setMemberIds(c.members.map((m) => m.id));
      setSavedTeam({ lead: c.teamLead, manager: c.approvingManager, members: c.members });
      setName(c.name); setIndustry(c.industry); setClientState((c as { state?: string }).state || ""); setWebsite(c.website);
      setContactNumber(c.contactNumber); setContactEmail(c.contactEmail); setContactPhone(c.contactPhone);
      const login = c.portalUsers[0];
      setSavedPortalEmail(login ? login.email : null); setPortalEmail(login?.email ?? "");
      setPortalOn(login?.isActive ?? true); setSavedPortalOn(login?.isActive ?? true);
      setSaved({ number: c.contactNumber, phone: c.contactPhone });
      setLogoUrl(c.logoUrl ?? null);
      setBrandColors(c.brandColors);
      setGuidelines(c.guidelines ?? "");
      setExistingFiles(c.files ?? []);
      setEnabledPlatforms(c.platforms.length ? c.platforms : ["ig"]);
      setTeamIds(c.teamIds ?? []);
      setDeliverables(c.deliverables);
    }).catch(() => setError("Could not load client.")).finally(() => setLoading(false));
  }, [editId]);

  const togglePlatform = (p: Platform) => {
    setEnabledPlatforms((prev) => prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]);
  };

  const getQuota = (p: Platform, ct: ContentType) => deliverables.find((d) => d.platform === p && d.contentType === ct)?.perMonth ?? "";
  const setQuota = (p: Platform, ct: ContentType, val: number) => {
    const n = Math.max(0, Math.min(200, val || 0));
    setDeliverables((prev) => {
      const rest = prev.filter((d) => !(d.platform === p && d.contentType === ct));
      return n > 0 ? [...rest, { platform: p, contentType: ct, perMonth: n }] : rest;
    });
  };

  // Active people, plus whoever is already saved on this client but has since been deactivated.
  const withSaved = (list: TeamUser[], saved: (UserBrief | null)[]) => [
    ...list.map((u) => ({ id: u.id, name: u.name, note: u.designation })),
    ...saved.filter((u): u is UserBrief => !!u && !list.some((x) => x.id === u.id)).map((u) => ({ id: u.id, name: u.name, note: users.length ? "not active" : null }))
  ];
  const employees = users.filter((u) => u.role === "employee");
  const leadOptions = withSaved(employees, [savedTeam.lead]);
  const memberOptions = withSaved(employees, savedTeam.members);
  const managerOptions = withSaved(users.filter((u) => u.role === "manager" || u.role === "admin"), [savedTeam.manager]);
  const contactEmailErr = emailError(contactEmail, []);
  const portalEmailErr = emailError(portalEmail, []) ?? (portalPassword && !portalEmail.trim() ? "Enter the login email." : null);
  const portalPasswordErr = portalPassword || (savedPortalEmail === null && portalEmail.trim()) ? passwordError(portalPassword) : null;
  const portalChanged = isAdmin && ((!!portalEmail.trim() && (portalEmail.trim() !== savedPortalEmail || !!portalPassword)) || portalOn !== savedPortalOn);

  function pickLogo(f: File | undefined) {
    setLogoError(null);
    if (!f) return;
    if (!LOGO_TYPES.includes(f.type)) { setLogoError("Use a PNG, JPG or WebP image."); return; }
    setCropFile(f);
  }

  function addFiles(list: FileList) {
    const files = Array.from(list);
    const bad = files.filter((f) => !FILE_TYPES.some((t) => f.name.toLowerCase().endsWith(t)) || f.size > MAX_FILE_MB * 1024 * 1024);
    setFileError(bad.length ? `Not added: ${bad.map((f) => f.name).join(", ")}. Use images, PDF, Word (.docx), Excel, PowerPoint, text or ZIP files up to ${MAX_FILE_MB} MB.` : null);
    setAttachedFiles((prev) => [...prev, ...files.filter((f) => !bad.includes(f) && !prev.some((p) => p.name === f.name && p.size === f.size))]);
  }
  const editColor = (i: number, v: string) => setBrandColors((prev) => prev.map((c, x) => (x === i ? v.toUpperCase() : c)));

  async function submit(andGenerate: boolean) {
    setError(null);
    setSuccess(null);
    setTried(true);
    if (name.trim().length < 2) { setError("Client / Brand Name is required."); return; }
    if (contactEmailErr) { setError(`Contact Email: ${contactEmailErr}`); return; }
    if (isAdmin && portalEmailErr) { setError(`Client portal login email: ${portalEmailErr}`); return; }
    if (isAdmin && portalPasswordErr) { setError(`Client portal password: ${portalPasswordErr}`); return; }
    const badColor = brandColors.find((c) => !isHex(c));
    if (badColor !== undefined) { setError(`Brand colors: “${badColor}” is not a color code. Use one like #4F46E5.`); return; }
    const numberErr = phoneError(contactNumber);
    if (numberErr && contactNumber !== saved.number) { setError(`Contact number: ${numberErr}`); return; }
    const whatsappErr = phoneError(contactPhone);
    if (whatsappErr && contactPhone !== saved.phone) { setError(`WhatsApp contact number: ${whatsappErr}`); return; }

    const leadChanged = !editId || teamLeadId !== (savedTeam.lead?.id ?? null);
    const managerChanged = !editId || managerId !== (savedTeam.manager?.id ?? null);
    const membersChanged = !editId || !sameIds(memberIds, savedTeam.members.map((m) => m.id));

    setSaving(true);
    try {
      const activeDeliverables = deliverables.filter((d) => enabledPlatforms.includes(d.platform) && d.perMonth > 0);
      const client = await api.saveClient(editId, {
        name: name.trim(),
        industry: industry.trim(),
        state: clientState,
        website: website.trim(),
        contactNumber,
        contactEmail: contactEmail.trim(),
        contactPhone,
        brandColors: [...new Set(brandColors)],
        guidelines,
        platforms: enabledPlatforms,
        teamIds,
        deliverables: activeDeliverables,
        ...(leadChanged ? { teamLeadId } : {}),
        ...(managerChanged ? { approvingManagerId: managerId } : {}),
        ...(membersChanged ? { memberIds } : {}),
        ...(portalChanged ? { portalLogin: { email: portalEmail.trim(), password: portalPassword, active: portalOn } } : {}),
      });

      if (logoFile) await api.uploadLogo(client.id, logoFile);
      else if (logoRemoved && editId) await api.removeLogo(client.id);
      for (const f of attachedFiles) await api.uploadClientFile(client.id, f);
      if (andGenerate && activeDeliverables.length > 0) {
        await api.generateCalendar(client.id, nextMonth, false);
      }
      refreshAll();
      setSuccess(andGenerate ? "Client saved & calendar generated successfully!" : "Client saved successfully!");
      setTimeout(() => {
        if (andGenerate && activeDeliverables.length > 0) {
          nav(`/clients/${client.id}/calendar/${nextMonth}`);
        } else {
          nav(`/clients/${client.id}`);
        }
      }, 1000);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not save client.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <div className="cc-page"><Header crumb="Clients" title="Loading…" /></div>;

  return (
    <div className="cc-page cc-ob-page">
      <Header crumb="Clients" title={editId ? `Edit ${name || "client"}` : "Client onboarding"} />
      {error && (
        <div className="cc-alert cc-alert-danger" role="alert" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
          <span>{error}</span>
          <button type="button" className="cc-link-btn" aria-label="Dismiss error" onClick={() => setError(null)} style={{ fontSize: 18, lineHeight: 1, color: "inherit" }}>×</button>
        </div>
      )}
      {success && (
        <div className="cc-alert" style={{ background: "#ECFDF5", color: "#065F46", border: "1px solid #A7F3D0", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
          <span>{success}</span>
          <button type="button" className="cc-link-btn" aria-label="Dismiss message" onClick={() => setSuccess(null)} style={{ fontSize: 18, lineHeight: 1, color: "inherit" }}>×</button>
        </div>
      )}

      <form className="cc-col cc-gap" onSubmit={(e) => { e.preventDefault(); submit(true); }}
        onKeyDown={(e) => { if (e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT") e.preventDefault(); }} noValidate>
        {/* 1. Business details */}
        <section id="s-business" className="cc-card cc-ob-card">
          <h3>Business details</h3>
          <div className="cc-ob-biz">
            <div className="cc-col cc-gap-sm" style={{ alignItems: "center" }}>
              <label className="logo-drop">
                {logoPreview || logoUrl ? <img src={logoPreview ?? logoUrl!} alt="Client logo" /> : <span>Upload<br />logo</span>}
                <input type="file" accept=".png,.jpg,.jpeg,.webp" hidden onChange={(e) => { pickLogo(e.target.files?.[0]); e.target.value = ""; }} />
              </label>
              {(logoPreview || logoUrl) && (
                <div className="cc-row" style={{ gap: 6, justifyContent: "center" }}>
                  <label className="cc-icon-btn cc-xs" title="Change logo" aria-label="Change logo" style={{ display: "inline-grid", placeItems: "center", width: 32, height: 32, border: "1px solid rgba(18, 183, 106, 0.45)", borderRadius: 8, background: "rgba(18, 183, 106, 0.08)", color: "#12B76A", cursor: "pointer" }}>
                    <Icon name="edit" size={15} />
                    <input type="file" accept=".png,.jpg,.jpeg,.webp" hidden onChange={(e) => { pickLogo(e.target.files?.[0]); e.target.value = ""; }} />
                  </label>
                  <button type="button" className="cc-icon-btn cc-xs cc-btn-danger" title="Remove logo" aria-label="Remove logo" style={{ display: "inline-grid", placeItems: "center", width: 32, height: 32, border: "1px solid rgba(217, 45, 32, 0.45)", borderRadius: 8, background: "rgba(217, 45, 32, 0.08)", color: "#D92D20" }} onClick={() => {
                    if (logoFile) { setLogoFile(null); return; } // back to the saved logo, if there is one
                    setLogoUrl(null); setLogoRemoved(true);
                  }}><Icon name="trash" size={15} /></button>
                </div>
              )}
              {logoError && <span className="cc-err cc-small" role="alert">{logoError}</span>}
            </div>
            <div className="form-grid" style={{ flex: 1 }}>
              <label className="cc-field">Client / Brand Name *
                <input className="cc-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Brew Haven Café" required />
              </label>
              <label className="cc-field">Industry
                <select className="cc-select" value={industry} onChange={(e) => setIndustry(e.target.value)}>
                  <option value="">Select industry…</option>
                  <option value="Education / Academy">Education / Academy</option>
                  <option value="Healthcare">Healthcare</option>
                  <option value="Food & Beverage">Food &amp; Beverage</option>
                  <option value="Fashion & Retail">Fashion &amp; Retail</option>
                  <option value="Fitness & Wellness">Fitness &amp; Wellness</option>
                  <option value="Real Estate">Real Estate</option>
                  <option value="Tech & SaaS">Tech &amp; SaaS</option>
                  <option value="Beauty & Salon">Beauty &amp; Salon</option>
                  <option value="Other">Other</option>
                </select>
              </label>
              <label className="cc-field">State
                <select className="cc-select" value={clientState} onChange={(e) => setClientState(e.target.value)}>
                  <option value="">Select state...</option>
                  <option value="Maharashtra">Maharashtra</option>
                  <option value="Gujarat">Gujarat</option>
                  <option value="Karnataka">Karnataka</option>
                  <option value="Delhi">Delhi</option>
                  <option value="Other">Other</option>
                </select>
              </label>
              <label className="cc-field">Website URL
                <input className="cc-input" value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="https://example.com" />
              </label>
              <PhoneField label="Contact number" value={contactNumber} onChange={setContactNumber} />
              <label className="cc-field">Contact Email
                <input className="cc-input" type="email" value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} placeholder="name@brand.com" aria-invalid={!!contactEmailErr} />
                {contactEmailErr && <span className="cc-err cc-small" role="alert">{contactEmailErr}</span>}
              </label>
              <PhoneField label="WhatsApp contact number" value={contactPhone} onChange={setContactPhone} />
            </div>
          </div>
        </section>

        {/* 2. Brand identity & guidelines */}
        <section id="s-brand" className="cc-card cc-ob-card">
          <h3>Brand identity &amp; guidelines</h3>
          <div className="cc-field" style={{ marginBottom: 14 }}>Brand colors
            <div className="cc-row cc-gap-sm" style={{ flexWrap: "wrap" }}>
              {brandColors.map((c, i) => (
                <span key={i} className={`ob-color${isHex(c) ? "" : " is-bad"}`}>
                  <input type="color" aria-label={`Pick color ${i + 1}`} title="Click to pick a color" value={isHex(c) ? c.toLowerCase() : "#ffffff"} onChange={(e) => editColor(i, e.target.value)} />
                  <input type="text" aria-label={`Color code ${i + 1}`} value={c} maxLength={7} spellCheck={false}
                    onChange={(e) => { const v = e.target.value.trim(); editColor(i, v && !v.startsWith("#") ? `#${v}`.slice(0, 7) : v); }} />
                  <button type="button" aria-label={`Remove color ${c}`} onClick={() => setBrandColors((prev) => prev.filter((_, x) => x !== i))}>×</button>
                </span>
              ))}
              {brandColors.length < MAX_COLORS && (
                <button type="button" className="cc-btn cc-btn-sm" onClick={() => {
                  setNewColor(COLOR_IDEAS.find((x) => !brandColors.includes(x)) ?? "#5A3E99");
                  setColorModalOpen(true);
                }}><Icon name="plus" size={15} />Add color</button>
              )}
            </div>
            <small className="cc-muted">Click a color box to pick a color, or type its code.</small>
          </div>

          <label className="cc-field" style={{ marginBottom: 14 }}>Brand guidelines
            <textarea className="cc-input" rows={4} value={guidelines} onChange={(e) => setGuidelines(e.target.value)}
              placeholder="Write brand tone, visual style, do's & don'ts, or client-specific guidelines..." />
          </label>

          <div className="cc-field">Brand files
            <label className={`cc-drop ob-drop${drag ? " is-drag" : ""}`} onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
              onDrop={(e) => { e.preventDefault(); setDrag(false); addFiles(e.dataTransfer.files); }}>
              <Icon name="upload" size={22} />
              <div><b>Drop files here, or click to choose</b><span className="cc-muted">Logo files, brand book, fonts in a ZIP, sample posts. Up to {MAX_FILE_MB} MB each. They are uploaded when you save.</span></div>
              <input type="file" multiple accept={FILE_TYPES.join(",")} className="cc-sr-only" aria-label="Upload brand files"
                onChange={(e) => { if (e.target.files) addFiles(e.target.files); e.target.value = ""; }} />
            </label>
            {fileError && <span className="cc-err cc-small" role="alert">{fileError}</span>}
            {(existingFiles.length > 0 || attachedFiles.length > 0) && (
              <div className="cc-col cc-gap-sm" style={{ marginTop: 8 }}>
                {existingFiles.map((f) => (
                  <div key={`ex-${f.id}`} className="cc-row cc-between cc-small" style={{ padding: "6px 10px", background: "var(--cc-bg)", borderRadius: 8 }}>
                    <a href={f.url} target="_blank" rel="noreferrer">{f.name} <span className="cc-muted">({fmtSize(f.size)})</span></a>
                    <button type="button" className="cc-link-btn" aria-label={`Remove ${f.name}`} onClick={async () => { await api.removeClientFile(f.id); setExistingFiles((prev) => prev.filter((x) => x.id !== f.id)); }}>×</button>
                  </div>
                ))}
                {attachedFiles.map((f, idx) => (
                  <div key={`${f.name}-${idx}`} className="cc-row cc-between cc-small" style={{ padding: "6px 10px", background: "var(--cc-bg)", borderRadius: 8 }}>
                    <span>{f.name} <span className="cc-muted">({fmtSize(f.size)})</span></span>
                    <button type="button" className="cc-link-btn" aria-label={`Remove ${f.name}`} onClick={() => setAttachedFiles((prev) => prev.filter((_, i) => i !== idx))}>×</button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* 3. Platforms & monthly deliverables */}
        <section id="s-deliverables" className="cc-card cc-ob-card">
          <h3>Platforms &amp; monthly deliverables</h3>
          <div className="cc-row cc-gap-sm" style={{ flexWrap: "wrap", marginBottom: 14 }}>
            {PLATFORM_CARDS.map((p) => (
              <button key={p.key} type="button" className={`cc-chip ${enabledPlatforms.includes(p.key) ? "is-active" : ""}`} onClick={() => togglePlatform(p.key)}>
                <PlatformBadge p={p.key} size="sm" /> {p.name}
              </button>
            ))}
          </div>
          <div className="cc-ob-plat-grid">
            {PLATFORM_CARDS.filter((p) => enabledPlatforms.includes(p.key)).map((p) => (
              <div key={p.key} className="cc-ob-plat-card">
                <div className="cc-row cc-gap-sm" style={{ marginBottom: 10 }}>
                  <PlatformBadge p={p.key} size="md" />
                  <strong>{p.name}</strong>
                </div>
                <div className="cc-col cc-gap-sm">
                  {p.items.map((item) => (
                    <div key={item.ct} className="cc-row cc-between">
                      <span className="cc-small">{item.label}</span>
                      <input className="cc-input cc-ob-num" type="number" min={0} max={200} placeholder="0" aria-label={`${p.name} ${item.label} per month`}
                        value={getQuota(p.key, item.ct)} onChange={(e) => setQuota(p.key, item.ct, Number(e.target.value))} />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 4. Team & client access */}
        <section id="s-team" className="cc-card cc-ob-card">
          {allTeams.length > 0 && (
            <div style={{ marginBottom: 14 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8, paddingRight: 4 }}>
                <small className="cc-muted" style={{ fontWeight: 600 }}>Teams working on this client</small>
                <label className="tm-person" style={{ margin: 0, fontSize: 12.5, fontWeight: 500, cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={allTeams.every((t) => teamIds.includes(t.id))}
                    onChange={(e) => setTeamIds(e.target.checked ? allTeams.map((t) => t.id) : [])}
                  />
                  <span>Select all</span>
                </label>
              </div>
              <div className="cc-row cc-wrap cc-gap-sm">
                {allTeams.map((t) => {
                  const initials = t.name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
                  const on = teamIds.includes(t.id);
                  return (
                    <button
                      key={t.id}
                      type="button"
                      className={`cc-chip${on ? " is-on" : ""}`}
                      style={on ? { border: "1.5px solid #5B47D6", background: "#EEF2FF", color: "#3E32A8", boxShadow: "0 2px 8px rgba(91, 71, 214, 0.16)", fontWeight: 600 } : undefined}
                      onClick={() => setTeamIds((prev) => (prev.includes(t.id) ? prev.filter((x) => x !== t.id) : [...prev, t.id]))}
                    >
                      <span style={{ display: "inline-grid", placeItems: "center", width: 20, height: 20, borderRadius: 6, background: on ? "#5B47D6" : "#E4E7EC", color: on ? "#fff" : "#344054", fontSize: 10, fontWeight: 700 }}>{initials}</span>
                      <span>{t.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          <h3>Team &amp; client access</h3>
          <div className="form-grid">
            <label className="cc-field">Team Lead
              <select className="cc-select" value={teamLeadId ?? ""} onChange={(e) => setTeamLeadId(Number(e.target.value) || null)}>
                <option value="">Select team lead…</option>
                {leadOptions.map((u) => <option key={u.id} value={u.id}>{u.name}{u.note ? ` (${u.note})` : ""}</option>)}
              </select>
            </label>
            <PeopleSelect label="Team Members" options={memberOptions} value={memberIds} onChange={setMemberIds} />
            <label className="cc-field">Approving Manager
              <select className="cc-select" value={managerId ?? ""} onChange={(e) => setManagerId(Number(e.target.value) || null)}>
                <option value="">Select manager…</option>
                {managerOptions.map((u) => <option key={u.id} value={u.id}>{u.name}{u.note ? ` (${u.note})` : ""}</option>)}
              </select>
            </label>
            {isAdmin ? <>
              <TextField label="Client portal login email" type="email" value={portalEmail} onChange={setPortalEmail} error={portalEmailErr} force={tried} placeholder="client@brand.com" autoComplete="off"
                hint={savedPortalEmail === null ? "Optional. The client signs in with this email and sees only their own portal." : "The client signs in with this email. To stop them signing in, untick “Client can sign in”."} />
              <TextField label={savedPortalEmail === null ? "Client portal password" : "New client portal password"} password value={portalPassword} onChange={setPortalPassword} error={portalPasswordErr} force={tried} autoComplete="new-password"
                hint={savedPortalEmail === null ? `Use ${PASSWORD_HINT}. Share it with the client yourself.` : "Leave empty to keep the current password."} />
              {savedPortalEmail !== null && (
                <label className="cc-check cc-field-check">
                  <input type="checkbox" checked={portalOn} onChange={(e) => setPortalOn(e.target.checked)} />
                  <span>Client can sign in<small className="cc-muted">{portalOn ? "Untick and save to switch this login off." : "Switched off: after you save, the client is signed out and can’t sign in."}</small></span>
                </label>
              )}
            </> : savedPortalEmail !== null && (
              <label className="cc-field">Client portal login email
                <input className="cc-input" value={savedPortalEmail} disabled />
                <small className="cc-muted">{savedPortalOn ? "" : "This login is switched off. "}Only an admin can change this.</small>
              </label>
            )}
          </div>
        </section>

        <div className="form-actions">
          <button type="button" className="cc-btn cc-btn-ghost" disabled={saving} onClick={() => nav(-1)}>
            Cancel
          </button>
          <button type="button" className="cc-btn cc-btn-primary" disabled={saving} onClick={() => submit(false)}>
            {saving ? "Saving…" : editId ? "Save client" : "Save & onboard client"}
          </button>
        </div>
      </form>
      {cropFile && <LogoCropper file={cropFile} onCancel={() => setCropFile(null)} onDone={(f) => { setLogoFile(f); setCropFile(null); }} />}
      {colorModalOpen && (
        <BrandColorModal
          initialColor={newColor}
          onCancel={() => setColorModalOpen(false)}
          onSave={(hex) => {
            if (!brandColors.includes(hex)) setBrandColors((prev) => [...prev, hex]);
            setColorModalOpen(false);
          }}
        />
      )}
    </div>
  );
}
