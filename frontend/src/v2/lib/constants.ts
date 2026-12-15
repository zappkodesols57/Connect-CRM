import type { Platform, Role, Status } from "../types";

export const STATUS_LABEL: Record<Status, string> = {
  draft: "Draft",
  progress: "In progress",
  tl: "TL review",
  changes: "Changes requested",
  admin: "Admin review",
  client: "Client review",
  approved: "Approved",
  posted: "Posted"
};

export const PLATFORM_LABEL: Record<Platform, string> = {
  ig: "Instagram",
  fb: "Facebook",
  yt: "YouTube",
  gb: "Google Business",
  wb: "Website / Blog"
};

/** How far along the Editor → TL → Admin → Client bar a status is (0–4). */
export const STEP_LEVEL: Record<Status, number> = {
  draft: 0, progress: 0, changes: 0, tl: 1, admin: 2, client: 3, approved: 4, posted: 4
};

/** Landing page after login, per role. */
export const ROLE_HOME: Record<Role, string> = {
  admin: "/v2/admin",
  manager: "/v2/admin",
  teamlead: "/v2/calendar",
  designer: "/v2/calendar?mine=1",
  editor: "/v2/calendar?mine=1",
  writer: "/v2/calendar?mine=1",
  client: "/v2/portal"
};

export const INTERNAL_ROLES: Role[] = ["admin", "manager", "teamlead", "designer", "editor", "writer"];
export const MANAGERS: Role[] = ["admin", "manager"];
export const LEADS: Role[] = ["admin", "manager", "teamlead"];

export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
