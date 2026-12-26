import { useEffect, useRef, useState } from "react";
import { useMe } from "../auth/AuthContext";
import { Icon } from "../components/Icon";
import { Modal } from "../components/Modal";
import { toast } from "../components/Toast";
import { Avatar } from "../components/ui";
import { useShell } from "../layout/AppShell";
import { api } from "../lib/api";
import { CONTENT_TYPES, PLATFORM } from "../lib/constants";
import { fromLocalInput, isLink, toLocalInput } from "../lib/format";
import { ApiError, refreshAll } from "../lib/http";
import type { ContentType, Platform, TeamUser } from "../lib/types";

/** Suggested due time: a day before the post, or an hour before if the post is sooner. Empty when there is no time left. */
function dueFor(post: string, now: string) {
  for (const hours of [24, 1]) {
    const due = toLocalInput(new Date(new Date(post).getTime() - hours * 3600000).toISOString());
    if (due >= now) return due;
  }
  return "";
}

/** Adds employees to the client's team without leaving the New task form. Admin and Manager only. */
function AssignTeam({ clientId, clientName, options, hasTeam, onAdded }: {
  clientId: number; clientName: string; options: TeamUser[]; hasTeam: boolean; onAdded: (ids: number[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<number[]>([]);
  const [saving, setSaving] = useState(false);
  if (!options.length) return null; // everyone is on this client already
  async function add() {
    setSaving(true);
    try {
      await api.saveClient(clientId, { addMemberIds: picked });
      onAdded(picked);
      toast(`${picked.length === 1 ? "1 person" : `${picked.length} people`} added to ${clientName}`);
      refreshAll();
      setPicked([]);
      setOpen(false);
    } catch (e) { toast((e as Error).message, "error"); }
    finally { setSaving(false); }
  }
  return (
    <div className="ctm-team">
      {!open ? (
        <button type="button" className={`cc-btn cc-btn-sm${hasTeam ? "" : " cc-btn-primary"}`} onClick={() => setOpen(true)}><Icon name="plus" size={15} />{hasTeam ? "Add people to this team" : "Assign team"}</button>
      ) : (
        <>
          <p>Choose who joins the {clientName} team. They are also selected for this task.</p>
          <div className="ctm-team-list">
            {options.map((p) => (
              <label key={p.id} className="tm-person">
                <input type="checkbox" checked={picked.includes(p.id)} onChange={() => setPicked((a) => (a.includes(p.id) ? a.filter((x) => x !== p.id) : [...a, p.id]))} />
                <Avatar u={p} size={24} /><span>{p.name}<small>{p.designation}</small></span>
              </label>
            ))}
          </div>
          <div className="cc-row cc-gap-sm">
            <button type="button" className="cc-btn cc-btn-sm cc-btn-primary" disabled={!picked.length || saving} onClick={add}>{saving ? "Adding…" : "Add to team"}</button>
            <button type="button" className="cc-btn cc-btn-sm" onClick={() => { setOpen(false); setPicked([]); }}>Cancel</button>
          </div>
        </>
      )}
    </div>
  );
}

/** New task: title, description, visual, client, platforms, content types, then priority and dates in one row, and "Assign now". Platforms, content types and "Assign now" open and close, closed at first. Client pre-filled when opened from a client page. */
export function CreateTaskModal({ clientId, date, onClose, onCreated }: { clientId?: number; date?: string; onClose: () => void; onCreated: (id: number) => void }) {
  const me = useMe();
  const staff = me.role === "admin" || me.role === "manager";
  const { clients } = useShell();
  const lockedClient = clientId ? clients.find((c) => c.id === clientId) : undefined;
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState("normal");
  const [client, setClient] = useState(String(clientId ?? ""));
  const [now] = useState(() => toLocalInput(new Date().toISOString())); // when the form was opened = earliest post time
  const [post, setPost] = useState(() => (date && `${date}T10:00` > now ? `${date}T10:00` : now));
  const [due, setDue] = useState(() => dueFor(post, now));
  const [dueTouched, setDueTouched] = useState(false); // once set by hand, the due date stops following the post date
  const [refUrl, setRefUrl] = useState("");
  const [refFiles, setRefFiles] = useState<File[]>([]);
  const [people, setPeople] = useState<TeamUser[] | null>(null);
  const [platforms, setPlatforms] = useState<Platform[]>(["fb", "ig"]);
  const [contentTypes, setContentTypes] = useState<ContentType[]>(["post"]);
  const [assignees, setAssignees] = useState<number[]>([]);
  const [selectedTeams, setSelectedTeams] = useState<number[]>([]);
  const [allTeams, setAllTeams] = useState<{ id: number; name: string }[]>([]);
  const [addingTeam, setAddingTeam] = useState(false);
  const [newTeamName, setNewTeamName] = useState("");
  const [openTeam, setOpenTeam] = useState<string | null>(null);
  useEffect(() => {
    api.users({ role: "employee" }).then(setPeople, () => setPeople([]));
    api.teams().then(setAllTeams, () => setAllTeams([]));
  }, []);
  const [tried, setTried] = useState(false);
  const [titleTouched, setTitleTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const lock = useRef(false);

  const cleanTitle = title.trim();
  const titleErr = cleanTitle ? null : "Enter a title.";
  const clientErr = client ? null : "Choose a client.";
  const postErr = !post ? "Choose the post date and time." : post < now ? "Post date and time can’t be in the past." : null;
  const dueErr = due && post && new Date(due) >= new Date(post) ? "Due date must be before the post date." : null;
  const linkErr = refUrl.trim() && !isLink(refUrl.trim()) ? "Enter a valid link starting with http:// or https://" : null;
  const platformErr = platforms.length ? null : "Choose at least one platform.";
  const typeErr = contentTypes.length ? null : "Choose at least one content type.";

  function changePost(v: string) {
    setPost(v);
    if (!dueTouched) setDue(v ? dueFor(v, now) : "");
  }

  // A plain onSubmit, not <form action>: React resets the form after an action, which left the ticked boxes different from what was saved.
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setTried(true);
    setError(null);
    if (titleErr || clientErr || postErr || dueErr || linkErr || platformErr || typeErr || lock.current) return;
    lock.current = true;
    setPending(true);
    try {
      const t = await api.createTask({
        clientId: Number(client), title: cleanTitle, platform: platforms[0], contentType: contentTypes[0],
        platforms, contentTypes, priority,
        description, postAt: fromLocalInput(post),
        ...(assignees.length ? { assignees } : {}),
        ...(selectedTeams.length ? { teamIds: selectedTeams } : {}),
        ...(due ? { dueAt: fromLocalInput(due) } : {}),
      });
      const failed: string[] = [];
      if (refUrl.trim()) await api.addLink(t.id, refUrl.trim(), "").catch(() => failed.push("the link"));
      for (const file of refFiles) await api.upload(t.id, file, "reference").catch((e: Error) => failed.push(`${file.name} (${e.message})`));
      if (failed.length) toast(`Task created, but not added: ${failed.join(", ")}. Add it again in the task.`, "error");
      else toast(assignees.length ? "Task created and assigned" : "Task created");
      refreshAll();
      onCreated(t.id);
    } catch (err) {
      setError(err instanceof ApiError && err.fields ? Object.values(err.fields).join(" ") : (err as Error).message);
      setPending(false);
      lock.current = false;
    }
  }

  const members = (people ?? []).filter((p) => p.id !== me.id && p.clients.includes(Number(client)));
  const req = <span className="cc-err" aria-hidden="true"> *</span>;

  return (
    <Modal title="New task" onClose={onClose}>
      <form onSubmit={submit} className="cc-modal-body ctm-body" noValidate>
        <label className="cc-field"><span>Title{req}</span><input className="cc-input ctm-input" name="title" value={title} onChange={(e) => { setTitle(e.target.value); setTitleTouched(true); }} required maxLength={200} autoFocus placeholder="e.g. Winter menu launch reel" aria-invalid={!!titleErr && (tried || titleTouched)} />
          {titleErr && (tried || titleTouched) && <small className="cc-err" role="alert">{titleErr}</small>}
        </label>
        <label className="cc-field">Description<textarea className="cc-input ctm-input" name="description" value={description} onChange={(e) => setDescription(e.target.value)} rows={3} placeholder="Brief, script, references…" /></label>
        <fieldset className="ctm-visual"><legend>Visual</legend>
          <div className="cc-form-grid">
            <label className="cc-field">Link
              <input className="cc-input ctm-input" type="url" value={refUrl} onChange={(e) => setRefUrl(e.target.value)} placeholder="https://instagram.com/p/…" aria-invalid={!!linkErr} />
              {linkErr && <small className="cc-err">{linkErr}</small>}
            </label>
            <div className="cc-field">
              <span>Images or files</span>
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
        </fieldset>
        {lockedClient ? (
          <div className="cc-field"><span>Client</span><input className="cc-input ctm-input" value={lockedClient.name} readOnly disabled /></div>
        ) : (
          <label className="cc-field"><span>Client{req}</span>
            <select className="cc-select ctm-input" value={client} onChange={(e) => { setClient(e.target.value); setAssignees([]); }}>
              <option value="">All clients — choose one</option>
              {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            {tried && clientErr && <small className="cc-err" role="alert">{clientErr}</small>}
          </label>
        )}
        <div>
          <details className="ctm-assign">
            <summary>Platforms{req} <span>{platforms.map((p) => PLATFORM[p].name).join(", ") || "None selected"}</span></summary>
            <div className="tm-people" role="group" aria-label="Platforms">
              {(Object.keys(PLATFORM) as Platform[]).map((p) => (
                <label key={p} className="tm-person">
                  <input type="checkbox" checked={platforms.includes(p)} onChange={() => setPlatforms((prev) => (prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]))} />
                  <span>{PLATFORM[p].name}</span>
                </label>
              ))}
            </div>
          </details>
          {platformErr && <small className="cc-err" role="alert">{platformErr}</small>}
        </div>
        <div>
          <details className="ctm-assign">
            <summary>Content types{req} <span>{CONTENT_TYPES.filter((c) => contentTypes.includes(c.key)).map((c) => c.label).join(", ") || "None selected"}</span></summary>
            <div className="tm-people" role="group" aria-label="Content types">
              {CONTENT_TYPES.map((c) => (
                <label key={c.key} className="tm-person">
                  <input type="checkbox" checked={contentTypes.includes(c.key)} onChange={() => setContentTypes((prev) => (prev.includes(c.key) ? prev.filter((x) => x !== c.key) : [...prev, c.key]))} />
                  <span>{c.label}</span>
                </label>
              ))}
            </div>
          </details>
          {typeErr && <small className="cc-err" role="alert">{typeErr}</small>}
        </div>
        <div className="ctm-row3 ctm-soft-card">
          <label className="cc-field">Priority<select className="cc-select ctm-input" name="priority" value={priority} onChange={(e) => setPriority(e.target.value)}><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option></select></label>
          <label className="cc-field"><span>Post date &amp; time{req}</span><input className="cc-input ctm-input" type="datetime-local" min={now} value={post} onChange={(e) => changePost(e.target.value)} required aria-invalid={!!postErr} />
            {postErr && <small className="cc-err" role="alert">{postErr}</small>}
          </label>
          <label className="cc-field">Due date &amp; time
            <input className="cc-input ctm-input" type="datetime-local" min={now} max={post || undefined} value={due} onChange={(e) => { setDue(e.target.value); setDueTouched(true); }} aria-invalid={!!dueErr} />
            {dueErr ? <small className="cc-err" role="alert">{dueErr}</small> : !due && <small className="cc-muted">Optional. Must be before the post time.</small>}
          </label>
        </div>
        {allTeams.length > 0 && (
          <div className="cc-field">
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6, paddingRight: 4 }}>
              <span>Team(s)</span>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <button type="button" className="cc-btn cc-btn-sm" style={{ height: 28, padding: "0 8px", fontSize: 12 }} onClick={() => setAddingTeam((v) => !v)}>+ New team</button>
                <label className="tm-person" style={{ margin: 0, fontSize: 12.5, fontWeight: 500, cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={allTeams.every((t) => selectedTeams.includes(t.id))}
                  onChange={(e) => {
                    const next = e.target.checked ? allTeams.map((t) => t.id) : [];
                    setSelectedTeams(next);
                    if (next.length > 0 && people) {
                      setAssignees((prev) => prev.filter((id) => {
                        const u = people.find((p) => p.id === id);
                        return u?.teamId ? next.includes(u.teamId) : false;
                      }));
                    }
                  }}
                />
                <span>Select all</span>
              </label>
              </div>
            </div>
            {addingTeam && (
              <div style={{ display: "flex", gap: 6, marginBottom: 8 }}>
                <input
                  className="cc-input"
                  style={{ height: 32, fontSize: 13 }}
                  placeholder="New team name…"
                  value={newTeamName}
                  onChange={(e) => setNewTeamName(e.target.value)}
                />
                <button
                  type="button"
                  className="cc-btn cc-btn-primary cc-btn-sm"
                  style={{ height: 32 }}
                  onClick={async () => {
                    const name = newTeamName.trim();
                    if (!name) return;
                    try {
                      const created = await api.createTeam(name);
                      setAllTeams((prev) => [...prev, created]);
                      setSelectedTeams((prev) => [...prev, created.id]);
                      setNewTeamName("");
                      setAddingTeam(false);
                      toast(`Team "${created.name}" added`);
                    } catch (err) {
                      toast((err as Error).message, "error");
                    }
                  }}
                >
                  Add
                </button>
              </div>
            )}
            <div style={{ display: "flex", flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {allTeams.map((t) => {
                const on = selectedTeams.includes(t.id);
                const initials = t.name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
                return (
                  <button
                    key={t.id}
                    type="button"
                    className={`cc-chip${on ? " is-on" : ""}`}
                    style={{
                      width: "auto",
                      flex: "0 0 auto",
                      ...(on ? { border: "1.5px solid #5B47D6", background: "#EEF2FF", color: "#3E32A8", boxShadow: "0 2px 8px rgba(91, 71, 214, 0.16)", fontWeight: 600 } : {}),
                    }}
                    onClick={() => {
                      const next = on ? selectedTeams.filter((x) => x !== t.id) : [...selectedTeams, t.id];
                      setSelectedTeams(next);
                      if (next.length > 0 && people) {
                        setAssignees((prev) => prev.filter((id) => {
                          const u = people.find((p) => p.id === id);
                          return u?.teamId ? next.includes(u.teamId) : false;
                        }));
                      }
                    }}
                  >
                    <span style={{ display: "inline-grid", placeItems: "center", width: 20, height: 20, borderRadius: 6, background: on ? "#5B47D6" : "#E4E7EC", color: on ? "#fff" : "#344054", fontSize: 10, fontWeight: 700 }}>{initials}</span>
                    <span>{t.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
        <details className="ctm-assign">
          <summary>Assign now <span>{assignees.length ? `${assignees.length} selected` : "Optional"}</span></summary>
          <div className="tm-people">
            {!members.length && <span className="cc-muted cc-small" style={{ gridColumn: "1 / -1" }}>{!people ? "Loading team…" : client ? "No employees are linked to this client yet." : "Choose a client to see its team."}</span>}
            {(() => {
              const filteredMembers = selectedTeams.length > 0 ? members.filter((p) => p.teamId && selectedTeams.includes(p.teamId)) : members;
              const grouped = new Map<string, TeamUser[]>();
              for (const p of filteredMembers) {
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
            {staff && client && people && (
              <AssignTeam key={client} clientId={Number(client)} clientName={clients.find((c) => c.id === Number(client))?.name ?? "this client"}
                options={people.filter((p) => !p.clients.includes(Number(client)) && (!selectedTeams.length || (p.teamId && selectedTeams.includes(p.teamId))))} hasTeam={members.length > 0}
                onAdded={(ids) => {
                  setPeople((prev) => prev?.map((p) => (ids.includes(p.id) ? { ...p, clients: [...p.clients, Number(client)] } : p)) ?? null);
                  setAssignees((prev) => [...new Set([...prev, ...ids])]);
                }} />
            )}
          </div>
        </details>
        {error && <div className="cc-alert cc-alert-danger" role="alert">{error}</div>}
        <div className="cc-modal-foot cc-modal-foot-inline">
          <button type="button" className="cc-btn" onClick={onClose}>Cancel</button>
          <button className="cc-btn cc-btn-primary" disabled={pending}>{pending ? "Creating…" : assignees.length ? "Create & assign" : "Create task"}</button>
        </div>
      </form>
    </Modal>
  );
}
