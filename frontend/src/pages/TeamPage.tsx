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
  const { data: teams } = useData(() => api.teams(), []);
  const [adding, setAdding] = useState(false);
  const [addingTeam, setAddingTeam] = useState(false);
  const [addingDes, setAddingDes] = useState(false);
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [teamFilter, setTeamFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [editing, setEditing] = useState<TeamUser | null>(null);
  const [pwUser, setPwUser] = useState<TeamUser | null>(null);
  const [newDes, setNewDes] = useState("");
  const [newTeam, setNewTeam] = useState("");
  const reloadTeams = () => refreshAll();

  async function patch(u: TeamUser, body: Record<string, unknown>, done = "Saved") {
    try { await api.updateUser(u.id, body); toast(done); refreshAll(); } catch (e) { toast((e as Error).message, "error"); }
  }

  return (
    <>
      <Header crumb="Workspace" title="Team Management" />
      <div className="cc-content tm-page-compact">
        {isAdmin && (
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginBottom: 14, flexWrap: "wrap" }}>
            <button type="button" className="cc-btn cc-btn-sm" onClick={() => setAddingDes(true)}><Icon name="plus" size={15} />New Designation</button>
            <button type="button" className="cc-btn cc-btn-sm" onClick={() => setAddingTeam(true)}><Icon name="plus" size={15} />New Team</button>
            <button type="button" className="cc-btn cc-btn-primary cc-btn-sm" onClick={() => setAdding(true)}><Icon name="plus" size={15} />Add user</button>
          </div>
        )}
        {users && (
          <div className="ov-kpis" style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))", marginBottom: 16 }}>
            <div className="cc-card ov-kpi"><span className="ov-kpi-n">{users.length}</span><b>Team members</b><small className="cc-muted">Workspace</small></div>
            <div className="cc-card ov-kpi is-ok"><span className="ov-kpi-n">{users.filter((u) => u.isActive).length}</span><b>Active</b><small className="cc-muted">Enabled accounts</small></div>
            <div className="cc-card ov-kpi"><span className="ov-kpi-n">{teams?.length ?? 0}</span><b>Teams</b><small className="cc-muted">Departments</small></div>
            <div className="cc-card ov-kpi"><span className="ov-kpi-n">{users.filter((u) => u.role === "admin" || u.role === "manager").length}</span><b>Approvers</b><small className="cc-muted">Admins &amp; Managers</small></div>
          </div>
        )}
        {error && <ErrorBox message={error} onRetry={reload} />}
        {!users && !error && <Skeleton rows={6} />}
        {users && (
          <form style={{ display: "flex", gap: 10, marginBottom: 14, flexWrap: "wrap", alignItems: "center" }} onSubmit={(e) => { e.preventDefault(); setAppliedSearch(search); }}>
            <input className="cc-input" style={{ maxWidth: 240, height: 38 }} placeholder="Search members…" value={search} onChange={(e) => setSearch(e.target.value)} />
            <select className="cc-select" style={{ maxWidth: 140, height: 38 }} value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
              <option value="">All roles</option>
              <option value="admin">Admin</option>
              <option value="manager">Manager</option>
              <option value="employee">Employee</option>
            </select>
            <select className="cc-select" style={{ maxWidth: 160, height: 38 }} value={teamFilter} onChange={(e) => setTeamFilter(e.target.value)}>
              <option value="">All teams</option>
              {teams?.map((t) => <option key={t.id} value={String(t.id)}>{t.name}</option>)}
            </select>
            <select className="cc-select" style={{ maxWidth: 140, height: 38 }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All status</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
            <button type="submit" className="cc-btn cc-btn-primary cc-btn-sm" style={{ height: 38 }}>Search</button>
            {(search || appliedSearch || roleFilter || teamFilter || statusFilter) && (
              <button type="button" className="cc-btn cc-btn-sm" style={{ height: 38 }} onClick={() => { setSearch(""); setAppliedSearch(""); setRoleFilter(""); setTeamFilter(""); setStatusFilter(""); }}>Clear</button>
            )}
          </form>
        )}
        {users && (
          <div className="cc-table-wrap" tabIndex={0} role="region" aria-label="Team members">
            <table className="cc-table tm-team">
              <thead><tr><th>Person</th><th>Role</th><th>Designation</th><th>First approver</th><th>Clients</th>{isAdmin && <th><span className="cc-sr-only">Actions</span></th>}</tr></thead>
              <tbody>
                {users.filter((u) =>
                  (!roleFilter || u.role === roleFilter) &&
                  (!teamFilter || String(u.teamId ?? "") === teamFilter) &&
                  (!statusFilter || (statusFilter === "active" ? u.isActive : !u.isActive)) &&
                  (!appliedSearch.trim() || u.name.toLowerCase().includes(appliedSearch.toLowerCase()) || (u.email || u.username).toLowerCase().includes(appliedSearch.toLowerCase()))
                ).map((u) => (
                  <tr key={u.id}>
                    <td><span className="tm-person-cell"><Avatar u={u} size={30} /><span><b>{u.name}</b><small className="cc-muted"> {u.email || u.username}</small></span></span></td>
                    <td><span className="cc-tag" style={u.role === "admin" ? { background: "#EEF2FF", color: "#5B47D6", fontWeight: 600 } : u.role === "manager" ? { background: "#ECFDF3", color: "#12A38A", fontWeight: 600 } : { background: "#F2F4F7", color: "#344054", fontWeight: 600 }}>{u.role}</span></td>
                    <td>{u.role === "employee" ? (u.designation ?? "—") : <span className="cc-faint">—</span>}</td>
                    <td>{u.role === "employee" ? (u.isFirstApprover ? "Yes" : "No") : <span className="cc-faint">{u.role === "client" ? "—" : "Always (approves 2nd / 3rd)"}</span>}</td>
                    <td><div className="tm-client-chips">
                      {u.role === "employee" ? shell.clients.filter((c) => u.clients.includes(c.id)).map((c) => (
                        <span key={c.id} title={c.name} style={{ display: "inline-grid", placeItems: "center", width: 26, height: 26, borderRadius: 8, background: c.color || "#5B47D6", color: "#fff", fontSize: 11, fontWeight: 700, cursor: "default" }}>{c.initials}</span>
                      )) : <span className="cc-faint">All clients</span>}
                    </div></td>
                    {isAdmin && <td><div className="cc-row cc-gap-sm"><button type="button" className="cc-btn cc-btn-sm" onClick={() => setEditing(u)}>Edit</button><button type="button" className="cc-btn cc-btn-sm" onClick={() => setPwUser(u)}>Password</button>{u.id !== me.id && <button className="cc-btn cc-btn-sm cc-btn-danger" onClick={() => patch(u, { isActive: false }, "User deactivated")}>Deactivate</button>}</div></td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {addingDes && (
        <Modal title="New designation" onClose={() => setAddingDes(false)}>
          <form className="cc-modal-body" onSubmit={async (e) => {
            e.preventDefault();
            if (!newDes.trim()) return;
            try {
              await api.addDesignation(newDes.trim());
              setNewDes("");
              setAddingDes(false);
              refreshAll();
              toast("Designation created");
            } catch (err) { toast((err as Error).message, "error"); }
          }}>
            <label className="cc-field">Designation name
              <input className="cc-input" autoFocus required value={newDes} onChange={(e) => setNewDes(e.target.value)} placeholder="e.g. Motion Designer" />
            </label>
            <div className="cc-modal-foot cc-modal-foot-inline">
              <button type="button" className="cc-btn" onClick={() => setAddingDes(false)}>Cancel</button>
              <button type="submit" className="cc-btn cc-btn-primary">Create designation</button>
            </div>
          </form>
        </Modal>
      )}
      {addingTeam && (
        <Modal title="New team" onClose={() => setAddingTeam(false)}>
          <form className="cc-modal-body" onSubmit={async (e) => {
            e.preventDefault();
            if (!newTeam.trim()) return;
            try {
              await api.createTeam(newTeam.trim());
              setNewTeam("");
              setAddingTeam(false);
              reloadTeams();
              toast("Team created");
            } catch (err) { toast((err as Error).message, "error"); }
          }}>
            <label className="cc-field">Team name
              <input className="cc-input" autoFocus required value={newTeam} onChange={(e) => setNewTeam(e.target.value)} placeholder="e.g. Performance Marketing" />
            </label>
            <div className="cc-modal-foot cc-modal-foot-inline">
              <button type="button" className="cc-btn" onClick={() => setAddingTeam(false)}>Cancel</button>
              <button type="submit" className="cc-btn cc-btn-primary">Create team</button>
            </div>
          </form>
        </Modal>
      )}
      {adding && <AddUser onClose={() => setAdding(false)} />}
      {editing && <EditUser user={editing} onClose={() => setEditing(null)} />}
      {pwUser && <ResetPasswordModal user={pwUser} onSave={async (pw) => { await patch(pwUser, { password: pw }, "Password updated"); setPwUser(null); }} onClose={() => setPwUser(null)} />}
    </>
  );
}

function AddUser({ onClose }: { onClose: () => void }) {
  const { clients } = useShell();
  const { data: designations } = useData(() => api.designations(), []);
  const { data: teams } = useData(() => api.teams(), []);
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
        teamId: role === "employee" ? Number(f.get("team")) || null : null,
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
          {role === "employee" && <label className="cc-field">Team<select className="cc-select" name="team"><option value="">—</option>{teams?.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>}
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

function EditUser({ user, onClose }: { user: TeamUser; onClose: () => void }) {
  const { clients } = useShell();
  const { data: designations } = useData(() => api.designations(), []);
  const { data: teams } = useData(() => api.teams(), []);
  const [role, setRole] = useState<Role>(user.role ?? "employee");
  const [designationId, setDesignationId] = useState<number | "">(user.designationId ?? "");
  const [teamId, setTeamId] = useState<number | "">(user.teamId ?? "");
  const [firstApprover, setFirstApprover] = useState(user.isFirstApprover);
  const [secondApprover, setSecondApprover] = useState(user.isSecondApprover);
  const [thirdApprover, setThirdApprover] = useState(user.isThirdApprover);
  const [canOnboardClient, setCanOnboardClient] = useState(user.canOnboardClient);
  const [canAddCalendarHistory, setCanAddCalendarHistory] = useState(user.canAddCalendarHistory);
  const [userClients, setUserClients] = useState<number[]>(user.clients);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const toggleClient = (cid: number) => setUserClients((p) => p.includes(cid) ? p.filter((x) => x !== cid) : [...p, cid]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      await api.updateUser(user.id, {
        role,
        designationId: role === "employee" ? (designationId || null) : null,
        teamId: role === "employee" ? (teamId || null) : null,
        isFirstApprover: role === "employee" && firstApprover,
        isSecondApprover: role !== "client" && secondApprover,
        isThirdApprover: role !== "client" && thirdApprover,
        canOnboardClient: role !== "client" && canOnboardClient,
        canAddCalendarHistory: role !== "client" && canAddCalendarHistory,
        clients: role === "employee" ? userClients : undefined,
      });
      toast("User updated");
      refreshAll();
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setPending(false);
    }
  }

  return (
    <Modal title={`Edit ${user.name}`} onClose={onClose}>
      <form onSubmit={save} className="cc-modal-body">
        <div className="cc-form-grid">
          <label className="cc-field">Role
            <select className="cc-select" value={role} onChange={(e) => setRole(e.target.value as Role)}>
              <option value="employee">Employee</option><option value="manager">Manager</option><option value="admin">Admin</option><option value="client">Client</option>
            </select>
          </label>
          {role === "employee" && (
            <label className="cc-field">Designation
              <select className="cc-select" value={designationId} onChange={(e) => setDesignationId(e.target.value ? Number(e.target.value) : "")}>
                <option value="">—</option>
                {designations?.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </label>
          )}
          {role === "employee" && (
            <label className="cc-field">Team
              <select className="cc-select" value={teamId} onChange={(e) => setTeamId(e.target.value ? Number(e.target.value) : "")}>
                <option value="">—</option>
                {teams?.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </label>
          )}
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
            {clients.map((c) => <label key={c.id} className="tm-person"><input type="checkbox" checked={userClients.includes(c.id)} onChange={() => toggleClient(c.id)} /><span>{c.name}</span></label>)}
          </fieldset>
        )}
        {error && <div className="cc-alert cc-alert-danger" role="alert">{error}</div>}
        <div className="cc-modal-foot cc-modal-foot-inline">
          <button type="button" className="cc-btn" onClick={onClose}>Cancel</button>
          <button className="cc-btn cc-btn-primary" disabled={pending}>{pending ? "Saving…" : "Save"}</button>
        </div>
      </form>
    </Modal>
  );
}

function ResetPasswordModal({ user, onSave, onClose }: { user: TeamUser; onSave: (pw: string) => Promise<void>; onClose: () => void }) {
  const [pw, setPw] = useState("");
  const [show, setShow] = useState(false);
  const [pending, setPending] = useState(false);
  return (
    <Modal title={`Reset password · ${user.name}`} onClose={onClose} footer={
      <>
        <button type="button" className="cc-btn cc-btn-ghost" onClick={onClose}>Cancel</button>
        <button type="button" className="cc-btn cc-btn-primary" disabled={pw.length < 8 || pending} onClick={async () => { setPending(true); try { await onSave(pw); } finally { setPending(false); } }}>
          {pending ? "Updating…" : "Update password"}
        </button>
      </>
    }>
      <div className="cc-modal-body">
        <label className="cc-field">New password (min 8 characters)
          <div className="lg-pw">
            <input className="cc-input" type={show ? "text" : "password"} value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Enter new password" autoFocus />
            <button type="button" onClick={() => setShow((s) => !s)}>{show ? "Hide" : "Show"}</button>
          </div>
        </label>
      </div>
    </Modal>
  );
}
