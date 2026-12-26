/* Shapes returned by the Django API (see backend serial.py files). */
export type Role = "admin" | "manager" | "employee" | "client";
export type Platform = "ig" | "fb" | "yt" | "gb" | "wb" | "li" | "pi";
export type ContentType = "post" | "reel" | "story" | "carousel" | "video" | "short" | "blog" | "banner" | "offer";
export type Stage = "created" | "assigned" | "working" | "done" | "approval_1" | "approval_2" | "approval_3" | "client_approval" | "posted" | "changes_requested";
export type Action = "assign" | "reassign" | "start" | "submit" | "approve" | "reject" | "send_to_client" | "client_approve" | "client_changes" | "mark_posted";
export type Priority = "low" | "normal" | "high" | "urgent";

export interface UserBrief { id: number; name: string; initials: string; color: string; role: Role | null; designation: string | null }

export interface Me extends Omit<UserBrief, "role"> {
  role: Role;
  username: string; email: string; roleLabel: string; isFirstApprover: boolean;
  canOnboardClient?: boolean; canAddCalendarHistory?: boolean;
  clientId: number | null; clientName: string | null;
  snowEnabled?: boolean;
  winterPopupSeen?: boolean;
}

export interface TeamUser extends UserBrief {
  username: string; email: string; phone?: string; isActive: boolean; isFirstApprover: boolean;
  isSecondApprover: boolean; isThirdApprover: boolean; canOnboardClient: boolean; canAddCalendarHistory: boolean;
  designationId: number | null; teamId?: number | null; teamName?: string | null; clientId: number | null; clients: number[];
}

export interface Designation { id: number; name: string; teamId: number | null }

export type Weekday = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";

export interface DeliverableQuota { platform: Platform; contentType: ContentType; perMonth: number }

export interface ClientFileRow {
  id: number; name: string; size: number; url: string; uploadedBy: UserBrief | null; createdAt: string;
}

export interface ClientBrief { id: number; name: string; initials: string; color: string; logoUrl?: string | null }

export interface Progress { total: number; done: number; review: number; production: number; pct: number }

export interface ClientRow extends ClientBrief {
  industry: string; progress: Progress; calendars: { id: number; month: string; itemCount: number; source?: "excel" | "generated" }[];
}

export interface ClientFull extends ClientRow {
  website: string; locations: string; contactName: string; contactNumber: string; contactEmail: string; contactPhone: string;
  contractStart: string | null; contractEnd: string | null; handles: Partial<Record<Platform, string>>;
  platforms: Platform[]; teamIds?: number[]; deliverables: DeliverableQuota[]; postingDays: Weekday[]; postingTime: string | null;
  approvalRule: "all" | "video" | "none"; about: string; audience: string; goals: string; tone: string[];
  brandColors: string[]; secondaryColor: string; moto: string; cta: string;
  brandValues: string; guidelines: string; specialNotes: string;
  fonts: string; dos: string; donts: string; files: ClientFileRow[];
  teamLead: UserBrief | null; approvingManager: UserBrief | null; members: UserBrief[];
  portalUsers: (UserBrief & { email: string; username: string; isActive: boolean })[];
  isActive: boolean; createdAt: string; canCreateTasks: boolean; canImport: boolean; canEdit: boolean;
}

export interface SearchSection<T> { total: number; items: T[] }
export interface SearchResults {
  clients: SearchSection<ClientBrief & { industry: string }>;
  calendars: SearchSection<{ id: number; client: ClientBrief; month: string; itemCount: number }>;
  tasks: SearchSection<TaskSummary>;
  people: SearchSection<UserBrief & { username: string }>;
  chat: SearchSection<{ id: number; channelId: number; channel: string; isDirect: boolean; author: UserBrief | null; text: string; createdAt: string }>;
}

export interface CalendarImportRow {
  id: number; clientId: number; month: string; source?: "excel" | "generated"; fileName: string; title: string; itemCount: number; importedAt: string;
  importedBy: UserBrief | null; warnings: { row: number; message: string }[]; events: Record<string, string>; progress?: Progress;
}

export interface ClientOverview {
  month: string; progress: Progress; byType: { type: ContentType; total: number; done: number }[];
  byStage: Record<string, number>; latest: CalendarImportRow | null;
  quotas?: (DeliverableQuota & { planned: number })[];
}

export interface TaskSummary {
  id: number; code: string; title: string; client: ClientBrief; platform: Platform; contentType: ContentType; stage: Stage;
  platforms?: Platform[]; contentTypes?: ContentType[];
  clientApproved: boolean; round: number; priority: Priority; isGenerated?: boolean; date: string; time: string; postAt: string; dueAt: string | null;
  stageChangedAt: string; occasion: string; assignees: UserBrief[]; allowedActions?: Action[]; waitingOn?: string;
}

export interface Media { id: number; name: string; kind: "image" | "video" | "file"; size: number; purpose: string; url: string; addedBy: UserBrief | null; createdAt: string }

export interface DeliverableRow {
  id: number; version: number; round: number; links: string[]; files: Media[]; submittedAt: string;
  result: "pending" | "approved" | "rejected"; note?: string; resultNote?: string; submittedBy?: UserBrief | null;
}

export interface Feedback { id: number; approved: boolean; body: string; author: UserBrief | null; attachment: Media | null; createdAt: string }

export interface TaskDetail extends TaskSummary {
  description: string; caption: string; tags: string[]; postedUrl: string; allowedActions: Action[]; waitingOn: string;
  feedback: Feedback[]; deliverables: DeliverableRow[];
  // internal only
  canEditText?: boolean; sr?: string; purpose?: string; visuals?: string; sheetStatus?: string; source?: { fileName: string; row: number } | null;
  estimateMinutes?: number | null; trackedMinutes?: number; createdBy?: UserBrief | null; createdAt?: string;
  assignedBy?: UserBrief | null; links?: { id: number; title: string; url: string; addedBy: UserBrief | null }[]; media?: Media[]; commentCount?: number;
}

export interface TaskEvent { id: number; action: string; fromStage: string; toStage: string; note: string; round: number; actor: UserBrief | null; assignees: string[]; at: string }

export interface Comment { id: number; parentId: number | null; author: UserBrief | null; body: string; deleted: boolean; edited: boolean; createdAt: string; attachments: Media[]; mentions: number[] }

export interface TimePayload {
  entries: { id: number; user: UserBrief; startedAt: string; endedAt: string | null; minutes: number; note: string; manual: boolean }[];
  totalMinutes: number; estimateMinutes: number | null; running: { taskId: number; taskTitle: string; startedAt: string } | null;
}

export interface CalendarMonth { month: string; items: TaskSummary[]; events: Record<string, string> }

/** Short markers from /api/live/: a changed value means there is something new to load. */
export interface LiveMarkers { tasks: string; notes: string; comments: string | null }

export interface Counts { dueToday: number; overdue: number; approvals: number; postsToday: number; myTasks: number; needsAssignment: number; unread: number }

export interface Dashboard {
  rejectionCount?: number;
  totalRejections?: number;
  month: string; total: number; byStage: Record<string, number>;
  clients: (ClientBrief & { total: number; done: number; review: number; pct: number })[];
  team: (UserBrief & { open: number; overdue: number })[];
  days: { date: string; planned: number; posted: number; firstAt: string | null; lastAt: string | null }[];
  waiting: TaskSummary[];
}

export interface NotificationRow { id: number; kind: string; text: string; taskId: number | null; read: boolean; createdAt: string }

export interface ImportPreview {
  title: string | null; suggestedClientName: string | null; count: number; fixedDates: number; monthInFile: string | null; dates: number;
  warnings: { row: number; message: string }[]; skipped: { row: number; message: string }[]; columns: Record<string, string>;
  events: Record<string, string>; replaces: { id: number; itemCount: number; fileName: string } | null;
  rows: { row: number; date: string; platform: Platform; contentType: ContentType; title: string; stage: Stage; clientApproved: boolean; occasion: string }[];
}

export interface Channel { id: number; name: string; kind: "general" | "client" | "dm"; clientId: number | null; color: string | null; unread: number; lastAt: string | null }
export interface ChatMsg { id: number; author: UserBrief | null; body: string; createdAt: string; edited: boolean; parentId: number | null; replyTo?: { id: number; author: UserBrief | null; body: string; createdAt?: string } | null; attachment: { name: string; url: string } | null; reactions: { emoji: string; count: number; mine: boolean; names: string[] }[] }
