import { useActionState, useEffect, useState } from "react";
import { Modal } from "../components/Modal";
import { toast } from "../components/Toast";
import { Avatar } from "../components/ui";
import { useShell } from "../layout/AppShell";
import { api } from "../lib/api";
import { CONTENT_TYPES, PLATFORM } from "../lib/constants";
import { fromLocalInput, toLocalInput } from "../lib/format";
import { ApiError, refreshAll } from "../lib/http";
import type { Platform, TeamUser } from "../lib/types";

/** New task: required fields first (title, client, platform, type, post date); "Assign now" optional. */
export function CreateTaskModal({ clientId, date, onClose, onCreated }: { clientId?: number; date?: string; onClose: () => void; onCreated: (id: number) => void }) {
  const { clients } = useShell();
  const [client, setClient] = useState(String(clientId ?? clients[0]?.id ?? ""));
  const [post, setPost] = useState(toLocalInput(new Date(`${date ?? new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10)}T10:00`).toISOString()));
  const [due, setDue] = useState("");
  const [people, setPeople] = useState<TeamUser[]>([]);
  const [assignees, setAssignees] = useState<number[]>([]);
  useEffect(() => { api.users({ role: "employee" }).then(setPeople, () => undefined); }, []);
  const dueErr = due && post && new Date(due) >= new Date(post) ? "Due date must be before the post date." : null;

  const [error, submit, pending] = useActionState(async (_: string | null, f: FormData) => {
    const title = String(f.get("title") ?? "").trim();
    if (title.length < 3) return "Title must be at least 3 characters.";
    if (!client) return "Choose a client.";
    if (!post) return "Choose the post date.";
    if (assignees.length && !due) return "Set a due date for the assignees.";
    if (dueErr) return dueErr;
    try {
      const t = await api.createTask({
        clientId: Number(client), title, platform: f.get("platform"), contentType: f.get("contentType"), priority: f.get("priority"),
        description: f.get("description"), postAt: fromLocalInput(post), ...(assignees.length ? { assignees, dueAt: fromLocalInput(due) } : {})
      });
      toast(assignees.length ? "Task created and assigned" : "Task created");
      refreshAll();
      onCreated(t.id);
      return null;
    } catch (e) {
      return e instanceof ApiError && e.fields ? Object.values(e.fields).join(" ") : (e as Error).message;
    }
  }, null);

  const members = people.filter((p) => p.clients.includes(Number(client)));
  return (
    <Modal title="New task" onClose={onClose}>
      <form action={submit} className="cc-modal-body" noValidate>
        <label className="cc-field">Title<input className="cc-input" name="title" required minLength={3} maxLength={200} autoFocus placeholder="e.g. Winter menu launch reel" /></label>
        <div className="cc-form-grid">
          <label className="cc-field">Client
            <select className="cc-select" value={client} onChange={(e) => { setClient(e.target.value); setAssignees([]); }}>{clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          </label>
          <label className="cc-field">Platform<select className="cc-select" name="platform" defaultValue="ig">{(Object.keys(PLATFORM) as Platform[]).map((p) => <option key={p} value={p}>{PLATFORM[p].name}</option>)}</select></label>
          <label className="cc-field">Content type<select className="cc-select" name="contentType" defaultValue="post">{CONTENT_TYPES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</select></label>
          <label className="cc-field">Priority<select className="cc-select" name="priority" defaultValue="normal"><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option></select></label>
          <label className="cc-field">Post date & time<input className="cc-input" type="datetime-local" value={post} onChange={(e) => setPost(e.target.value)} required /></label>
          <label className="cc-field">Due date & time {assignees.length ? "" : "(when assigning)"}
            <input className="cc-input" type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} aria-invalid={!!dueErr} />
            {dueErr && <small className="cc-err">{dueErr}</small>}
          </label>
        </div>
        <label className="cc-field">Description<textarea className="cc-input" name="description" rows={3} placeholder="Brief, script, references…" /></label>
        <fieldset className="tm-people"><legend>Assign now (optional)</legend>
          {!members.length && <span className="cc-muted cc-small">No employees are linked to this client yet.</span>}
          {members.map((p) => (
            <label key={p.id} className="tm-person">
              <input type="checkbox" checked={assignees.includes(p.id)} onChange={() => setAssignees((a) => (a.includes(p.id) ? a.filter((x) => x !== p.id) : [...a, p.id]))} />
              <Avatar u={p} size={24} /><span>{p.name}<small>{p.designation}</small></span>
            </label>
          ))}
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
