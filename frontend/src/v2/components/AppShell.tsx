import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router";
import { useAuth } from "../auth/AuthContext";
import { api } from "../lib/api";
import type { ClientSummary } from "../types";
import { ConfirmModal } from "./ConfirmModal";
import { Avatar, Icon, type IconName } from "./ui";

type NormRole = "admin" | "manager" | "employee" | "client";

function normRole(role?: string, isSuperuser?: boolean): NormRole {
  if (isSuperuser) return "admin";
  const r = (role ?? "").toLowerCase();
  if (r === "manager") return "manager";
  if (r === "employee" || r === "designer" || r === "editor" || r === "writer" || r === "teamlead") return "employee";
  if (r === "client") return "client";
  return "admin";
}

interface NavItem {
  icon: IconName;
  label: string;
  to: string;
  badge?: { text: string; bg: string; color: string };
  dot?: boolean;
}

interface NavSection {
  title?: string;
  items: NavItem[];
}

const ROLE_SECTIONS: Record<NormRole, NavSection[]> = {
  admin: [
    {
      title: "Workspace",
      items: [
        { icon: "dashboard", label: "Overview", to: "/v2/admin" },
        { icon: "clients", label: "Clients", to: "/v2/onboarding" },
        { icon: "calendar", label: "Content calendar", to: "/v2/calendar" },
        { icon: "approvals", label: "Approvals", to: "/v2/admin#queue" },
        { icon: "tasks", label: "All tasks", to: "/v2/calendar?view=day" },
        { icon: "clients", label: "Team", to: "/v2/admin#team" },
        { icon: "dashboard", label: "Reports", to: "/v2/admin#reports" },
      ],
    },
    {
      title: "Content",
      items: [
        { icon: "clients", label: "Asset library", to: "/v2/calendar#assets" },
        { icon: "tasks", label: "Templates", to: "/v2/calendar#templates" },
      ],
    },
    {
      title: "Administration",
      items: [
        { icon: "clients", label: "Users & roles", to: "/v2/users" },
        { icon: "tasks", label: "Billing", to: "/v2/admin#billing" },
        { icon: "tasks", label: "Settings", to: "/v2/admin#settings" },
      ],
    },
  ],
  manager: [
    {
      title: "Workspace",
      items: [
        { icon: "dashboard", label: "Overview", to: "/v2/admin" },
        { icon: "clients", label: "My clients", to: "/v2/onboarding" },
        { icon: "calendar", label: "Content calendar", to: "/v2/calendar" },
        { icon: "approvals", label: "Approvals", to: "/v2/admin#queue" },
        { icon: "clients", label: "Team workload", to: "/v2/admin#team" },
        { icon: "dashboard", label: "Reports", to: "/v2/admin#reports" },
      ],
    },
    {
      title: "Content",
      items: [
        { icon: "clients", label: "Asset library", to: "/v2/calendar#assets" },
        { icon: "tasks", label: "Templates", to: "/v2/calendar#templates" },
      ],
    },
  ],
  employee: [
    {
      title: "My work",
      items: [
        { icon: "tasks", label: "My tasks", to: "/v2/calendar?mine=1" },
        { icon: "approvals", label: "Changes requested", to: "/v2/calendar?mine=1&status=changes" },
        { icon: "calendar", label: "Content calendar", to: "/v2/calendar" },
        { icon: "clients", label: "Messages", to: "/v2/calendar#messages" },
        { icon: "tasks", label: "Asset library", to: "/v2/calendar#assets" },
      ],
    },
  ],
  client: [
    {
      items: [
        { icon: "dashboard", label: "Home", to: "/v2/portal" },
        { icon: "approvals", label: "To review", to: "/v2/portal#review" },
        { icon: "calendar", label: "Content calendar", to: "/v2/calendar" },
        { icon: "tasks", label: "Posted content", to: "/v2/portal#posted" },
        { icon: "dashboard", label: "Monthly reports", to: "/v2/portal#reports" },
        { icon: "clients", label: "Brand files", to: "/v2/portal#brand" },
      ],
    },
  ],
};

const ROLE_SUBTITLE: Record<NormRole, string> = {
  admin: "Admin",
  manager: "Manager",
  employee: "Creative team",
  client: "Client",
};

/** Sidebar + topbar for all roles (admin, manager, employee, client). */
export function AppShell() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [navOpen, setNavOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem("cc_sidebar_collapsed") === "1");
  const [clients, setClients] = useState<ClientSummary[]>([]);
  const [confirmLogout, setConfirmLogout] = useState(false);

  useEffect(() => { api.clients().then((res) => setClients(Array.isArray(res) ? res : [])).catch(() => setClients([])); }, []);

  useEffect(() => setNavOpen(false), [location.pathname, location.search]);
  useEffect(() => {
    document.body.classList.toggle("nav-open", navOpen);
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setNavOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navOpen]);

  const toggleCollapse = () => {
    setCollapsed((c) => {
      const next = !c;
      localStorage.setItem("cc_sidebar_collapsed", next ? "1" : "0");
      return next;
    });
  };

  if (!user) return null;
  const role = normRole(user.role, (user as unknown as { is_superuser?: boolean }).is_superuser);
  const sections = ROLE_SECTIONS[role];

  return (
    <>
      <div className="overlay" aria-hidden="true" onClick={() => { setNavOpen(false); document.body.classList.remove("chat-open"); }} />
      <div className="app">
        <aside
          className="sidebar"
          id="sidebar"
          aria-label="Main navigation"
          style={collapsed ? { width: 76, padding: "18px 8px", alignItems: "center" } : { width: 260 }}
        >
          {/* Brand + Collapse */}
          <div style={{ display: "flex", alignItems: "center", gap: 10, padding: collapsed ? "0 0 16px" : "0 6px 14px", width: "100%", justifyContent: collapsed ? "center" : "space-between" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
              <img src="/logo.png" alt="connectCRM" style={{ width: 32, height: 32, borderRadius: 8, flexShrink: 0 }} />
              {!collapsed && (
                <div style={{ minWidth: 0 }}>
                  <div style={{ font: "500 17px 'Space Grotesk', sans-serif", letterSpacing: "-0.02em" }}>
                    connect<b style={{ color: "#4F46E5" }}>CRM</b>
                  </div>
                  <div style={{ fontSize: 11, fontWeight: 600, letterSpacing: ".06em", textTransform: "uppercase", color: "#667085" }}>
                    {ROLE_SUBTITLE[role]}
                  </div>
                </div>
              )}
            </div>
            {!collapsed && (
              <button
                type="button"
                onClick={toggleCollapse}
                aria-label="Collapse sidebar"
                style={{ border: 0, background: "none", color: "#98A2B3", width: 30, height: 30, borderRadius: 8, cursor: "pointer" }}
              >
                «
              </button>
            )}
          </div>

          {collapsed && (
            <button
              type="button"
              onClick={toggleCollapse}
              aria-label="Expand sidebar"
              title="Expand sidebar"
              style={{ border: 0, background: "none", color: "#98A2B3", width: 36, height: 28, borderRadius: 8, cursor: "pointer", marginBottom: 6 }}
            >
              »
            </button>
          )}

          {/* Client workspace pill */}
          {role === "client" && !collapsed && (
            <div style={{ display: "flex", alignItems: "center", gap: 10, padding: 10, marginBottom: 8, background: "#FDF4EC", borderRadius: 12, width: "100%" }}>
              <span style={{ width: 34, height: 34, borderRadius: 9, background: "#7A2E0E", color: "#FDE7C9", font: "700 13px 'Space Grotesk', sans-serif", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>BH</span>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 13.5, fontWeight: 600 }}>Brew Haven Café</div>
                <div style={{ fontSize: 12, color: "#7A2E0E" }}>Client workspace</div>
              </div>
            </div>
          )}

          {/* Role Sections */}
          <nav style={{ display: "flex", flexDirection: "column", gap: 2, width: "100%", flex: 1, overflowY: "auto" }}>
            {sections.map((sec, sIdx) => (
              <div key={sIdx} style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                {sec.title && !collapsed && (
                  <span style={{ fontSize: 11, fontWeight: 600, letterSpacing: ".06em", textTransform: "uppercase", color: "#667085", padding: "12px 10px 4px" }}>
                    {sec.title}
                  </span>
                )}
                {sec.items.map((item) => {
                  const currentFull = `${location.pathname}${location.search}${location.hash}`;
                  const isExact = currentFull === item.to || (!item.to.includes("#") && !item.to.includes("?") && location.pathname === item.to && !location.hash && !location.search);
                  return (
                  <NavLink
                    key={item.label}
                    to={item.to}
                    title={collapsed ? item.label : undefined}
                    className={() => `nav-link${isExact ? " is-active" : ""}`}
                    style={collapsed ? { justifyContent: "center", padding: "10px 0" } : undefined}
                  >
                    <Icon name={item.icon} />
                    {!collapsed && <span>{item.label}</span>}
                    {!collapsed && (item.label === "Clients" || item.label === "My clients") && clients.length > 0 && (
                      <span style={{ marginLeft: "auto", fontSize: 12, fontWeight: 600, borderRadius: 999, padding: "1px 8px", background: "#F2F4F7", color: "#344054" }}>
                        {clients.length}
                      </span>
                    )}
                    {!collapsed && item.badge && (
                      <span style={{ marginLeft: "auto", fontSize: 12, fontWeight: 600, borderRadius: 999, padding: "1px 8px", background: item.badge.bg, color: item.badge.color }}>
                        {item.badge.text}
                      </span>
                    )}
                    {!collapsed && item.dot && (
                      <span aria-label="unread" style={{ marginLeft: "auto", width: 8, height: 8, borderRadius: 999, background: "#F79009" }} />
                    )}
                  </NavLink>
                  );
                })}
              </div>
            ))}

            {/* Employee: My clients (from backend) */}
            {role === "employee" && !collapsed && clients.length > 0 && (
              <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                <span style={{ fontSize: 11, fontWeight: 600, letterSpacing: ".06em", textTransform: "uppercase", color: "#667085", padding: "12px 10px 4px" }}>
                  My clients
                </span>
                {clients.map((c) => (
                  <NavLink key={c.id} to={`/v2/calendar?client=${c.id}`} className="nav-link">
                    <span style={{ width: 20, height: 20, borderRadius: 6, background: c.color || "#4F46E5", color: "#fff", fontSize: 9.5, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                      {c.initials || c.name.slice(0, 2).toUpperCase()}
                    </span>
                    <span>{c.name}</span>
                  </NavLink>
                ))}
              </div>
            )}

            <div style={{ flex: 1, minHeight: 12 }} />

            {/* Manager: My settings */}
            {role === "manager" && (
              <NavLink to="/v2/admin#settings" title={collapsed ? "My settings" : undefined} className="nav-link" style={collapsed ? { justifyContent: "center", padding: "10px 0" } : undefined}>
                <Icon name="tasks" />
                {!collapsed && <span>My settings</span>}
              </NavLink>
            )}

            {/* Help centre / Help */}
            <NavLink to="/v2/admin#help" title={collapsed ? (role === "client" ? "Help" : "Help centre") : undefined} className="nav-link" style={collapsed ? { justifyContent: "center", padding: "10px 0" } : undefined}>
              <Icon name="approvals" />
              {!collapsed && <span>{role === "client" ? "Help" : "Help centre"}</span>}
            </NavLink>
          </nav>

          {/* User Card */}
          <div style={{ display: "flex", alignItems: "center", gap: 10, padding: collapsed ? 6 : 10, border: "1px solid #E4E7EC", borderRadius: 12, width: "100%", justifyContent: collapsed ? "center" : "flex-start" }}>
            <Avatar initials={user.initials || (user.name || user.username || "U").slice(0, 2).toUpperCase()} color={user.color || "#4F46E5"} />
            {!collapsed && (
              <>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {user.name || user.username}
                  </div>
                  <div style={{ fontSize: 12, color: "#667085" }}>{user.roleLabel || ROLE_SUBTITLE[role]}</div>
                </div>
                <button
                  type="button"
                  onClick={() => setConfirmLogout(true)}
                  aria-label="Sign out"
                  title="Sign out"
                  style={{ border: 0, background: "none", color: "#667085", cursor: "pointer", padding: 4 }}
                >
                  <Icon name="logout" />
                </button>
              </>
            )}
          </div>
        </aside>

        <div className="main">
          <header className="topbar">
            <button type="button" className="hamburger" aria-label="Open menu" onClick={() => setNavOpen(true)}>
              <Icon name="menu" />
            </button>
            <button
              type="button"
              onClick={() => navigate(-1)}
              style={{
                minHeight: 34,
                padding: "0 12px",
                borderRadius: 8,
                border: "1px solid #E4E7EC",
                background: "#fff",
                color: "#344054",
                fontSize: 13,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              ← Back
            </button>
            <div className="spacer" />
          </header>
          <main className="content">
            <Outlet />
          </main>
        </div>
      </div>
      <ConfirmModal
        open={confirmLogout}
        title="Sign out?"
        message="Are you sure you want to sign out of your ConnectCRM workspace?"
        confirmLabel="Sign out"
        onCancel={() => setConfirmLogout(false)}
        onConfirm={() => {
          setConfirmLogout(false);
          logout();
        }}
      />
    </>
  );
}
