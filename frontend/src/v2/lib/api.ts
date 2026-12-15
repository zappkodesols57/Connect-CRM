/* Every backend call the UI makes lives here.
   VITE_USE_MOCKS=true → answers come from src/mocks (no Django needed). */

import { request } from "./http";
import * as mock from "../mocks/mockApi";
import type {
  CalendarResponse, ChatMessage, ClientSummary, CreativeDetail, Dashboard,
  NewMessage, Review, ReviewAction, Thread, User
} from "../types";

export const USE_MOCKS = import.meta.env.VITE_USE_MOCKS === "true";
/** Needs OTP_LOGIN_ENABLED=True in the backend too. */
export const OTP_LOGIN = import.meta.env.VITE_OTP_LOGIN === "true";

/** Django checks that the account's role belongs to the chosen portal. */
export type Portal = "admin" | "team" | "client";

function messageForm(msg: NewMessage): FormData {
  const fd = new FormData();
  fd.append("thread", msg.thread);
  fd.append("text", msg.text);
  if (msg.link) fd.append("link", msg.link);
  msg.files.forEach((f) => fd.append("files", f));
  return fd;
}

const realApi = {
  // ---- auth ----
  login: (username: string, password: string, portal: Portal) =>
    request<User>("/auth/login/", { body: { portal, identifier: username, password } }),
  requestOtp: (identifier: string) =>
    request<{ detail: string }>("/auth/otp/request/", { body: { identifier } }),
  verifyOtp: (identifier: string, code: string) =>
    request<User>("/auth/otp/verify/", { body: { identifier, code } }),
  logout: () => request<null>("/auth/logout/", { method: "POST" }),
  me: () => request<User>("/auth/me/"),

  // ---- clients ----
  clients: () => request<ClientSummary[]>("/crm/clients/"),
  createClient: (form: FormData) => request<ClientSummary>("/crm/clients/", { body: form }),
  calendar: (clientId: number, month: string, mine = false) =>
    request<CalendarResponse>(`/content/calendars/`, { query: { client: clientId, month, mine: mine ? 1 : undefined } }),

  // ---- creatives ----
  creative: (id: number) => request<CreativeDetail>(`/content/items/${id}/`),
  review: (id: number, action: ReviewAction, comment = "") =>
    request<CreativeDetail>(`/content/items/${id}/`, { method: "PATCH", body: { action, comment } }),
  uploadVersion: (id: number, file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return request<CreativeDetail>(`/content/items/${id}/`, { method: "PATCH", body: fd });
  },
  messages: (id: number, thread: Thread) =>
    request<ChatMessage[]>(`/content/activities/`, { query: { item: id, thread } }),
  sendMessage: (id: number, msg: NewMessage) =>
    request<ChatMessage>(`/content/activities/`, { body: messageForm(msg) }),

  // ---- admin / manager ----
  dashboard: () => request<Dashboard>("/crm/clients/"),

  // ---- client portal ----
  reviews: () => request<Review[]>("/content/items/")
};

export type Api = typeof realApi;
export const api: Api = USE_MOCKS ? mock.api : realApi;
