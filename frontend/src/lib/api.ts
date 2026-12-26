import { request } from "./http";
import type {
  Action, CalendarImportRow, CalendarMonth, Channel, ChatMsg, ClientFileRow, ClientFull, ClientOverview, ClientRow, Comment, Counts, Dashboard,
  Designation, ImportPreview, Me, LiveMarkers, Media, NotificationRow, SearchResults, TaskDetail, TaskEvent, TaskSummary, TeamUser, TimePayload
} from "./types";

export const api = {
  // auth
  me: () => request<Me>("/auth/me/"),
  patchMe: (body: { snowEnabled?: boolean; winterPopupSeen?: boolean }) => request<Me>("/auth/me/", { method: "PATCH", body }),
  login: (username: string, password: string, remember: boolean) => request<Me>("/auth/login/", { body: { username, password, remember } }),
  logout: () => request("/auth/logout/", { method: "POST" }),
  // people
  users: (q: { role?: string; client?: number; scope?: "team" } = {}) => request<TeamUser[]>("/users/", { query: q }),
  createUser: (body: Record<string, unknown>) => request<TeamUser>("/users/", { body }),
  updateUser: (id: number, body: Record<string, unknown>) => request<TeamUser>(`/users/${id}/`, { method: "PATCH", body }),
  deleteUser: (id: number) => request(`/users/${id}/`, { method: "DELETE" }),
  designations: () => request<Designation[]>("/designations/"),
  teams: () => request<{ id: number; name: string }[]>("/teams/"),
  createTeam: (name: string) => request<{ id: number; name: string }>("/teams/", { method: "POST", body: { name } }),
  addDesignation: (name: string, teamId: number | null) => request<Designation>("/designations/", { body: { name, teamId } }),
  // clients & imports
  clients: (active = true) => request<ClientRow[]>("/clients/", { query: active ? undefined : { active: "0" } }),
  industryEvents: (month: number, clientId?: number | null) => request<{ id: number; industry: string; month: number; day: number; title: string; kind: "day" | "festival" }[]>("/clients/industry-events/", { query: { month: String(month), ...(clientId ? { client: String(clientId) } : {}) } }),
  client: (id: number) => request<ClientFull>(`/clients/${id}/`),
  saveClient: (id: number | null, body: Record<string, unknown>) =>
    id ? request<ClientFull>(`/clients/${id}/`, { method: "PATCH", body }) : request<ClientFull>("/clients/", { body }),
  uploadLogo: (id: number, file: File) => { const f = new FormData(); f.append("file", file); return request<ClientFull>(`/clients/${id}/logo/`, { body: f }); },
  removeLogo: (id: number) => request<ClientFull>(`/clients/${id}/logo/`, { method: "DELETE" }),
  uploadClientFile: (id: number, file: File) => { const f = new FormData(); f.append("file", file); return request<ClientFileRow>(`/clients/${id}/files/`, { body: f }); },
  removeClientFile: (fileId: number) => request(`/client-files/${fileId}/`, { method: "DELETE" }),
  generateCalendar: (id: number, month: string, replace = false) =>
    request<{ count: number; import: CalendarImportRow }>(`/clients/${id}/generate-calendar/`, { body: { month, replace } }),
  clientOverview: (id: number, month: string) => request<ClientOverview>(`/clients/${id}/overview/`, { query: { month } }),
  clientCalendars: (id: number) => request<CalendarImportRow[]>(`/clients/${id}/calendars/`),
  importCalendar: (form: FormData) => request<ImportPreview | { import: CalendarImportRow; clientId: number }>("/calendar-imports/", { body: form }),
  removeImport: (id: number) => request(`/calendar-imports/${id}/`, { method: "DELETE" }),
  // calendar & tasks
  calendar: (month: string, client?: number | null) => request<CalendarMonth>("/calendar/", { query: { month, client } }),
  tasks: (q: Record<string, string | number | undefined>) => request<TaskSummary[]>("/tasks/", { query: q }),
  search: (q: string, kind?: keyof SearchResults, offset?: number) => request<Partial<SearchResults>>("/search/", { query: { q, kind, offset } }),
  task: (id: number) => request<TaskDetail>(`/tasks/${id}/`),
  createTask: (body: Record<string, unknown>) => request<TaskDetail>("/tasks/", { body }),
  updateTask: (id: number, body: Record<string, unknown>) => request<TaskDetail>(`/tasks/${id}/`, { method: "PATCH", body }),
  deleteTask: (id: number) => request(`/tasks/${id}/`, { method: "DELETE" }),
  transition: (id: number, action: Action, body: Record<string, unknown> = {}) => request<TaskDetail>(`/tasks/${id}/transition/`, { body: { action, ...body } }),
  events: (id: number) => request<TaskEvent[]>(`/tasks/${id}/events/`),
  addLink: (id: number, url: string, title: string) => request(`/tasks/${id}/links/`, { body: { url, title } }),
  removeLink: (linkId: number) => request(`/task-links/${linkId}/`, { method: "DELETE" }),
  upload: (id: number, file: File, purpose: "reference" | "deliverable" | "comment") => {
    const f = new FormData();
    f.append("file", file);
    f.append("purpose", purpose);
    return request<Media>(`/tasks/${id}/media/`, { body: f });
  },
  removeMedia: (mediaId: number) => request(`/media/${mediaId}/`, { method: "DELETE" }),
  timer: (id: number, op: "start" | "stop") => request<TimePayload>(`/tasks/${id}/timer/${op}/`, { method: "POST" }),
  time: (id: number) => request<TimePayload>(`/tasks/${id}/time/`),
  logTime: (id: number, body: Record<string, unknown>) => request<TimePayload>(`/tasks/${id}/time/`, { body }),
  deleteTime: (entryId: number) => request(`/time-entries/${entryId}/`, { method: "DELETE" }),
  comments: (id: number) => request<Comment[]>(`/tasks/${id}/comments/`),
  addComment: (id: number, body: Record<string, unknown>) => request<Comment>(`/tasks/${id}/comments/`, { body }),
  editComment: (cid: number, body: string, mentions: number[]) => request<Comment>(`/comments/${cid}/`, { method: "PATCH", body: { body, mentions } }),
  deleteComment: (cid: number) => request<Comment>(`/comments/${cid}/`, { method: "DELETE" }),
  queue: (name: string) => request<TaskSummary[]>(`/queues/${name}/`),
  dashboard: (month: string, range = "monthly") => request<Dashboard>("/dashboard/", { query: { month, range } }),
  rejectedTasks: () => request<(TaskSummary & { rejectionCount: number; lastReason: string })[]>("/tasks/rejected/"),
  counts: () => request<Counts>("/counts/"),
  live: (task: number | null) => request<LiveMarkers>("/live/", { query: { task } }),
  notifications: () => request<NotificationRow[]>("/notifications/"),
  readNotifications: (ids?: number[]) => request("/notifications/read/", { body: { ids } }),
  // client portal
  portal: (all = false) => request<TaskDetail[]>("/portal/review/", { query: { all: all ? 1 : undefined } }),
  portalDecide: (id: number, decision: "approve" | "changes", note: string, file?: File | null) => {
    const f = new FormData();
    f.append("note", note);
    if (file) f.append("file", file);
    return request<TaskDetail>(`/portal/review/${id}/${decision}/`, { body: f });
  },
  // team chat
  channels: () => request<Channel[]>("/chat/channels/"),
  openDm: (userId: number) => request<{ id: number }>("/chat/channels/", { body: { userId } }),
  messages: (id: number) => request<ChatMsg[]>(`/chat/channels/${id}/messages/`),
  send: (id: number, body: string, file?: File | null, parentId?: number | null) => {
    const f = new FormData();
    f.append("body", body);
    if (file) f.append("file", file);
    if (parentId) f.append("parentId", String(parentId));
    return request<ChatMsg>(`/chat/channels/${id}/messages/`, { body: f });
  },
  editMessage: (id: number, body: string) => request<ChatMsg>(`/chat/messages/${id}/`, { method: "PATCH", body: { body } }),
  react: (id: number, emoji: string, on: boolean) => request<ChatMsg>(`/chat/messages/${id}/react/`, { body: { emoji, on } }),
  deleteMessage: (id: number) => request(`/chat/messages/${id}/`, { method: "DELETE" }),
  markRead: (id: number) => request(`/chat/channels/${id}/read/`, { method: "POST" })
};
