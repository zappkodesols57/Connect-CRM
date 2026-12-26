import { useState, type InputHTMLAttributes } from "react";
import { Icon } from "../components/Icon";
import { Modal } from "../components/Modal";
import { toast } from "../components/Toast";
import { useShell } from "../layout/AppShell";
import { api } from "../lib/api";
import { ApiError, refreshAll } from "../lib/http";
import type { Designation, Role, TeamUser } from "../lib/types";
import { emailError, generateUsername, nameError, PASSWORD_HINT, passwordError, phoneError, usernameError } from "../lib/userRules";

/** Input with its message right below. The message appears once the field was typed in, left, or a save was tried. */
export function TextField({ label, value, onChange, error, hint, force, password, ...rest }: {
  label: string; value: string; onChange: (v: string) => void; error: string | null; hint?: string; force?: boolean; password?: boolean;
} & Omit<InputHTMLAttributes<HTMLInputElement>, "onChange" | "value">) {
  const [touched, setTouched] = useState(false);
  const [show, setShow] = useState(false);
  const message = touched || force ? error : null;
  return (
    <div className="cc-field">
      <label className="cc-field">{label}
        <span className={password ? "tm-pw" : undefined}>
          <input {...rest} aria-label={label} className="cc-input" type={password && !show ? "password" : rest.type ?? "text"} value={value} aria-invalid={!!message}
            onChange={(e) => { setTouched(true); onChange(e.target.value); }} onBlur={() => { if (value) setTouched(true); }} />
          {password && (
            <button type="button" className="tm-pw-eye" aria-label={show ? "Hide password" : "Show password"} aria-pressed={show} onClick={() => setShow((s) => !s)}>
              <Icon name={show ? "eye" : "eyeOff"} size={18} />
            </button>
          )}
        </span>
      </label>
      {message ? <small className="cc-err" role="alert">{message}</small> : hint && <small className="cc-muted">{hint}</small>}
    </div>
  );
}

/** Add user (no `user`) and Edit user (with `user`). */
export function UserForm({ user, users, designations, teams, onClose }: {
  user?: TeamUser; users: TeamUser[]; designations: Designation[] | null; teams: { id: number; name: string }[] | null; onClose: () => void;
}) {
  const { clients } = useShell();
  const [name, setName] = useState(user?.name ?? "");
  const [username, setUsername] = useState(user?.username ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<Role | "">(user?.role ?? "");
  const [designationId, setDesignationId] = useState<number | null>(user?.designationId ?? null);
  const [teamId, setTeamId] = useState<number | null>(user?.teamId ?? null);
  const [firstApprover, setFirstApprover] = useState(user?.isFirstApprover ?? false);
  const [secondApprover, setSecondApprover] = useState(user?.isSecondApprover ?? false);
  const [thirdApprover, setThirdApprover] = useState(user?.isThirdApprover ?? false);
  const [canOnboardClient, setCanOnboardClient] = useState(user?.canOnboardClient ?? false);
  const [canAddCalendarHistory, setCanAddCalendarHistory] = useState(user?.canAddCalendarHistory ?? false);
  const [userClients, setUserClients] = useState<number[]>(user?.clients ?? []);
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const [pending, setPending] = useState(false);

  const employee = role === "employee";
  const others = users.filter((u) => u.id !== user?.id);
  const usernameChanged = username !== (user?.username ?? "");
  const errors = {
    name: serverErrors.name ?? nameError(name),
    username: user ? (serverErrors.username ?? (usernameChanged ? usernameError(username, others.map((u) => u.username.toLowerCase())) : null)) : null,
    phone: serverErrors.phone ?? phoneError(phone, !user),
    email: serverErrors.email ?? (email.trim() !== (user?.email ?? "") ? emailError(email, others.map((u) => u.email.toLowerCase()).filter(Boolean)) : null),
    password: serverErrors.password ?? (user ? null : passwordError(password)),
    role: !role ? "Select a role." : null,
  };
  /** Set a field and drop the server's message about it. */
  const edit = (key: string, set: (v: string) => void) => (v: string) => { set(v); setError(null); setServerErrors(({ [key]: _gone, ...rest }) => rest); };

  // Cascade: selecting a Team filters Designations to that team.
  const teamOf = (id: number | null) => designations?.find((d) => d.id === id)?.teamId ?? null;
  const teamOptions = teams ?? [];
  const designationOptions = (designations ?? []).filter((d) => !teamId || d.teamId === teamId || d.id === designationId);
  const toggleClient = (id: number) => setUserClients((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setTried(true);
    setError(null);
    if (Object.values(errors).some(Boolean)) return;
    setPending(true);
    const body = {
      role,
      phone: phone.trim(),
      designationId: employee ? designationId : null,
      teamId: employee ? teamId : null,
      isFirstApprover: employee && firstApprover,
      isSecondApprover: !employee && secondApprover,
      isThirdApprover: !employee && thirdApprover,
      canOnboardClient,
      canAddCalendarHistory,
      clients: employee ? userClients : undefined
    };
    try {
      if (user) {
        await api.updateUser(user.id, {
          ...body,
          ...(name.trim() !== user.name ? { name: name.trim() } : {}),
          ...(usernameChanged ? { username } : {}),
          ...(email.trim() !== user.email ? { email: email.trim() } : {})
        });
      } else {
        const autoUsername = generateUsername(name, phone, others.map((u) => u.username.toLowerCase()));
        await api.createUser({ ...body, name: name.trim(), username: autoUsername, email: email.trim(), password });
      }
      toast(user ? "User updated" : "User added");
      refreshAll();
      onClose();
    } catch (err) {
      const fields = err instanceof ApiError ? err.fields ?? {} : {};
      const shown = Object.fromEntries(Object.entries(fields).filter(([k]) => k in errors));
      setServerErrors(shown);
      if (!Object.keys(shown).length) setError((err as Error).message);
    } finally {
      setPending(false);
    }
  }

  const permission = (label: string, on: boolean, set: (v: boolean) => void) => (
    <label className="tm-person"><input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} /><span>{label}</span></label>
  );

  return (
    <Modal title={user ? `Edit ${user.name}` : "Add user"} onClose={onClose}>
      <form onSubmit={save} className="cc-modal-body" noValidate>
        <div className="tm-user-grid">
          <TextField label="Full name *" placeholder="Enter full name" value={name} onChange={edit("name", setName)} error={errors.name} force={tried} maxLength={150} />
          {user && (
            <TextField label="Username" placeholder="Enter username" value={username} onChange={edit("username", (v) => setUsername(v.toLowerCase()))} error={errors.username} force={tried || !!serverErrors.username}
              disabled autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={150} />
          )}
          <TextField label={user ? "Contact number" : "Contact number *"} type="tel" placeholder="Enter contact number" value={phone} onChange={(v) => edit("phone", setPhone)(v.replace(/[^0-9+()]/g, ""))} error={errors.phone} force={tried || !!serverErrors.phone} autoComplete="off" maxLength={15} />
          <TextField label="Email" type="email" placeholder="Enter email address" value={email} onChange={edit("email", setEmail)} error={errors.email} force={tried || !!serverErrors.email} autoComplete="off" maxLength={254} />
          {!user && <TextField label="Temporary password *" password placeholder="Enter temporary password" value={password} onChange={edit("password", setPassword)} error={errors.password} force={tried || !!serverErrors.password} hint={PASSWORD_HINT} autoComplete="new-password" />}
          <label className="cc-field">Role *
            <select className="cc-select" value={role} onChange={(e) => { setRole(e.target.value as Role | ""); setError(null); }}>
              <option value="">Select role</option>
              <option value="employee">Employee</option><option value="manager">Manager</option><option value="admin">Admin</option>
            </select>
            {tried && errors.role && <small className="cc-err" role="alert">{errors.role}</small>}
          </label>
          {employee && (
            <label className="cc-field">Team
              <select className="cc-select" value={teamId ?? ""} onChange={(e) => {
                const nextTeamId = Number(e.target.value) || null;
                setTeamId(nextTeamId);
                if (designationId && teamOf(designationId) !== nextTeamId) setDesignationId(null);
              }}>
                <option value="">Select team</option>
                {teamOptions.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </label>
          )}
          {employee && (
            <label className="cc-field">Designation
              <select className="cc-select" value={designationId ?? ""} onChange={(e) => {
                const id = Number(e.target.value) || null;
                setDesignationId(id);
                if (id && !teamId) setTeamId(teamOf(id));
              }}>
                <option value="">Select designation</option>
                {designationOptions.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </label>
          )}
        </div>
        <fieldset className="tm-people">
          <legend style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%" }}>
            <span>Permissions</span>
            <label className="tm-person" style={{ fontWeight: 500, fontSize: 12.5, margin: 0 }}>
              <input
                type="checkbox"
                checked={employee ? (firstApprover && canOnboardClient && canAddCalendarHistory) : (secondApprover && thirdApprover && canOnboardClient && canAddCalendarHistory)}
                onChange={(e) => {
                  const on = e.target.checked;
                  if (employee) setFirstApprover(on);
                  else { setSecondApprover(on); setThirdApprover(on); }
                  setCanOnboardClient(on);
                  setCanAddCalendarHistory(on);
                }}
              />
              <span>Select all</span>
            </label>
          </legend>
          {employee && permission("First approval", firstApprover, setFirstApprover)}
          {!employee && permission("Second approval", secondApprover, setSecondApprover)}
          {!employee && permission("Third approval", thirdApprover, setThirdApprover)}
          {permission("Can onboard client", canOnboardClient, setCanOnboardClient)}
          {permission("Can add client calendar history", canAddCalendarHistory, setCanAddCalendarHistory)}
        </fieldset>
        {employee && (
          <fieldset className="tm-people">
            <legend style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%" }}>
              <span>Works on these clients</span>
              {clients.length > 0 && (
                <label className="tm-person" style={{ fontWeight: 500, fontSize: 12.5, margin: 0 }}>
                  <input
                    type="checkbox"
                    checked={clients.every((c) => userClients.includes(c.id))}
                    onChange={(e) => setUserClients(e.target.checked ? clients.map((c) => c.id) : [])}
                  />
                  <span>Select all</span>
                </label>
              )}
            </legend>
            {clients.map((c) => <label key={c.id} className="tm-person"><input type="checkbox" checked={userClients.includes(c.id)} onChange={() => toggleClient(c.id)} /><span>{c.name}</span></label>)}
          </fieldset>
        )}
        {error && <div className="cc-alert cc-alert-danger" role="alert">{error}</div>}
        <div className="cc-modal-foot cc-modal-foot-inline">
          <button type="button" className="cc-btn" onClick={onClose}>Cancel</button>
          <button className="cc-btn cc-btn-primary" disabled={pending}>{pending ? "Saving…" : user ? "Save" : "Add user"}</button>
        </div>
      </form>
    </Modal>
  );
}

export function ResetPasswordModal({ user, onClose }: { user: TeamUser; onClose: () => void }) {
  const [password, setPassword] = useState("");
  const [serverError, setServerError] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);
  const invalid = passwordError(password);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setTried(true);
    if (invalid) return;
    setPending(true);
    try {
      await api.updateUser(user.id, { password });
      setDone(true);
    } catch (err) {
      setServerError((err as Error).message);
      setPending(false);
    }
  }
  if (done) return (
    <Modal title="Password updated" onClose={onClose} footer={<><span className="cc-spacer" /><button type="button" className="cc-btn cc-btn-primary" autoFocus onClick={onClose}>OK</button></>}>
      <div className="cc-modal-body" role="status">
        <p style={{ margin: 0 }}>The password for <b>{user.name}</b> (@{user.username}) was changed. The old password no longer works, so share the new one with them.</p>
      </div>
    </Modal>
  );
  return (
    <Modal title={`Reset password · ${user.name}`} onClose={onClose}>
      <form onSubmit={save} className="cc-modal-body" noValidate>
        <TextField label="New password" password value={password} onChange={(v) => { setPassword(v); setServerError(null); }} error={serverError ?? invalid}
          force={tried} hint={PASSWORD_HINT} autoComplete="new-password" />
        <div className="cc-modal-foot cc-modal-foot-inline">
          <button type="button" className="cc-btn" onClick={onClose}>Cancel</button>
          <button className="cc-btn cc-btn-primary" disabled={pending}>{pending ? "Updating…" : "Update password"}</button>
        </div>
      </form>
    </Modal>
  );
}

export function DeleteUserModal({ user, onClose }: { user: TeamUser; onClose: () => void }) {
  const [pending, setPending] = useState(false);
  async function remove() {
    setPending(true);
    try {
      await api.deleteUser(user.id);
      toast("User deleted");
      refreshAll();
      onClose();
    } catch (err) {
      toast((err as Error).message, "error");
      setPending(false);
    }
  }
  return (
    <Modal title={`Delete ${user.name}?`} onClose={onClose} footer={
      <>
        <button type="button" className="cc-btn" onClick={onClose}>Cancel</button>
        <button type="button" className="cc-btn cc-btn-danger-solid" disabled={pending} onClick={remove}>{pending ? "Deleting…" : "Confirm Delete"}</button>
      </>
    }>
      <div className="cc-modal-body">
        <p style={{ margin: 0 }}>You are about to remove this user permanently. Would you like to continue?</p>
        <small className="cc-muted">Their tasks, comments and messages stay, but no longer show their name. Their tracked time is deleted.</small>
      </div>
    </Modal>
  );
}
