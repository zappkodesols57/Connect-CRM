import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { Header } from "../layout/AppShell";
import { PlatformBadge } from "../components/ui";
import { api } from "../lib/api";
import { ApiError, refreshAll } from "../lib/http";
import type { ClientFileRow, ContentType, DeliverableQuota, Platform, TeamUser } from "../lib/types";

const PLATFORM_CARDS: { key: Platform; name: string; items: { ct: ContentType; label: string }[] }[] = [
  { key: "ig", name: "Instagram", items: [{ ct: "post", label: "Posts" }, { ct: "carousel", label: "Carousels" }, { ct: "reel", label: "Reels" }, { ct: "story", label: "Stories" }] },
  { key: "fb", name: "Facebook", items: [{ ct: "post", label: "Posts" }, { ct: "reel", label: "Reels" }] },
  { key: "yt", name: "YouTube", items: [{ ct: "video", label: "Videos" }, { ct: "short", label: "Shorts" }] },
  { key: "gb", name: "Google Business", items: [{ ct: "offer", label: "Offers / Posts" }] },
  { key: "wb", name: "Website", items: [{ ct: "blog", label: "Blogs" }, { ct: "banner", label: "Banners" }] },
];

/** "a, b, " → ["a", "b"] */
const splitNames = (text: string) => text.split(",").map((s) => s.trim()).filter(Boolean);
const sameNames = (a: string, b: string) => splitNames(a).join(",").toLowerCase() === splitNames(b).join(",").toLowerCase();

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
  const [clientState, setClientState] = useState("Maharashtra");
  const [website, setWebsite] = useState("");
  const [contactName, setContactName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [logoFile, setLogoFile] = useState<File | null>(null);

  // #s-brand
  const [brandColors, setBrandColors] = useState<string[]>(["#4F46E5"]);
  const [colorPicker, setColorPicker] = useState("#0E7490");
  const [guidelines, setGuidelines] = useState("");
  const [existingFiles, setExistingFiles] = useState<ClientFileRow[]>([]);
  const [attachedFiles, setAttachedFiles] = useState<File[]>([]);

  // #s-deliverables
  const [enabledPlatforms, setEnabledPlatforms] = useState<Platform[]>(["ig", "fb"]);
  const [deliverables, setDeliverables] = useState<DeliverableQuota[]>([
    { platform: "ig", contentType: "post", perMonth: 8 },
    { platform: "ig", contentType: "reel", perMonth: 4 },
    { platform: "fb", contentType: "post", perMonth: 4 },
  ]);

  // #s-team
  const [teamLeadUsername, setTeamLeadUsername] = useState("");
  const [membersText, setMembersText] = useState("");
  const [managerUsername, setManagerUsername] = useState("");
  const [portalEmail, setPortalEmail] = useState("");
  // Team as loaded from the server (edit only). Unchanged fields are not sent, so a save can never clear them.
  const [savedTeam, setSavedTeam] = useState({ lead: "", manager: "", members: "", hiddenMemberIds: [] as number[] });

  const nextMonth = (() => {
    const d = new Date();
    d.setMonth(d.getMonth() + 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  })();

  useEffect(() => {
    const usersReq = api.users().catch(() => [] as TeamUser[]);
    usersReq.then(setUsers);
    if (!editId) return;
    Promise.all([api.client(editId), usersReq]).then(([c, people]) => {
      // Deactivated users are not in the users list: they can't be shown, so remember them and keep them on save.
      const username = (uid?: number) => people.find((u) => u.id === uid)?.username ?? "";
      const lead = username(c.teamLead?.id);
      const manager = username(c.approvingManager?.id);
      const members = c.members.map((m) => username(m.id)).filter(Boolean).join(", ");
      setTeamLeadUsername(lead); setManagerUsername(manager); setMembersText(members);
      setSavedTeam({ lead, manager, members, hiddenMemberIds: c.members.filter((m) => !username(m.id)).map((m) => m.id) });
      setName(c.name); setIndustry(c.industry); setClientState((c as { state?: string }).state || "Maharashtra"); setWebsite(c.website);
      setContactName(c.contactName); setContactEmail(c.contactEmail); setContactPhone(c.contactPhone);
      setLogoUrl(c.logoUrl ?? null);
      setBrandColors(c.brandColors.length ? c.brandColors : ["#4F46E5"]);
      setGuidelines(c.guidelines ?? "");
      setExistingFiles(c.files ?? []);
      setEnabledPlatforms(c.platforms.length ? c.platforms : ["ig"]);
      setDeliverables(c.deliverables);
    }).catch(() => setError("Could not load client.")).finally(() => setLoading(false));
  }, [editId]);

  const togglePlatform = (p: Platform) => {
    setEnabledPlatforms((prev) => prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]);
  };

  const getQuota = (p: Platform, ct: ContentType) => deliverables.find((d) => d.platform === p && d.contentType === ct)?.perMonth ?? 0;
  const setQuota = (p: Platform, ct: ContentType, val: number) => {
    const n = Math.max(0, Math.min(200, val || 0));
    setDeliverables((prev) => {
      const rest = prev.filter((d) => !(d.platform === p && d.contentType === ct));
      return n > 0 ? [...rest, { platform: p, contentType: ct, perMonth: n }] : rest;
    });
  };

  const isEmployee = (u: TeamUser) => u.role === "employee";
  const isApprover = (u: TeamUser) => u.role === "manager" || u.role === "admin";
  const resolveUserId = (uname: string, allowed: (u: TeamUser) => boolean) =>
    users.find((u) => allowed(u) && u.username.toLowerCase() === uname.trim().toLowerCase())?.id ?? null;

  async function submit(andGenerate: boolean) {
    setError(null);
    setSuccess(null);
    if (name.trim().length < 2) { setError("Client / Brand Name is required."); return; }
    if (contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) { setError("Enter a valid contact email."); return; }
    if (portalEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(portalEmail)) { setError("Enter a valid portal email."); return; }

    const leadChanged = !editId || !sameNames(teamLeadUsername, savedTeam.lead);
    const managerChanged = !editId || !sameNames(managerUsername, savedTeam.manager);
    const membersChanged = !editId || !sameNames(membersText, savedTeam.members);
    const memberNames = splitNames(membersText);
    // A mistyped name must stop the save; it used to be dropped silently, which removed that person.
    if (leadChanged && teamLeadUsername.trim() && !resolveUserId(teamLeadUsername, isEmployee)) { setError(`Team Lead: no active employee with username "${teamLeadUsername.trim()}".`); return; }
    const unknownMembers = membersChanged ? memberNames.filter((n) => !resolveUserId(n, isEmployee)) : [];
    if (unknownMembers.length) { setError(`Team Members: no active employee with username "${unknownMembers.join('", "')}".`); return; }
    if (managerChanged && managerUsername.trim() && !resolveUserId(managerUsername, isApprover)) { setError(`Approving Manager: no active manager or admin with username "${managerUsername.trim()}".`); return; }

    setSaving(true);
    try {
      const memberIds = [
        ...savedTeam.hiddenMemberIds,
        ...memberNames.map((n) => resolveUserId(n, isEmployee)).filter((x): x is number => x !== null),
      ];

      const activeDeliverables = deliverables.filter((d) => enabledPlatforms.includes(d.platform) && d.perMonth > 0);
      const saved = await api.saveClient(editId, {
        name: name.trim(),
        industry: industry.trim(),
        state: clientState,
        website: website.trim(),
        contactName: contactName.trim(),
        contactEmail: contactEmail.trim(),
        contactPhone: contactPhone.trim(),
        brandColors,
        guidelines,
        platforms: enabledPlatforms,
        deliverables: activeDeliverables,
        ...(leadChanged ? { teamLeadId: resolveUserId(teamLeadUsername, isEmployee) } : {}),
        ...(managerChanged ? { approvingManagerId: resolveUserId(managerUsername, isApprover) } : {}),
        ...(membersChanged ? { memberIds } : {}),
      });

      if (logoFile) await api.uploadLogo(saved.id, logoFile);
      for (const f of attachedFiles) await api.uploadClientFile(saved.id, f);
      if (andGenerate && activeDeliverables.length > 0) {
        await api.generateCalendar(saved.id, nextMonth, false);
      }
      refreshAll();
      setSuccess(andGenerate ? "Client saved & calendar generated successfully!" : "Client saved successfully!");
      setTimeout(() => {
        if (andGenerate && activeDeliverables.length > 0) {
          nav(`/clients/${saved.id}/calendar/${nextMonth}`);
        } else {
          nav(`/clients/${saved.id}`);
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
      {error && <div className="cc-alert cc-alert-danger" role="alert">{error}</div>}
      {success && <div className="cc-alert" style={{ background: "#ECFDF5", color: "#065F46", border: "1px solid #A7F3D0" }}>{success}</div>}

      <form className="cc-col cc-gap" onSubmit={(e) => { e.preventDefault(); submit(true); }}
        onKeyDown={(e) => { if (e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT") e.preventDefault(); }} noValidate>
        {/* 1. Business details */}
        <section id="s-business" className="cc-card cc-ob-card">
          <h3>Business details</h3>
          <div className="cc-ob-biz">
            <div className="cc-col cc-gap-sm" style={{ alignItems: "center" }}>
              <label className="logo-drop">
                {logoFile ? (
                  <img src={URL.createObjectURL(logoFile)} alt="Logo preview" />
                ) : logoUrl ? (
                  <img src={logoUrl} alt="Client logo" />
                ) : (
                  <span>Upload<br />logo</span>
                )}
                <input type="file" accept=".png,.jpg,.jpeg,.webp,image/*" hidden onChange={(e) => setLogoFile(e.target.files?.[0] ?? null)} />
              </label>
              {logoFile && (
                <div className="cc-row cc-gap-sm cc-small" style={{ maxWidth: 140 }}>
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={logoFile.name}>
                    {logoFile.name} ({fmtSize(logoFile.size)})
                  </span>
                  <button type="button" className="cc-link-btn" aria-label="Remove logo" onClick={() => setLogoFile(null)}>×</button>
                </div>
              )}
              {!logoFile && logoUrl && editId && (
                <button type="button" className="cc-link-btn cc-small" onClick={async () => { await api.removeLogo(editId); setLogoUrl(null); }}>Remove logo</button>
              )}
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
              <label className="cc-field">Primary Contact Name
                <input className="cc-input" value={contactName} onChange={(e) => setContactName(e.target.value)} placeholder="Contact person" />
              </label>
              <label className="cc-field">Contact Email
                <input className="cc-input" type="email" value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} placeholder="name@brand.com" />
              </label>
              <label className="cc-field">Contact Phone / WhatsApp
                <input className="cc-input" value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} placeholder="+91 98765 43210" />
              </label>
            </div>
          </div>
        </section>

        {/* 2. Brand identity & guidelines */}
        <section id="s-brand" className="cc-card cc-ob-card">
          <h3>Brand identity &amp; guidelines</h3>
          <div className="cc-field" style={{ marginBottom: 14 }}>Brand color palette
            <div className="cc-row cc-gap-sm" style={{ flexWrap: "wrap" }}>
              {brandColors.map((c) => (
                <span key={c} className="cc-chip" style={{ gap: 6 }}>
                  <span style={{ width: 14, height: 14, borderRadius: 4, background: c, display: "inline-block" }} />
                  {c}
                  <button type="button" aria-label={`Remove ${c}`} onClick={() => setBrandColors((prev) => prev.filter((x) => x !== c))}>×</button>
                </span>
              ))}
              <input type="color" value={colorPicker} onChange={(e) => setColorPicker(e.target.value)} style={{ width: 36, height: 32, padding: 2, borderRadius: 8, border: "1px solid var(--cc-border)" }} />
              <button type="button" className="cc-btn cc-btn-ghost cc-xs" onClick={() => setBrandColors((p) => [...new Set([...p, colorPicker])])}>+ Add</button>
            </div>
          </div>

          <div className="cc-field">Brand guidelines &amp; attachments
            <div className="cc-ob-textarea-wrap">
              <textarea className="cc-input" rows={4} value={guidelines} onChange={(e) => setGuidelines(e.target.value)}
                placeholder="Write brand tone, visual style, do's & don'ts, or client-specific guidelines..." />
              <label className="cc-ob-attach-btn" title="Attach images or documents">
                +
                <input type="file" multiple accept=".png,.jpg,.jpeg,.webp,.pdf,.doc,.docx,.txt" hidden
                  onChange={(e) => setAttachedFiles((prev) => [...prev, ...Array.from(e.target.files ?? [])])} />
              </label>
            </div>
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
                      <input className="cc-input cc-ob-num" type="number" min={0} max={200}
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
          <h3>Team &amp; client access</h3>
          <div className="form-grid">
            <label className="cc-field" style={{ position: "relative" }}>Team Lead (username)
              <input className="cc-input" value={teamLeadUsername} onChange={(e) => setTeamLeadUsername(e.target.value)} placeholder="Type 2+ chars (e.g. ri)" />
              {teamLeadUsername.trim().length >= 2 && !users.some((u) => u.username.toLowerCase() === teamLeadUsername.trim().toLowerCase()) && (
                <div className="cc-card" style={{ position: "absolute", top: "100%", left: 0, right: 0, zIndex: 20, padding: 4, maxHeight: 160, overflowY: "auto" }}>
                  {users.filter((u) => u.isActive && u.role === "employee" && (u.username.toLowerCase().includes(teamLeadUsername.trim().toLowerCase()) || u.name.toLowerCase().includes(teamLeadUsername.trim().toLowerCase()))).slice(0, 6).map((u) => (
                    <button key={u.id} type="button" className="cc-menu-item" style={{ width: "100%", justifyContent: "space-between" }} onClick={() => setTeamLeadUsername(u.username)}>
                      <span>{u.name}</span><span className="cc-muted cc-small">@{u.username}</span>
                    </button>
                  ))}
                </div>
              )}
            </label>
            <label className="cc-field" style={{ position: "relative" }}>Team Members (comma-separated usernames)
              <input className="cc-input" value={membersText} onChange={(e) => setMembersText(e.target.value)} placeholder="Type 2+ chars (e.g. am, ne)" />
              {(() => {
                const lastTok = (membersText.split(",").pop() ?? "").trim().toLowerCase();
                if (lastTok.length < 2 || users.some((u) => u.username.toLowerCase() === lastTok)) return null;
                const matches = users.filter((u) => u.isActive && u.role === "employee" && (u.username.toLowerCase().includes(lastTok) || u.name.toLowerCase().includes(lastTok))).slice(0, 6);
                if (!matches.length) return null;
                return (
                  <div className="cc-card" style={{ position: "absolute", top: "100%", left: 0, right: 0, zIndex: 20, padding: 4, maxHeight: 160, overflowY: "auto" }}>
                    {matches.map((u) => (
                      <button key={u.id} type="button" className="cc-menu-item" style={{ width: "100%", justifyContent: "space-between" }} onClick={() => {
                        const parts = membersText.split(","); parts[parts.length - 1] = ` ${u.username}`; setMembersText(parts.join(",").replace(/^\s+/, "") + ", ");
                      }}>
                        <span>{u.name}</span><span className="cc-muted cc-small">@{u.username}</span>
                      </button>
                    ))}
                  </div>
                );
              })()}
            </label>
            <label className="cc-field" style={{ position: "relative" }}>Approving Manager (username)
              <input className="cc-input" value={managerUsername} onChange={(e) => setManagerUsername(e.target.value)} placeholder="Type 2+ chars (e.g. pr)" />
              {managerUsername.trim().length >= 2 && !users.some((u) => u.username.toLowerCase() === managerUsername.trim().toLowerCase()) && (
                <div className="cc-card" style={{ position: "absolute", top: "100%", left: 0, right: 0, zIndex: 20, padding: 4, maxHeight: 160, overflowY: "auto" }}>
                  {users.filter((u) => u.isActive && (u.role === "manager" || u.role === "admin") && (u.username.toLowerCase().includes(managerUsername.trim().toLowerCase()) || u.name.toLowerCase().includes(managerUsername.trim().toLowerCase()))).slice(0, 6).map((u) => (
                    <button key={u.id} type="button" className="cc-menu-item" style={{ width: "100%", justifyContent: "space-between" }} onClick={() => setManagerUsername(u.username)}>
                      <span>{u.name}</span><span className="cc-muted cc-small">@{u.username}</span>
                    </button>
                  ))}
                </div>
              )}
            </label>
            <label className="cc-field">Client Portal Login Email
              <input className="cc-input" type="email" value={portalEmail} onChange={(e) => setPortalEmail(e.target.value)} placeholder="client@brand.com" />
            </label>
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
    </div>
  );
}
