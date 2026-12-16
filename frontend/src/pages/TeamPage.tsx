import { useActionState, useState } from "react";
import { useMe } from "../auth/AuthContext";
import { Icon } from "../components/Icon";
import { Modal } from "../components/Modal";
import { toast } from "../components/Toast";
import { Avatar, ErrorBox, Skeleton } from "../components/ui";
import { Header, useShell } from "../layout/AppShell";
import { api } from "../lib/api";
import { ApiError, refreshAll } from "../lib/http";
import { useData } from "../lib/useData";
import type { Role, TeamUser } from "../lib/types";

/**
 * Team: everyone sees the same page; only Admin can change it.
 * Roles: Admin, Manager, Employee, Client. An employee becomes a "First approver" with one checkbox —
 * they can then assign tasks and approve / reject (with reason or suggested changes) submitted work,
 * sending approved work on to the Manager and Admin, who send it to the client.
 */
export default function TeamPage() {
  const me = useMe();
  const shell = useShell();
  const isAdmin = me.role === "admin";
  const { data: users, error, reload } = useData(() => api.users(), []);
  const { data: designations } = useData(() => api.designations(), []);
  const [adding, setAdding] = useState(false);
  const [newDes, setNewDes] = useState("");

  async function patch(u: TeamUser, body: Record<string, unknown>, done = "Saved") {
    try { await api.updateUser(u.id, body); toast(done); refreshAll(); } catch (e) { toast((e as Error).message, "error"); }
  }

  return (
    <>
      <Header crumb="Workspace" title="Team" actions={isAdmin ? <button className="cc-btn cc-btn-primary" onClick={() => setAdding(true)}><Icon name="plus" size={16} />Add user</button> : null} />
      <div className="cc-content">
        <p className="cc-muted cc-small">
          <b>First approver</b> (employees): can assign tasks and approve or reject submitted work with a reason / suggested changes. Approved work goes to the Manager → Admin → Client.
        </p>
        {error && <ErrorBox message={error} onRetry={reload} />}
        {!users && !error && <Skeleton rows={6} />}
        {users && (
          <div className="cc-table-wrap" tabIndex={0} role="region" aria-label="Team members">
            <table className="cc-table tm-team">
              <thead><tr><th>Person</th><th>Role</th><th>Designation</th><th>First approver</th><th>Clients</th>{isAdmin && <th><span className="cc-sr-only">Actions</span></th>}</tr></thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td><span className="tm-person-cell"><Avatar u={u} size={30} /><span><b>{u.name}</b><small className="cc-muted"> {u.email || u.username}</small></span></span></td>
                    <td>{isAdmin && u.id !== me.id ? (
                      <select className="cc-select cc-select-sm" value={u.role ?? "employee"} onChange={(e) => patch(u, { role: e.target.value })} aria-label={`Role of ${u.name}`}>
                        <option value="admin">Admin</option><option value="manager">Manager</option><option value="employee">Employee</option>
                      </select>) : <span className="cc-tag">{u.role}</span>}</td>
                    <td>{u.role === "employee" ? (isAdmin ? (
                      <select className="cc-select cc-select-sm" value={u.designationId ?? ""} onChange={(e) => patch(u, { designationId: e.target.value ? Number(e.target.value) : null })} aria-label={`Designation of ${u.name}`}>
                        <option value="">—</option>{designations?.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                      </select>) : u.designation ?? "—") : <span className="cc-faint">—</span>}</td>
                    <td>
                      {u.role === "employee" ? (
                        <label className="cc-check tm-fa">
                          <input type="checkbox" checked={u.isFirstApprover} disabled={!isAdmin}
                            onChange={(e) => patch(u, { isFirstApprover: e.target.checked }, e.target.checked ? `${u.name} is now a First approver` : `${u.name} is no longer a First approver`)}
                            aria-label={`${u.name} is a first approver`} />
                          {u.isFirstApprover ? "Yes" : "No"}
                        </label>
                      ) : <span className="cc-faint">{u.role === "client" ? "—" : "Always (approves 2nd / 3rd)"}</span>}
                    </td>
                    <td><div className="tm-client-chips">
                      {u.role === "employee" ? shell.clients.map((c) => {
                        const on = u.clients.includes(c.id);
                        if (!isAdmin && !on) return null;
                        return <button key={c.id} className="cc-filter-chip cc-chip-xs" aria-pressed={on} disabled={!isAdmin} onClick={() => patch(u, { clients: on ? u.clients.filter((x) => x !== c.id) : [...u.clients, c.id] })}>{c.name}</button>;
                      }) : <span className="cc-faint">All clients</span>}
                    </div></td>
                    {isAdmin && <td><div className="cc-row cc-gap-sm"><button type="button" className="cc-btn cc-btn-sm" onClick={() => { const pw = window.prompt(`New password for ${u.name}`); if (pw) patch(u, { password: pw }, "Password updated"); }}>Password</button>{u.id !== me.id && <button className="cc-btn cc-btn-sm cc-btn-danger" onClick={() => patch(u, { isActive: false }, "User deactivated")}>Deactivate</button>}</div></td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <section className="cc-card cc-details">
          <h3>Designations</h3>
          <p className="cc-muted cc-small">Job titles only (Designer, Video Editor…). Approval rights come from the “First approver” checkbox.</p>
          <div className="tm-client-chips">{designations?.map((d) => <span key={d.id} className="cc-tag">{d.name}</span>)}</div>
          {isAdmin && (
            <form className="tm-add-link" onSubmit={async (e) => { e.preventDefault(); try { await api.addDesignation(newDes.trim()); setNewDes(""); refreshAll(); toast("Designation added"); } catch (er) { toast((er as Error).message, "error"); } }}>
              <input className="cc-input" value={newDes} onChange={(e) => setNewDes(e.target.value)} placeholder="e.g. Motion Designer" aria-label="New designation" />
              <button className="cc-btn" disabled={!newDes.trim()}>Add</button>
            </form>
          )}
        </section>
      </div>
      {adding && <AddUser onClose={() => setAdding(false)} />}
    </>
  );
}

function AddUser({ onClose }: { onClose: () => void }) {
  const { clients } = useShell();
  const { data: designations } = useData(() => api.designations(), []);
  const [role, setRole] = useState<Role>("employee");
  const [firstApprover, setFirstApprover] = useState(false);
  const [secondApprover, setSecondApprover] = useState(false);
  const [thirdApprover, setThirdApprover] = useState(false);
  const [canOnboardClient, setCanOnboardClient] = useState(false);
  const [canAddCalendarHistory, setCanAddCalendarHistory] = useState(false);
  const [error, submit, pending] = useActionState(async (_: string | null, f: FormData) => {
    try {
      await api.createUser({
        name: f.get("name"), username: f.get("username"), email: f.get("email"), password: f.get("password"), role,
        designationId: role === "employee" ? Number(f.get("designation")) || null : null,
        isFirstApprover: role === "employee" && firstApprover,
        isSecondApprover: role !== "client" && secondApprover,
        isThirdApprover: role !== "client" && thirdApprover,
        canOnboardClient: role !== "client" && canOnboardClient,
        canAddCalendarHistory: role !== "client" && canAddCalendarHistory,
        clientId: role === "client" ? Number(f.get("client")) : null,
        clients: role === "employee" ? f.getAll("clients").map(Number) : undefined
      });
      toast("User added"); refreshAll(); onClose(); return null;
    } catch (e) { return e instanceof ApiError && e.fields ? Object.values(e.fields).join(" ") : (e as Error).message; }
  }, null);
  return (
    <Modal title="Add user" onClose={onClose}>
      <form action={submit} className="cc-modal-body">
        <div className="cc-form-grid">
          <label className="cc-field">Full name<input className="cc-input" name="name" required /></label>
          <label className="cc-field">Username<input className="cc-input" name="username" required autoComplete="off" /></label>
          <label className="cc-field">Email<input className="cc-input" name="email" type="email" /></label>
          <label className="cc-field">Temporary password<input className="cc-input" name="password" type="password" required minLength={8} autoComplete="new-password" /></label>
          <label className="cc-field">Role
            <select className="cc-select" value={role} onChange={(e) => setRole(e.target.value as Role)}>
              <option value="employee">Employee</option><option value="manager">Manager</option><option value="admin">Admin</option><option value="client">Client</option>
            </select>
          </label>
          {role === "employee" && <label className="cc-field">Designation<select className="cc-select" name="designation"><option value="">—</option>{designations?.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>}
          {role === "client" && <label className="cc-field">Client<select className="cc-select" name="client">{clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}
        </div>
        {role !== "client" && (
          <fieldset className="tm-people"><legend>Permissions</legend>
            {role === "employee" && <label className="tm-person"><input type="checkbox" checked={firstApprover} onChange={(e) => setFirstApprover(e.target.checked)} /><span>First approval</span></label>}
            <label className="tm-person"><input type="checkbox" checked={secondApprover} onChange={(e) => setSecondApprover(e.target.checked)} /><span>Second approval</span></label>
            <label className="tm-person"><input type="checkbox" checked={thirdApprover} onChange={(e) => setThirdApprover(e.target.checked)} /><span>Third approval</span></label>
            <label className="tm-person"><input type="checkbox" checked={canOnboardClient} onChange={(e) => setCanOnboardClient(e.target.checked)} /><span>Can onboard client</span></label>
            <label className="tm-person"><input type="checkbox" checked={canAddCalendarHistory} onChange={(e) => setCanAddCalendarHistory(e.target.checked)} /><span>Can add client calendar history</span></label>
          </fieldset>
        )}
        {role === "employee" && (
          <fieldset className="tm-people"><legend>Works on these clients</legend>
            {clients.map((c) => <label key={c.id} className="tm-person"><input type="checkbox" name="clients" value={c.id} /><span>{c.name}</span></label>)}
          </fieldset>
        )}
        {error && <div className="cc-alert cc-alert-danger" role="alert">{error}</div>}
        <div className="cc-modal-foot cc-modal-foot-inline"><button type="button" className="cc-btn" onClick={onClose}>Cancel</button><button className="cc-btn cc-btn-primary" disabled={pending}>{pending ? "Adding…" : "Add user"}</button></div>
      </form>
    </Modal>
  );
}
