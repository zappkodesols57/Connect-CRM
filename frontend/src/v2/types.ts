/* Shared types — these mirror the Django REST API responses (see backend/crm/serializers.py). */

export type Role = "admin" | "manager" | "teamlead" | "designer" | "editor" | "writer" | "client";
export type Status = "draft" | "progress" | "tl" | "changes" | "admin" | "client" | "approved" | "posted";
export type Platform = "ig" | "fb" | "yt" | "gb" | "wb";
export type Thread = "team" | "client";
export type ReviewAction = "submit" | "approve" | "reject";

export interface User {
  id: number;
  username: string;
  name: string;
  initials: string;
  role: Role;
  roleLabel: string;
  color: string;
  clientId: number | null; // set only for client users
}

export interface ClientSummary {
  id: number;
  name: string;
  initials: string;
  color: string;
  industry: string;
  teamLead: string;
}

export interface Quota { label: string; done: number; total: number }

export interface CalendarItem {
  id: number;
  date: string;        // YYYY-MM-DD
  platform: Platform;
  format: string;
  title: string;
  status: Status;
  assignee: string;
  due: string | null;  // YYYY-MM-DD
}

export interface CalendarResponse {
  client: ClientSummary;
  month: string;                      // YYYY-MM
  quotas: Quota[];
  events: Record<string, string>;     // { "2026-12-25": "Christmas" }
  items: CalendarItem[];
}

export interface Author { name: string; initials: string; color: string; roleLabel: string }

export interface Attachment {
  id: number;
  kind: "image" | "video" | "file";
  name: string;
  size: number;   // bytes
  url: string;
}

export interface ChatMessage {
  id: number;
  thread: Thread;
  system: boolean;
  text: string;
  link: string | null;
  author: Author | null;
  createdAt: string; // ISO
  attachments: Attachment[];
}

export interface CreativeVersion { number: number; url: string | null; uploadedAt: string }
export interface Pin { n: number; author: string; text: string }
export interface Activity { at: string; text: string }

export interface CreativeDetail {
  id: number;
  title: string;
  client: ClientSummary;
  platform: Platform;
  format: string;
  status: Status;
  postAt: string | null; // ISO
  due: string | null;
  brief: string;
  caption: string;
  hashtags: string;
  cta: string;
  specs: string;
  audio: string;
  team: { role: string; name: string }[];
  versions: CreativeVersion[];
  pins: Pin[];
  activity: Activity[];
  /** Server tells the UI which buttons this user may use */
  allowedActions: ReviewAction[];
  /** Client users never get "team" */
  threads: Thread[];
}

export interface QueueItem {
  id: number;
  title: string;
  client: string;
  platform: Platform;
  format: string;
  postAt: string | null;
  by: string;
  tlBy: string;
  waitingHours: number;
  thumb: string;
}

export interface Dashboard {
  kpis: {
    activeClients: number;
    newClients: number;
    creativesThisMonth: number;
    posted: number;
    awaitingMe: number;
    oldestWaitingHours: number;
    overdue: number;
    overdueClients: number;
    clientApprovalRate: number;
  };
  pipeline: Record<Status, number>;
  queue: QueueItem[];
  clients: { id: number; name: string; done: number; total: number; late: number }[];
  team: { name: string; initials: string; color: string; role: string; open: number }[];
}

export interface Review {
  id: number;
  title: string;
  platform: Platform;
  format: string;
  postAt: string | null;
  thumb: string;
  ratio: string;
  caption: string;
  status: "pending" | "approved" | "changes";
  thread: ChatMessage[];
}

export interface NewMessage {
  thread: Thread;
  text: string;
  link?: string;
  files: File[];
}
