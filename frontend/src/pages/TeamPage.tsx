import { useState } from "react";
import { useMe } from "../auth/AuthContext";
import { Icon } from "../components/Icon";
import { Modal } from "../components/Modal";
import { toast } from "../components/Toast";
import { Avatar, ErrorBox, Skeleton } from "../components/ui";
import { Header, useShell } from "../layout/AppShell";
import { api } from "../lib/api";
import { refreshAll } from "../lib/http";
import { useData } from "../lib/useData";
import type { TeamUser } from "../lib/types";
import { DeleteUserModal, ResetPasswordModal, UserForm } from "./TeamUserForms";

/**
 * Team: Admin and Manager see everyone; employees see only people on their own clients (no Admins). Only Admin can change it.
 * Roles: Admin, Manager, Employee, Client. An employee becomes a "First approver" with one checkbox —
 * they can then assign tasks and approve / reject (with reason or suggested changes) submitted work,
 * sending approved work on to the Manager and Admin, who send it to the client.
 */
export default function TeamPage() {
  const me = useMe();
  const shell = useShell();
  const isAdmin = me.role === "admin";
  const { data: users, error, reload } = useData(() => api.users({ scope: "team" }), []);
  const { data: teams } = useData(() => api.teams(), []);
  const { data: designations } = useData(() => api.designations(), []); // loaded with the page so Edit opens with values already filled in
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
  const [deleting, setDeleting] = useState<TeamUser | null>(null);
  const [newDes, setNewDes] = useState("");
  const [newDesTeam, setNewDesTeam] = useState("");
  const [newTeam, setNewTeam] = useState("");
  const reloadTeams = () => refreshAll();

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
        <p className="cc-muted cc-small" style={{ margin: "0 0 14px" }}><b>First approver:</b> an employee who checks work first. They can assign tasks, approve work or send it back. Approved work then goes to a Manager and an Admin.</p>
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
                  (!appliedSearch.trim() || u.name.toLowerCase().includes(appliedSearch.toLowerCase()) || `${u.username} ${u.email}`.toLowerCase().includes(appliedSearch.toLowerCase()))
                ).map((u) => (
                  <tr key={u.id}>
                    <td><span className="tm-person-cell"><Avatar u={u} size={30} /><span><b>{u.name}</b><small className="cc-muted"> @{u.username}</small></span></span></td>
                    <td><span className="cc-tag" style={u.role === "admin" ? { background: "#EEF2FF", color: "#5B47D6", fontWeight: 600 } : u.role === "manager" ? { background: "#ECFDF3", color: "#12A38A", fontWeight: 600 } : { background: "#F2F4F7", color: "#344054", fontWeight: 600 }}>{u.role}</span></td>
                    <td>{u.role === "employee" ? (u.designation ?? "—") : <span className="cc-faint">—</span>}</td>
                    <td>{u.role === "employee" ? (u.isFirstApprover ? "Yes" : "No") : <span className="cc-faint">{u.role === "client" ? "—" : "Always (approves 2nd / 3rd)"}</span>}</td>
                    <td><div className="tm-client-chips">
                      {u.role === "employee" && !shell.clients.some((c) => u.clients.includes(c.id)) ? <span className="cc-faint">—</span> : u.role === "employee" ? shell.clients.filter((c) => u.clients.includes(c.id)).map((c) => (
                        <span key={c.id} title={c.name} style={{ display: "inline-grid", placeItems: "center", width: 26, height: 26, borderRadius: 8, background: c.color || "#5B47D6", color: "#fff", fontSize: 11, fontWeight: 700, cursor: "default" }}>{c.initials}</span>
                      )) : <span className="cc-faint">All clients</span>}
                    </div></td>
                    {isAdmin && <td><div className="cc-row cc-gap-sm"><button type="button" className="cc-btn cc-btn-sm" onClick={() => setEditing(u)}>Edit</button><button type="button" className="cc-btn cc-btn-sm" onClick={() => setPwUser(u)}>Password</button>{u.id !== me.id && <button className="cc-btn cc-btn-sm cc-btn-danger" onClick={() => setDeleting(u)}>Delete</button>}</div></td>}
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
              await api.addDesignation(newDes.trim(), Number(newDesTeam) || null);
              setNewDes("");
              setNewDesTeam("");
              setAddingDes(false);
              refreshAll();
              toast("Designation created");
            } catch (err) { toast((err as Error).message, "error"); }
          }}>
            <label className="cc-field">Designation name
              <input className="cc-input" autoFocus required value={newDes} onChange={(e) => setNewDes(e.target.value)} placeholder="e.g. Motion Designer" />
            </label>
            <label className="cc-field">Team
              <select className="cc-select" value={newDesTeam} onChange={(e) => setNewDesTeam(e.target.value)}>
                <option value="">Any team</option>
                {teams?.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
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
      {adding && <UserForm users={users ?? []} designations={designations} teams={teams} onClose={() => setAdding(false)} />}
      {editing && <UserForm user={editing} users={users ?? []} designations={designations} teams={teams} onClose={() => setEditing(null)} />}
      {pwUser && <ResetPasswordModal user={pwUser} onClose={() => setPwUser(null)} />}
      {deleting && <DeleteUserModal user={deleting} onClose={() => setDeleting(null)} />}
    </>
  );
}
