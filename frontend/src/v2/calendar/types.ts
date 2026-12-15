export type Role = "admin" | "manager" | "employee" | "client";
export type Status = "draft" | "progress" | "tl" | "changes" | "admin" | "client" | "approved" | "posted";
export type Platform = "ig" | "fb" | "yt" | "gb" | "wb";
export type View = "month" | "day";

export interface Person { name: string; initials: string; color: string }

export interface CurrentUser extends Person {
  id: number;
  role: Role;
  roleLabel: string;      // e.g. "Employee · Video editor"
  clientId: string | null; // set only for client users
}

export interface ClientRef { id: string; name: string; initials: string; color: string }

export interface CalendarItem {
  id: string;
  date: string;          // YYYY-MM-DD
  time: string;          // HH:mm (24h)
  client: ClientRef;
  platform: Platform;
  format: string;        // Post, Reel, Story, Carousel, Video, Short, Offer, Blog, Banner
  title: string;
  status: Status;
  assignee: (Person & { id: number }) | null;
  due: string | null;
  postUrl: string | null;
}

export interface CalendarMonth {
  month: string;                   // YYYY-MM
  items: CalendarItem[];
  events: Record<string, string>;  // { "2026-12-25": "Christmas" }
}
