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
import { DeleteUserModal, ResetPasswordModal, UserForm, ViewUserModal } from "./TeamUserForms";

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
  const [clientFilter, setClientFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [editing, setEditing] = useState<TeamUser | null>(null);
  const [pwUser, setPwUser] = useState<TeamUser | null>(null);
  const [deleting, setDeleting] = useState<TeamUser | null>(null);
  const [viewing, setViewing] = useState<TeamUser | null>(null);
  const [showGuide, setShowGuide] = useState(false);
  const [viewMode, setViewMode] = useState<"users" | "clients">("users");
  const [selectedClientIds, setSelectedClientIds] = useState<number[]>([]);
  const [detailList, setDetailList] = useState<{ title: string; items: { label: string; code: string; color: string }[] } | null>(null);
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
          <div className="ov-kpis" style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))" }}>
            <div className="cc-card ov-kpi"><span className="ov-kpi-n">{users.length}</span><b>Team members</b><small className="cc-muted">Workspace</small></div>
            <div className="cc-card ov-kpi is-ok"><span className="ov-kpi-n">{users.filter((u) => u.isActive).length}</span><b>Active</b><small className="cc-muted">Enabled accounts</small></div>
            <div className="cc-card ov-kpi"><span className="ov-kpi-n">{teams?.length ?? 0}</span><b>Teams</b><small className="cc-muted">Departments</small></div>
            <div className="cc-card ov-kpi"><span className="ov-kpi-n">{users.filter((u) => u.role === "admin" || u.role === "manager").length}</span><b>Approvers</b><small className="cc-muted">Admins &amp; Managers</small></div>
          </div>
        )}
        {error && <ErrorBox message={error} onRetry={reload} />}
        {!users && !error && <Skeleton rows={6} />}
        {users && (
          <form style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }} onSubmit={(e) => { e.preventDefault(); setAppliedSearch(search); }}>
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
            <select className="cc-select" style={{ maxWidth: 170, height: 38 }} value={clientFilter} onChange={(e) => setClientFilter(e.target.value)}>
              <option value="">All clients</option>
              {shell.clients.map((c) => <option key={c.id} value={String(c.id)}>{c.name}</option>)}
            </select>
            <select className="cc-select" style={{ maxWidth: 140, height: 38 }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All status</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
            <button type="submit" className="cc-btn cc-btn-primary cc-btn-sm" style={{ height: 38 }}>Search</button>
            {(search || appliedSearch || roleFilter || teamFilter || clientFilter || statusFilter) && (
              <button type="button" className="cc-btn cc-btn-sm" style={{ height: 38 }} onClick={() => { setSearch(""); setAppliedSearch(""); setRoleFilter(""); setTeamFilter(""); setClientFilter(""); setStatusFilter(""); }}>Clear</button>
            )}
            <div style={{ display: "inline-flex", border: "1px solid #D0D5DD", borderRadius: 10, overflow: "hidden", background: "#fff" }}>
              <button type="button" className="cc-btn cc-btn-sm" style={{ border: 0, borderRadius: 0, height: 36, background: viewMode === "users" ? "#5B47D6" : "transparent", color: viewMode === "users" ? "#fff" : "#344054" }} onClick={() => setViewMode("users")}>Users</button>
              <button type="button" className="cc-btn cc-btn-sm" style={{ border: 0, borderRadius: 0, height: 36, background: viewMode === "clients" ? "#5B47D6" : "transparent", color: viewMode === "clients" ? "#fff" : "#344054" }} onClick={() => setViewMode("clients")}>Client-wise</button>
            </div>
            {viewMode === "clients" && (
              <button
                type="button"
                className="cc-btn cc-btn-sm"
                style={{ height: 38 }}
                onClick={() => {
                  const targetClients = shell.clients.filter((c) => (!clientFilter || String(c.id) === clientFilter) && (!selectedClientIds.length || selectedClientIds.includes(c.id)));
                  const rows = [["Client", "User Name", "Role", "Team", "Designation", "Contact", "Email"]];
                  for (const c of targetClients) {
                    const assigned = users.filter((u) => u.role !== "employee" || u.clients.includes(c.id));
                    if (!assigned.length) rows.push([c.name, "—", "", "", "", "", ""]);
                    else for (const u of assigned) rows.push([c.name, u.name, u.role ?? "", u.teamName ?? "", u.designation ?? "", u.phone ?? "", u.email ?? ""]);
                  }
                  const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
                  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
                  const a = document.createElement("a");
                  a.href = URL.createObjectURL(blob);
                  a.download = "client_users_export.csv";
                  a.click();
                }}
              >
                Export Excel ({selectedClientIds.length || "All"})
              </button>
            )}
            <button type="button" className="cc-info-btn" style={{ marginLeft: "auto", marginRight: 6 }} title="User management guide" aria-label="User management guide" onClick={() => setShowGuide(true)}>
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="10" /><line x1="12" y1="16" x2="12" y2="12" /><line x1="12" y1="8" x2="12.01" y2="8" />
              </svg>
            </button>
          </form>
        )}
        {users && viewMode === "clients" && (
          <div className="cc-table-wrap" tabIndex={0} role="region" aria-label="Client-wise users">
            <table className="cc-table tm-team">
              <thead>
                <tr>
                  <th style={{ width: 36 }}>
                    <input
                      type="checkbox"
                      aria-label="Select all clients"
                      checked={shell.clients.length > 0 && shell.clients.every((c) => selectedClientIds.includes(c.id))}
                      onChange={(e) => setSelectedClientIds(e.target.checked ? shell.clients.map((c) => c.id) : [])}
                    />
                  </th>
                  <th>Client</th>
                  <th>Assigned Users</th>
                  <th>Total</th>
                </tr>
              </thead>
              <tbody>
                {shell.clients
                  .filter((c) => (!clientFilter || String(c.id) === clientFilter) && (!appliedSearch.trim() || c.name.toLowerCase().includes(appliedSearch.toLowerCase())))
                  .map((c) => {
                    const assigned = users.filter((u) => u.role !== "employee" || u.clients.includes(c.id));
                    return (
                      <tr key={c.id}>
                        <td>
                          <input
                            type="checkbox"
                            aria-label={`Select ${c.name}`}
                            checked={selectedClientIds.includes(c.id)}
                            onChange={() => setSelectedClientIds((prev) => (prev.includes(c.id) ? prev.filter((x) => x !== c.id) : [...prev, c.id]))}
                          />
                        </td>
                        <td>
                          <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 600 }}>
                            <span style={{ display: "inline-grid", placeItems: "center", width: 26, height: 26, borderRadius: "50%", background: c.color || "#5B47D6", color: "#fff", fontSize: 10.5, fontWeight: 700 }}>{c.initials}</span>
                            <span>{c.name}</span>
                          </div>
                        </td>
                        <td>
                          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                            {assigned.length === 0 ? <span className="cc-faint">No users assigned</span> : assigned.map((u) => (
                              <span key={u.id} className="cc-tag" style={{ display: "inline-flex", alignItems: "center", gap: 6, background: "#F9FAFB", border: "1px solid #EAECF0" }}>
                                <Avatar u={u} size={18} />
                                <span>{u.name}</span>
                                <small className="cc-muted">({u.role})</small>
                              </span>
                            ))}
                          </div>
                        </td>
                        <td><b>{assigned.length}</b></td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        )}
        {users && viewMode === "users" && (
          <div className="cc-table-wrap" tabIndex={0} role="region" aria-label="Team members">
            <table className="cc-table tm-team">
              <thead><tr><th>Person</th><th>Role</th><th>Contact</th><th>Permissions</th><th>Clients</th>{isAdmin && <th><span className="cc-sr-only">Actions</span></th>}</tr></thead>
              <tbody>
                {users.filter((u) =>
                  (!roleFilter || u.role === roleFilter) &&
                  (!teamFilter || String(u.teamId ?? "") === teamFilter) &&
                  (!clientFilter || u.role !== "employee" || u.clients.includes(Number(clientFilter))) &&
                  (!statusFilter || (statusFilter === "active" ? u.isActive : !u.isActive)) &&
                  (!appliedSearch.trim() || u.name.toLowerCase().includes(appliedSearch.toLowerCase()) || `${u.username} ${u.email} ${u.phone ?? ""}`.toLowerCase().includes(appliedSearch.toLowerCase()))
                ).map((u) => {
                  const isAdm = u.role === "admin";
                  const perms = [
                    u.isFirstApprover && { code: "FA", label: "First approval", color: "#5B47D6" },
                    (isAdm || u.isSecondApprover) && { code: "SA", label: "Second approval", color: "#0D9488" },
                    (isAdm || u.isThirdApprover) && { code: "TA", label: "Third approval", color: "#D97706" },
                    (isAdm || u.canOnboardClient) && { code: "OC", label: "Can onboard client", color: "#2563EB" },
                    (isAdm || u.canAddCalendarHistory) && { code: "CH", label: "Can add client calendar history", color: "#7C3AED" },
                  ].filter(Boolean) as { code: string; label: string; color: string }[];
                  const userClients = u.role === "employee" ? shell.clients.filter((c) => u.clients.includes(c.id)) : shell.clients;
                  const subRole = [u.designation, u.teamName].filter(Boolean).join(" · ");
                  return (
                  <tr key={u.id}>
                    <td>
                      <span className="tm-person-cell">
                        <Avatar u={u} size={30} />
                        <span style={{ display: "flex", flexDirection: "column" }}>
                          <b>{u.name}</b>
                          <small className="cc-muted">@{u.username}</small>
                        </span>
                      </span>
                    </td>
                    <td>
                      <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 3 }}>
                        <span className="cc-tag" style={u.role === "admin" ? { background: "#EEF2FF", color: "#5B47D6", fontWeight: 600 } : u.role === "manager" ? { background: "#ECFDF3", color: "#12A38A", fontWeight: 600 } : { background: "#F2F4F7", color: "#344054", fontWeight: 600 }}>{u.role}</span>
                        {u.role === "employee" && subRole && <small className="cc-muted">{subRole}</small>}
                      </div>
                    </td>
                    <td>
                      <div style={{ display: "flex", flexDirection: "column" }}>
                        <span>{u.phone || <span className="cc-faint">—</span>}</span>
                        <small className="cc-muted">{u.email || "—"}</small>
                      </div>
                    </td>
                    <td>
                      <div
                        className="tm-client-chips"
                        style={{ gap: 0, cursor: perms.length > 0 ? "pointer" : "default" }}
                        onClick={() => perms.length > 0 && setDetailList({ title: `${u.name} · Permissions`, items: perms })}
                        title={perms.length > 0 ? "Click to view all permissions" : undefined}
                      >
                        {perms.length === 0 ? <span className="cc-faint">No permissions</span> : (
                          <>
                            {perms.slice(0, 3).map((p, idx) => (
                              <span key={p.code} title={p.label} style={{ display: "inline-grid", placeItems: "center", width: 26, height: 26, borderRadius: "50%", background: p.color, color: "#fff", fontSize: 10.5, fontWeight: 700, border: "2px solid #fff", marginLeft: idx === 0 ? 0 : -5 }}>{p.code}</span>
                            ))}
                            {perms.length > 3 && (
                              <button type="button" onClick={(e) => { e.stopPropagation(); setDetailList({ title: `${u.name} · Permissions`, items: perms }); }} title="View all permissions" style={{ display: "inline-grid", placeItems: "center", width: 26, height: 26, borderRadius: "50%", background: "#E4E7EC", color: "#344054", fontSize: 10.5, fontWeight: 700, cursor: "pointer", border: "2px solid #fff", marginLeft: -5, padding: 0 }}>+{perms.length - 3}</button>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                    <td>
                      <div
                        className="tm-client-chips"
                        style={{ gap: 0, cursor: userClients.length > 0 ? "pointer" : "default" }}
                        onClick={() => userClients.length > 0 && setDetailList({ title: `${u.name} · Clients`, items: userClients.map((c) => ({ label: c.name, code: c.initials, color: c.color || "#5B47D6" })) })}
                        title={userClients.length > 0 ? "Click to view all clients" : undefined}
                      >
                        {userClients.length === 0 ? <span className="cc-faint">No clients assigned</span> : (
                          <>
                            {userClients.slice(0, 3).map((c, idx) => (
                              <span key={c.id} title={c.name} style={{ display: "inline-grid", placeItems: "center", width: 26, height: 26, borderRadius: "50%", background: c.color || "#5B47D6", color: "#fff", fontSize: 10.5, fontWeight: 700, border: "2px solid #fff", marginLeft: idx === 0 ? 0 : -5 }}>{c.initials}</span>
                            ))}
                            {userClients.length > 3 && (
                              <button type="button" onClick={(e) => { e.stopPropagation(); setDetailList({ title: `${u.name} · Clients`, items: userClients.map((c) => ({ label: c.name, code: c.initials, color: c.color || "#5B47D6" })) }); }} title="View all clients" style={{ display: "inline-grid", placeItems: "center", width: 26, height: 26, borderRadius: "50%", background: "#E4E7EC", color: "#344054", fontSize: 10.5, fontWeight: 700, cursor: "pointer", border: "2px solid #fff", marginLeft: -5, padding: 0 }}>+{userClients.length - 3}</button>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                    {isAdmin && (
                      <td>
                        <div className="cc-row" style={{ gap: 4 }}>
                          <button type="button" className="cc-icon-btn cc-xs" title="View user" aria-label="View user" onClick={() => setViewing(u)}><Icon name="eye" size={16} /></button>
                          <button type="button" className="cc-icon-btn cc-xs" title="Edit user" aria-label="Edit user" onClick={() => setEditing(u)}><Icon name="edit" size={16} /></button>
                          <button type="button" className="cc-icon-btn cc-xs" title="Reset password" aria-label="Reset password" onClick={() => setPwUser(u)}><Icon name="lock" size={16} /></button>
                          {u.id !== me.id && <button type="button" className="cc-icon-btn cc-xs cc-btn-danger" title="Delete user" aria-label="Delete user" onClick={() => setDeleting(u)}><Icon name="trash" size={16} /></button>}
                        </div>
                      </td>
                    )}
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {addingDes && (
        <Modal title="New designation" onClose={() => setAddingDes(false)}>
          <form className="cc-modal-body" onSubmit={async (e) => {
            e.preventDefault();
            const names = newDes.split(",").map((s) => s.trim()).filter(Boolean);
            if (!names.length) return;
            const tid = Number(newDesTeam) || null;
            try {
              for (const n of names) {
                await api.addDesignation(n, tid);
              }
              setNewDes("");
              setNewDesTeam("");
              setAddingDes(false);
              refreshAll();
              toast(names.length > 1 ? `${names.length} designations created` : "Designation created");
            } catch (err) { toast((err as Error).message, "error"); }
          }}>
            <label className="cc-field">Team
              <select className="cc-select" value={newDesTeam} onChange={(e) => setNewDesTeam(e.target.value)}>
                <option value="">Any team</option>
                {teams?.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </label>
            <label className="cc-field">Designation name(s)
              <input className="cc-input" autoFocus required value={newDes} onChange={(e) => setNewDes(e.target.value)} placeholder="e.g. Motion Designer, Reels Editor" />
              <small className="cc-muted">Separate multiple designations with commas to add them all to this team.</small>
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
      {viewing && <ViewUserModal user={viewing} onClose={() => setViewing(null)} />}
      {showGuide && (
        <Modal title="User Management Guide" onClose={() => setShowGuide(false)}>
          <div className="cc-modal-body" style={{ display: "flex", flexDirection: "column", gap: 14, maxHeight: "70vh", overflowY: "auto" }}>
            <div style={{ background: "#F9FAFB", border: "1px solid #EAECF0", borderRadius: 10, padding: "10px 12px" }}>
              <b style={{ display: "block", marginBottom: 6 }}>Roles</b>
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13.5, lineHeight: 1.6 }}>
                <li><b>Admin:</b> Full workspace access, manages users, teams, designations, clients, and final approvals.</li>
                <li><b>Manager:</b> Oversees assigned clients and handles Second / Third approvals.</li>
                <li><b>Employee:</b> Works on assigned clients&apos; tasks; can be granted First approval.</li>
              </ul>
            </div>
            <div style={{ background: "#F9FAFB", border: "1px solid #EAECF0", borderRadius: 10, padding: "10px 12px" }}>
              <b style={{ display: "block", marginBottom: 6 }}>Fields &amp; Selection</b>
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13.5, lineHeight: 1.6 }}>
                <li><b>Username:</b> Auto-generated on creation from name + last 4 digits of contact number (locked in Edit).</li>
                <li><b>Contact number:</b> Required on creation; 10–15 digits (only digits, <code>+</code>, and <code>()</code>).</li>
                <li><b>Team &rarr; Designation:</b> Selecting a Team filters the available Designations for that team.</li>
                <li><b>Select all:</b> Quickly toggle all Permissions or Clients at once in the Add/Edit modal.</li>
              </ul>
            </div>
            <div style={{ background: "#F9FAFB", border: "1px solid #EAECF0", borderRadius: 10, padding: "10px 12px" }}>
              <b style={{ display: "block", marginBottom: 6 }}>Permissions</b>
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13.5, lineHeight: 1.6 }}>
                <li><b>FA (First approval):</b> Employee who checks work first, assigns tasks, approves, or sends back.</li>
                <li><b>SA (Second approval):</b> Manager/Admin review after First approval.</li>
                <li><b>TA (Third approval):</b> Final internal approval before client review.</li>
                <li><b>OC (Can onboard client):</b> Allows adding and onboarding new clients.</li>
                <li><b>CH (Calendar history):</b> Allows adding past calendar items for clients.</li>
              </ul>
            </div>
            <div className="cc-modal-foot cc-modal-foot-inline">
              <button type="button" className="cc-btn cc-btn-primary" onClick={() => setShowGuide(false)}>Close</button>
            </div>
          </div>
        </Modal>
      )}
      {detailList && (
        <Modal title={detailList.title} onClose={() => setDetailList(null)}>
          <div className="cc-modal-body" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {detailList.items.map((item) => (
              <div key={item.code + item.label} style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <span style={{ display: "inline-grid", placeItems: "center", width: 28, height: 28, borderRadius: "50%", background: item.color, color: "#fff", fontSize: 11, fontWeight: 700, flex: "none" }}>{item.code}</span>
                <span style={{ fontSize: 14, fontWeight: 500 }}>{item.label}</span>
              </div>
            ))}
          </div>
        </Modal>
      )}
    </>
  );
}
