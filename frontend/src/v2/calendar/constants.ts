import type { Platform, Role, Status } from "./types";

export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** label, background, text — same values as the canvas design */
export const STATUS: Record<Status, { label: string; bg: string; fg: string }> = {
  draft: { label: "Draft", bg: "#F2F4F7", fg: "#344054" },
  progress: { label: "In progress", bg: "#EFF8FF", fg: "#175CD3" },
  tl: { label: "TL review", bg: "#FFFAEB", fg: "#B54708" },
  changes: { label: "Changes requested", bg: "#FEF3F2", fg: "#B42318" },
  admin: { label: "Admin review", bg: "#FFF6ED", fg: "#C4320A" },
  client: { label: "Client review", bg: "#ECFDFF", fg: "#0E7490" },
  approved: { label: "Scheduled", bg: "#ECFDF3", fg: "#067647" },
  posted: { label: "Posted", bg: "#F4F3FF", fg: "#5925DC" }
};

export const statusLabel = (s: Status, role: Role) => (role === "client" && s === "client" ? "Needs your review" : STATUS[s].label);

export const PLATFORM: Record<Platform, { name: string; color: string }> = {
  ig: { name: "Instagram", color: "#C1215B" },
  fb: { name: "Facebook", color: "#1659C7" },
  yt: { name: "YouTube", color: "#B42318" },
  gb: { name: "Google Business", color: "#1E7E34" },
  wb: { name: "Website", color: "#475467" }
};

/** Approval bar: Editor → Review → Admin → Client */
export const STEP_LEVEL: Record<Status, number> = { draft: 0, progress: 0, changes: 0, tl: 1, admin: 2, client: 3, approved: 4, posted: 4 };

export const POST_STATUSES: Status[] = ["approved", "posted"];
export const REVIEW_STATUSES: Status[] = ["tl", "admin", "client"];
export const PRODUCTION_STATUSES: Status[] = ["draft", "progress", "changes"];
export const CLIENT_VISIBLE: Status[] = ["client", "approved", "posted"];

/** Sidebar items per role */
export const NAV: Record<Role, { label: string; href: string }[]> = {
  admin: [{ label: "Overview", href: "/admin" }, { label: "Clients", href: "/clients" }, { label: "Content calendar", href: "/calendar" }, { label: "Approvals", href: "/approvals" }, { label: "Team", href: "/team" }, { label: "Reports", href: "/reports" }],
  manager: [{ label: "Overview", href: "/admin" }, { label: "Clients", href: "/clients" }, { label: "Content calendar", href: "/calendar" }, { label: "Approvals", href: "/approvals" }, { label: "Reports", href: "/reports" }],
  employee: [{ label: "My tasks", href: "/tasks" }, { label: "Content calendar", href: "/calendar" }, { label: "Messages", href: "/messages" }],
  client: [{ label: "Content calendar", href: "/calendar" }, { label: "To review", href: "/portal" }, { label: "Reports", href: "/reports" }]
};
