import { useActionState, useEffect, useState } from "react";
import { Modal } from "../components/Modal";
import { toast } from "../components/Toast";
import { Avatar } from "../components/ui";
import { useShell } from "../layout/AppShell";
import { api } from "../lib/api";
import { CONTENT_TYPES, PLATFORM } from "../lib/constants";
import { fromLocalInput, safeUrl, toLocalInput } from "../lib/format";
import { ApiError, refreshAll } from "../lib/http";
import type { ContentType, Platform, TeamUser } from "../lib/types";

/** New task: title, description, reference link & images first; client pre-filled when opened from client page. */
export function CreateTaskModal({ clientId, date, onClose, onCreated }: { clientId?: number; date?: string; onClose: () => void; onCreated: (id: number) => void }) {
  const { clients } = useShell();
  const lockedClient = clientId ? clients.find((c) => c.id === clientId) : undefined;
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState("normal");
  const [client, setClient] = useState(String(clientId ?? clients[0]?.id ?? ""));
  const [post, setPost] = useState(toLocalInput(new Date(`${date ?? new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10)}T10:00`).toISOString()));
  const [due, setDue] = useState(() => toLocalInput(new Date(new Date().setHours(18, 0, 0, 0)).toISOString()));
  const [refUrl, setRefUrl] = useState("");
  const [refFiles, setRefFiles] = useState<File[]>([]);
  const [people, setPeople] = useState<TeamUser[]>([]);
  const [platforms, setPlatforms] = useState<Platform[]>(["fb", "ig"]);
  const [contentTypes, setContentTypes] = useState<ContentType[]>(["post"]);
  const [assignees, setAssignees] = useState<number[]>([]);
  const [openTeam, setOpenTeam] = useState<string | null>(null);
  useEffect(() => { api.users({ role: "employee" }).then(setPeople, () => undefined); }, []);
  const dueErr = due && post && new Date(due) >= new Date(post) ? "Due date must be before the post date." : null;
  const linkErr = refUrl.trim() && !safeUrl(refUrl.trim()) ? "Enter a valid link starting with http:// or https://" : null;

  const [error, submit, pending] = useActionState(async (_: string | null) => {
    const cleanTitle = title.trim();
    if (cleanTitle.length < 3) return "Title must be at least 3 characters.";
    if (!client) return "Choose a client.";
    if (!post) return "Choose the post date.";
    if (!platforms.length) return "Choose at least one platform.";
    if (!contentTypes.length) return "Choose at least one content type.";
    if (dueErr) return dueErr;
    if (linkErr) return linkErr;
    try {
      const t = await api.createTask({
        clientId: Number(client), title: cleanTitle, platform: platforms[0], contentType: contentTypes[0],
        platforms, contentTypes, priority,
        description, postAt: fromLocalInput(post),
        ...(assignees.length ? { assignees } : {}),
        ...(due ? { dueAt: fromLocalInput(due) } : {}),
      });
      if (refUrl.trim()) await api.addLink(t.id, refUrl.trim(), "").catch(() => undefined);
      for (const file of refFiles) await api.upload(t.id, file, "reference").catch(() => undefined);
      toast(assignees.length ? "Task created and assigned" : "Task created");
      refreshAll();
      onCreated(t.id);
      return null;
    } catch (e) {
      return e instanceof ApiError && e.fields ? Object.values(e.fields).join(" ") : (e as Error).message;
    }
  }, null);

  const members = people.filter((p) => p.clients.includes(Number(client)));
  const req = <span className="cc-err" aria-hidden="true"> *</span>;

  return (
    <Modal title="New task" onClose={onClose}>
      <form action={submit} className="cc-modal-body ctm-body" noValidate>
        <label className="cc-field"><span>Title{req}</span><input className="cc-input ctm-input" name="title" value={title} onChange={(e) => setTitle(e.target.value)} required minLength={3} maxLength={200} autoFocus placeholder="e.g. Winter menu launch reel" /></label>
        <label className="cc-field">Description<textarea className="cc-input ctm-input" name="description" value={description} onChange={(e) => setDescription(e.target.value)} rows={3} placeholder="Brief, script, references…" /></label>
        <div className="cc-form-grid">
          <label className="cc-field">Reference link
            <input className="cc-input ctm-input" type="url" value={refUrl} onChange={(e) => setRefUrl(e.target.value)} placeholder="https://instagram.com/p/…" aria-invalid={!!linkErr} />
            {linkErr && <small className="cc-err">{linkErr}</small>}
          </label>
          <div className="cc-field">
            <span>Reference images</span>
            <label className="ctm-upload">
              <input type="file" multiple accept="image/*,video/*,.pdf" hidden onChange={(e) => {
                const picked = Array.from(e.target.files ?? []);
                if (picked.length) setRefFiles((prev) => [...prev, ...picked]);
                e.target.value = "";
              }} />
              <span>+ Choose images or files (multiple)</span>
            </label>
            {refFiles.length > 0 && (
              <div className="ctm-file-chips">
                {refFiles.map((f, idx) => (
                  <span key={`${f.name}-${idx}`} className="ctm-file-chip">
                    <span className="ctm-file-name">{f.name}</span>
                    <button type="button" aria-label={`Remove ${f.name}`} onClick={() => setRefFiles((prev) => prev.filter((_, i) => i !== idx))}>×</button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="cc-form-grid ctm-soft-card">
          {lockedClient ? (
            <div className="cc-field"><span>Client</span><input className="cc-input ctm-input" value={lockedClient.name} readOnly disabled /></div>
          ) : (
            <label className="cc-field"><span>Client{req}</span>
              <select className="cc-select ctm-input" value={client} onChange={(e) => { setClient(e.target.value); setAssignees([]); }}>{clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
            </label>
          )}
          <label className="cc-field"><span>Post date &amp; time{req}</span><input className="cc-input ctm-input" type="datetime-local" value={post} onChange={(e) => setPost(e.target.value)} required /></label>
          <label className="cc-field">Priority<select className="cc-select ctm-input" name="priority" value={priority} onChange={(e) => setPriority(e.target.value)}><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option></select></label>
          <label className="cc-field">Due date &amp; time
            <input className="cc-input ctm-input" type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} aria-invalid={!!dueErr} />
            {dueErr && <small className="cc-err">{dueErr}</small>}
          </label>
          <fieldset className="tm-people" style={{ gridColumn: "1 / -1" }}><legend>Platforms{req}</legend>
            {(Object.keys(PLATFORM) as Platform[]).map((p) => (
              <label key={p} className="tm-person">
                <input type="checkbox" checked={platforms.includes(p)} onChange={() => setPlatforms((prev) => prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p])} />
                <span>{PLATFORM[p].name}</span>
              </label>
            ))}
          </fieldset>
          <fieldset className="tm-people" style={{ gridColumn: "1 / -1" }}><legend>Content types{req}</legend>
            {CONTENT_TYPES.map((c) => (
              <label key={c.key} className="tm-person">
                <input type="checkbox" checked={contentTypes.includes(c.key)} onChange={() => setContentTypes((prev) => prev.includes(c.key) ? prev.filter((x) => x !== c.key) : [...prev, c.key])} />
                <span>{c.label}</span>
              </label>
            ))}
          </fieldset>
        </div>

        <fieldset className="tm-people"><legend>Assignees (by team)</legend>
          {!members.length && <span className="cc-muted cc-small">No employees are linked to this client yet.</span>}
          {(() => {
            const grouped = new Map<string, TeamUser[]>();
            for (const p of members) {
              const tName = p.teamName || "Social Media";
              const list = grouped.get(tName) ?? [];
              list.push(p);
              grouped.set(tName, list);
            }
            return Array.from(grouped.entries()).map(([tName, list]) => {
              const isOpen = openTeam === tName;
              const selectedCount = list.filter((p) => assignees.includes(p.id)).length;
              return (
                <div key={tName} style={{ gridColumn: "1 / -1", border: "1px solid #EAECF0", borderRadius: 12, background: "#fff", overflow: "hidden" }}>
                  <button type="button" onClick={() => setOpenTeam(isOpen ? null : tName)} style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 14px", border: 0, background: isOpen ? "#EEF2FF" : "#F8FAFC", cursor: "pointer", fontWeight: 600, fontSize: 13.5, color: "#11103A" }}>
                    <span>{tName} ({list.length})</span>
                    <span style={{ fontSize: 12, color: selectedCount ? "#5B47D6" : "#667085" }}>{selectedCount ? `${selectedCount} selected · ` : ""}{isOpen ? "▲" : "▼"}</span>
                  </button>
                  {isOpen && (
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(190px, 1fr))", gap: 6, padding: 10 }}>
                      {list.map((p) => (
                        <label key={p.id} className="tm-person">
                          <input type="checkbox" checked={assignees.includes(p.id)} onChange={() => setAssignees((a) => (a.includes(p.id) ? a.filter((x) => x !== p.id) : [...a, p.id]))} />
                          <Avatar u={p} size={24} /><span>{p.name}<small>{p.designation}</small></span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              );
            });
          })()}
        </fieldset>
        {error && <div className="cc-alert cc-alert-danger" role="alert">{error}</div>}
        <div className="cc-modal-foot cc-modal-foot-inline">
          <button type="button" className="cc-btn" onClick={onClose}>Cancel</button>
          <button className="cc-btn cc-btn-primary" disabled={pending}>{pending ? "Creating…" : assignees.length ? "Create & assign" : "Create task"}</button>
        </div>
      </form>
    </Modal>
  );
}
