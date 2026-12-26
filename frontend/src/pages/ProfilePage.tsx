import { useState } from "react";
import { useNavigate } from "react-router";
import { useAuth, useMe } from "../auth/AuthContext";
import { Avatar } from "../components/ui";
import { toast } from "../components/Toast";
import { Header } from "../layout/AppShell";
import { api } from "../lib/api";
import { PASSWORD_HINT, passwordError } from "../lib/userRules";
import { TextField } from "./TeamUserForms";

export default function ProfilePage() {
  const me = useMe();
  const { logout } = useAuth();
  const nav = useNavigate();

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwTried, setPwTried] = useState(false);
  const [pwSaving, setPwSaving] = useState(false);

  const pwErr = passwordError(newPassword);
  const confirmErr = !confirmPassword ? "Confirm your new password." : newPassword !== confirmPassword ? "Passwords do not match." : null;

  async function handlePasswordChange(e: React.FormEvent) {
    e.preventDefault();
    setPwTried(true);
    if (pwErr || confirmErr) return;
    setPwSaving(true);
    try {
      await api.updateUser(me.id, { password: newPassword });
      setNewPassword("");
      setConfirmPassword("");
      setPwTried(false);
      toast("Password updated");
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setPwSaving(false);
    }
  }

  return (
    <>
      <Header crumb="Account" title="Profile & Settings" />
      <div className="cc-content" style={{ maxWidth: 920, display: "flex", flexDirection: "column", gap: 18 }}>
        <section className="cc-card" style={{ padding: 20, display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 14 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <Avatar u={me} size={52} />
            <div>
              <h2 style={{ margin: 0, fontSize: 18 }}>{me.name}</h2>
              <div className="cc-muted cc-small">@{me.username} · {me.roleLabel}</div>
            </div>
          </div>
          <button
            type="button"
            className="cc-btn cc-btn-danger"
            onClick={async () => {
              await logout();
              nav("/login");
            }}
          >
            Sign out
          </button>
        </section>

        <section className="cc-card" style={{ padding: 20 }}>
          <h3 style={{ margin: "0 0 14px" }}>Personal &amp; Contact Details</h3>
          <div className="tm-user-grid" style={{ gap: 12 }}>
            <div style={{ background: "#F9FAFB", border: "1px solid #EAECF0", borderRadius: 10, padding: "10px 12px" }}>
              <small className="cc-muted">Full name</small>
              <div style={{ fontWeight: 600, marginTop: 2 }}>{me.name}</div>
            </div>
            <div style={{ background: "#F9FAFB", border: "1px solid #EAECF0", borderRadius: 10, padding: "10px 12px" }}>
              <small className="cc-muted">Username</small>
              <div style={{ fontWeight: 600, marginTop: 2 }}>@{me.username}</div>
            </div>
            <div style={{ background: "#F9FAFB", border: "1px solid #EAECF0", borderRadius: 10, padding: "10px 12px" }}>
              <small className="cc-muted">Email</small>
              <div style={{ fontWeight: 600, marginTop: 2 }}>{me.email || "—"}</div>
            </div>
            <div style={{ background: "#F9FAFB", border: "1px solid #EAECF0", borderRadius: 10, padding: "10px 12px" }}>
              <small className="cc-muted">Role</small>
              <div style={{ fontWeight: 600, marginTop: 2, textTransform: "capitalize" }}>{me.role}</div>
            </div>
          </div>
        </section>

        <section className="cc-card" style={{ padding: 20 }}>
          <h3 style={{ margin: "0 0 14px" }}>Change Password</h3>
          <form onSubmit={handlePasswordChange} style={{ display: "flex", flexDirection: "column", gap: 12, maxWidth: 420 }} noValidate>
            <TextField
              label="New password *"
              password
              placeholder="Enter new password"
              value={newPassword}
              onChange={setNewPassword}
              error={pwErr}
              force={pwTried}
              hint={PASSWORD_HINT}
              autoComplete="new-password"
            />
            <TextField
              label="Confirm new password *"
              password
              placeholder="Confirm new password"
              value={confirmPassword}
              onChange={setConfirmPassword}
              error={confirmErr}
              force={pwTried}
              autoComplete="new-password"
            />
            <div>
              <button type="submit" className="cc-btn cc-btn-primary" disabled={pwSaving}>
                {pwSaving ? "Updating…" : "Update password"}
              </button>
            </div>
          </form>
        </section>
      </div>
    </>
  );
}
