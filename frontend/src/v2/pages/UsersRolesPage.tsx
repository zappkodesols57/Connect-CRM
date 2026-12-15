import { useEffect, useState } from "react";
import { apiFetch } from "../../api/http";
import { api } from "../lib/api";
import type { ClientSummary } from "../types";

interface UserRow {
  id: number;
  username: string;
  email?: string;
  name?: string;
  role: string;
  designation?: string;
  mobile_number?: string;
  is_active?: boolean;
}

const DESIGNATIONS = ["Designer", "Video Editor", "Creative Team", "Content Writer", "Team Lead"];

export default function UsersRolesPage() {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [clients, setClients] = useState<ClientSummary[]>([]);
  const [loading, setLoading] = useState(true);

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [mobile, setMobile] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [role, setRole] = useState<"ADMIN" | "MANAGER" | "EMPLOYEE" | "CLIENT">("EMPLOYEE");
  const [designation, setDesignation] = useState("Designer");
  const [assignedClients, setAssignedClients] = useState<number[]>([]);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const [uRes, cRes] = await Promise.allSettled([
        apiFetch("/api/auth/team-members/").then((r) => (r.ok ? r.json() : [])),
        api.clients(),
      ]);
      const uRaw = uRes.status === "fulfilled" ? uRes.value : [];
      setUsers(Array.isArray(uRaw) ? uRaw : Array.isArray(uRaw?.results) ? uRaw.results : []);
      setClients(cRes.status === "fulfilled" && Array.isArray(cRes.value) ? cRes.value : []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const toggleClient = (id: number) => {
    setAssignedClients((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) return;
    setSaving(true);
    setMsg(null);
    try {
      const endpoint = role === "CLIENT" ? "/api/auth/client-users/" : "/api/auth/team-members/";
      const payload: Record<string, unknown> = {
        username: username.trim(),
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        email: email.trim(),
        mobile_number: mobile.trim(),
        password,
        role,
      };
      if (role === "EMPLOYEE") {
        payload.designation = designation;
        payload.clients = assignedClients;
      } else if (role === "CLIENT" && assignedClients.length > 0) {
        payload.client = assignedClients[0];
      }

      const res = await apiFetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        setFirstName("");
        setLastName("");
        setUsername("");
        setEmail("");
        setMobile("");
        setPassword("");
        setAssignedClients([]);
        setMsg({ type: "success", text: "User created successfully!" });
        loadData();
      } else {
        const err = await res.json().catch(() => ({}));
        const firstFieldErr = Object.entries(err || {})
          .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(", ") : String(v)}`)
          .join(" · ");
        setMsg({ type: "error", text: err?.detail || firstFieldErr || "Could not create user. Please check the fields." });
      }
    } catch (err) {
      setMsg({ type: "error", text: (err as Error)?.message || "Unable to reach server." });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ fontFamily: "'Inter', system-ui, sans-serif", color: "#0F172A", display: "flex", flexDirection: "column", gap: 20 }}>
      <div>
        <h1 style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 26, fontWeight: 700, margin: 0 }}>
          Users & roles
        </h1>
        <p style={{ fontSize: 14, color: "#667085", margin: "4px 0 0" }}>
          Create team or client accounts, assign roles, designations, and client access.
        </p>
      </div>

      {msg && (
        <div
          style={{
            padding: "10px 14px",
            borderRadius: 10,
            background: msg.type === "success" ? "#ECFDF3" : "#FEF3F2",
            color: msg.type === "success" ? "#067647" : "#B42318",
            border: `1px solid ${msg.type === "success" ? "#ABEFC6" : "#FDA29B"}`,
            fontSize: 13,
            fontWeight: 600,
          }}
        >
          {msg.text}
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 20, alignItems: "start" }}>
        {/* Create User Form */}
        <form onSubmit={handleSubmit} style={{ background: "#fff", border: "1px solid #E4E7EC", borderRadius: 14, padding: 20, display: "flex", flexDirection: "column", gap: 14 }}>
          <h2 style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 17, fontWeight: 600, margin: 0 }}>Create user</h2>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <label style={{ fontSize: 13, fontWeight: 500 }}>
              First name *
              <input
                required
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="e.g. Neha"
                style={{ marginTop: 6, width: "100%", minHeight: 40, borderRadius: 10, border: "1px solid #D0D5DD", padding: "0 12px" }}
              />
            </label>

            <label style={{ fontSize: 13, fontWeight: 500 }}>
              Last name
              <input
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder="e.g. Kapoor"
                style={{ marginTop: 6, width: "100%", minHeight: 40, borderRadius: 10, border: "1px solid #D0D5DD", padding: "0 12px" }}
              />
            </label>
          </div>

          <label style={{ fontSize: 13, fontWeight: 500 }}>
            Username * (for login)
            <input
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="e.g. neha.kapoor"
              style={{ marginTop: 6, width: "100%", minHeight: 40, borderRadius: 10, border: "1px solid #D0D5DD", padding: "0 12px" }}
            />
          </label>

          <label style={{ fontSize: 13, fontWeight: 500 }}>
            Email
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="neha@agency.com"
              style={{ marginTop: 6, width: "100%", minHeight: 40, borderRadius: 10, border: "1px solid #D0D5DD", padding: "0 12px" }}
            />
          </label>

          <label style={{ fontSize: 13, fontWeight: 500 }}>
            Mobile number
            <input
              type="tel"
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              placeholder="9876543210"
              style={{ marginTop: 6, width: "100%", minHeight: 40, borderRadius: 10, border: "1px solid #D0D5DD", padding: "0 12px" }}
            />
          </label>

          <div style={{ fontSize: 13, fontWeight: 500 }}>
            <label htmlFor="ur-password">Password *</label>
            <div style={{ position: "relative", marginTop: 6 }}>
              <input
                id="ur-password"
                required
                type={showPw ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                style={{ width: "100%", minHeight: 40, borderRadius: 10, border: "1px solid #D0D5DD", padding: "0 60px 0 12px" }}
              />
              <button
                type="button"
                onClick={() => setShowPw((s) => !s)}
                style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)", border: 0, background: "none", fontSize: 12, fontWeight: 600, color: "#4F46E5", cursor: "pointer" }}
              >
                {showPw ? "Hide" : "Show"}
              </button>
            </div>
          </div>

          <label style={{ fontSize: 13, fontWeight: 500 }}>
            Role *
            <select
              value={role}
              onChange={(e) => {
                setRole(e.target.value as typeof role);
                setAssignedClients([]);
              }}
              style={{ marginTop: 6, width: "100%", minHeight: 40, borderRadius: 10, border: "1px solid #D0D5DD", padding: "0 12px", background: "#fff" }}
            >
              <option value="ADMIN">Admin</option>
              <option value="MANAGER">Manager</option>
              <option value="EMPLOYEE">Employee</option>
              <option value="CLIENT">Client</option>
            </select>
          </label>

          {role === "EMPLOYEE" && (
            <label style={{ fontSize: 13, fontWeight: 500 }}>
              Designation
              <select
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                style={{ marginTop: 6, width: "100%", minHeight: 40, borderRadius: 10, border: "1px solid #D0D5DD", padding: "0 12px", background: "#fff" }}
              >
                {DESIGNATIONS.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </label>
          )}

          {(role === "EMPLOYEE" || role === "CLIENT") && (
            <div style={{ fontSize: 13, fontWeight: 500 }}>
              <span>{role === "CLIENT" ? "Assign client" : "Assign clients"}</span>
              <div style={{ marginTop: 6, display: "flex", flexWrap: "wrap", gap: 8, padding: 10, border: "1px solid #D0D5DD", borderRadius: 10, maxHeight: 120, overflowY: "auto" }}>
                {clients.length === 0 ? (
                  <span style={{ fontSize: 12, color: "#667085" }}>No clients available.</span>
                ) : (
                  clients.map((c) => {
                    const selected = assignedClients.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => (role === "CLIENT" ? setAssignedClients([c.id]) : toggleClient(c.id))}
                        style={{
                          padding: "4px 10px",
                          borderRadius: 999,
                          fontSize: 12,
                          fontWeight: 500,
                          cursor: "pointer",
                          border: `1px solid ${selected ? "#4F46E5" : "#D0D5DD"}`,
                          background: selected ? "#EEF2FF" : "#fff",
                          color: selected ? "#4338CA" : "#344054",
                        }}
                      >
                        {c.name}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            style={{ minHeight: 42, borderRadius: 10, border: 0, background: "#4F46E5", color: "#fff", fontWeight: 600, fontSize: 14, cursor: "pointer", marginTop: 4 }}
          >
            {saving ? "Creating…" : "Create user"}
          </button>
        </form>

        {/* Users List */}
        <section style={{ background: "#fff", border: "1px solid #E4E7EC", borderRadius: 14, padding: 20, display: "flex", flexDirection: "column", gap: 12 }}>
          <h2 style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 17, fontWeight: 600, margin: 0 }}>
            Team & users ({users.length})
          </h2>
          {loading ? (
            <p style={{ fontSize: 13, color: "#667085" }}>Loading users…</p>
          ) : users.length === 0 ? (
            <p style={{ fontSize: 13, color: "#667085" }}>No users found.</p>
          ) : (
            users.map((u) => (
              <div key={u.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, padding: 12, border: "1px solid #EAECF0", borderRadius: 10 }}>
                <div>
                  <div style={{ fontSize: 14, fontWeight: 600 }}>{u.name || u.username}</div>
                  <div style={{ fontSize: 12, color: "#667085" }}>
                    {u.email || u.username} {u.mobile_number ? `· ${u.mobile_number}` : ""}
                  </div>
                </div>
                <span style={{ padding: "3px 10px", borderRadius: 999, fontSize: 11.5, fontWeight: 600, background: "#EEF2FF", color: "#4338CA" }}>
                  {u.designation || u.role}
                </span>
              </div>
            ))
          )}
        </section>
      </div>
    </div>
  );
}
