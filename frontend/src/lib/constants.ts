import type { Action, ContentType, Platform, Role, Stage, TaskSummary } from "./types";

export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export const PLATFORM: Record<Platform, { name: string; short: string; color: string }> = {
  ig: { name: "Instagram", short: "IG", color: "#C1215B" },
  fb: { name: "Facebook", short: "FB", color: "#1659C7" },
  yt: { name: "YouTube", short: "YT", color: "#B42318" },
  gb: { name: "Google Business", short: "GB", color: "#1E7E34" },
  wb: { name: "Website", short: "WB", color: "#475467" },
  li: { name: "LinkedIn", short: "LI", color: "#0A66C2" },
  pi: { name: "Pinterest", short: "PI", color: "#E60023" }
};

export const CONTENT_TYPES: { key: ContentType; label: string }[] = [
  { key: "post", label: "Post" }, { key: "reel", label: "Reel" }, { key: "story", label: "Story" }, { key: "carousel", label: "Carousel" },
  { key: "video", label: "Video" }, { key: "short", label: "Short" }, { key: "blog", label: "Blog" }, { key: "banner", label: "Banner" }, { key: "offer", label: "Offer" }
];
export const typeLabel = (t: string) => CONTENT_TYPES.find((c) => c.key === t)?.label ?? t;

/** Keep in step with UPLOAD_LIMITS_MB in backend/config/settings.py. */
export const UPLOAD_LIMIT_TEXT = "Images and files up to 20 MB, videos up to 500 MB";

/** Pipeline in order (changes_requested is a side state). */
export const PIPELINE: Stage[] = ["created", "assigned", "working", "done", "approval_1", "approval_2", "approval_3", "client_approval", "posted"];

/** Visual status = stage, plus "ready" (client approved, waiting to be posted). */
export type Visual = Stage | "ready";
export const STAGE: Record<Visual, { label: string; fg: string; bg: string; solid: string }> = {
  created: { label: "Task created", fg: "#344054", bg: "#F2F4F7", solid: "#667085" },
  assigned: { label: "Assigned", fg: "#175CD3", bg: "#EFF8FF", solid: "#2E90FA" },
  working: { label: "Working", fg: "#6941C6", bg: "#F4F3FF", solid: "#7A5AF8" },
  done: { label: "Task done", fg: "#0E7490", bg: "#ECFDFF", solid: "#06AED4" },
  approval_1: { label: "First approval", fg: "#B54708", bg: "#FFFAEB", solid: "#F79009" },
  approval_2: { label: "Second approval", fg: "#C4320A", bg: "#FFF6ED", solid: "#EF6820" },
  approval_3: { label: "Third approval", fg: "#C11574", bg: "#FDF2FA", solid: "#DD2590" },
  client_approval: { label: "Client approval", fg: "#0E7490", bg: "#ECFDFF", solid: "#088AB2" },
  ready: { label: "Ready to post", fg: "#067647", bg: "#ECFDF3", solid: "#17B26A" },
  posted: { label: "Posted", fg: "#5925DC", bg: "#F4F3FF", solid: "#6938EF" },
  changes_requested: { label: "Changes requested", fg: "#B42318", bg: "#FEF3F2", solid: "#F04438" }
};
export const visual = (t: Pick<TaskSummary, "stage" | "clientApproved">): Visual =>
  t.stage === "client_approval" && t.clientApproved ? "ready" : t.stage;

/** Client users see friendlier names. */
export function stageLabel(v: Visual, role?: Role | null) {
  if (role === "client") return v === "client_approval" ? "Waiting for your review" : v === "ready" ? "Approved — scheduled" : STAGE[v].label;
  return STAGE[v].label;
}

export const LEGEND: Visual[] = ["created", "assigned", "working", "approval_1", "approval_2", "approval_3", "changes_requested", "client_approval", "ready", "posted"];

export const ACTION_LABEL: Record<Action, string> = {
  assign: "Assign", reassign: "Re-assign", start: "Start work", submit: "Submit for review", approve: "Approve",
  reject: "Reject / suggest changes", send_to_client: "Approve & send to client", client_approve: "Approve", client_changes: "Request changes", mark_posted: "Mark as posted"
};

export interface NavItem { label: string; to: string; icon: string; badge?: "approvals" | "myTasks" | "needsAssignment" }

/** Same interface for every internal user (Admin, Manager, Employee). What they can DO comes from permissions.
    Client users get the same shell with only their own pages (internal pages never exist for them). */
export function navFor(role: Role): NavItem[] {
  if (role === "client") return [
    { label: "To review", to: "/portal", icon: "check", badge: "approvals" },
    { label: "Calendar", to: "/calendar", icon: "calendar" }
  ];
  return [
    { label: "Overview", to: "/overview", icon: "home" },
    { label: "Calendar", to: "/calendar", icon: "calendar" },
    { label: "My tasks", to: "/my-tasks", icon: "tasks", badge: "myTasks" },
    { label: "Approvals", to: "/approvals", icon: "check", badge: "approvals" },
    { label: "Team chat", to: "/chat", icon: "message" },
    { label: "Team Management", to: "/team", icon: "users" }
  ];
}

export const homeFor = (role: Role) => (role === "client" ? "/portal" : "/overview");

/** Who may do the next step — shown on disabled stages. */
export const STAGE_OWNER: Partial<Record<Visual, string>> = {
  assigned: "Admin, Manager or a First approver", working: "the assignee", done: "the assignee (submit)", approval_1: "the assignee (submit)",
  approval_2: "a First approver or Manager", approval_3: "a Manager", client_approval: "the Admin", ready: "the client", posted: "Admin or Manager",
  changes_requested: "the approver of the current stage"
};
