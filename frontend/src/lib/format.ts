import { MONTHS } from "./constants";

const pad = (n: number) => String(n).padStart(2, "0");
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const monthKey = (y: number, m: number) => `${y}-${pad(m + 1)}`;
export const parseYmd = (s: string) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d || 1); };
export const monthLabel = (key: string) => { const [y, m] = key.split("-").map(Number); return `${MONTHS[m - 1]} ${y}`; };
export const thisMonth = () => monthKey(new Date().getFullYear(), new Date().getMonth());

/** 23/12/2026 */
export function fmtDate(iso: string | null | undefined) {
  if (!iso) return "—";
  const d = new Date(iso);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}
/** 5:47 pm */
export const fmtClock = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
/** 23/12/2026, 5:47 pm */
export const fmtDateTime = (iso: string | null | undefined) => (iso ? `${fmtDate(iso)}, ${fmtClock(iso)}` : "—");
export const fmtTime = (hhmm: string) => {
  if (!hhmm) return "Any time";
  const [h, m] = hhmm.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${pad(m)} ${h < 12 ? "AM" : "PM"}`;
};
export function duration(minutes: number) {
  if (minutes < 1) return "0m";
  const d = Math.floor(minutes / 1440), h = Math.floor((minutes % 1440) / 60), m = Math.round(minutes % 60);
  return [d && `${d}d`, h && `${h}h`, !d && m && `${m}m`].filter(Boolean).join(" ") || "0m";
}
export const minutesBetween = (a: string, b: string | Date = new Date()) => Math.max(0, (new Date(b).getTime() - new Date(a).getTime()) / 60000);
export function ago(iso: string) {
  const m = minutesBetween(iso);
  return m < 1 ? "just now" : m < 60 ? `${Math.round(m)}m ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : fmtDate(iso);
}
/** <input type="datetime-local"> value ↔ ISO */
export function toLocalInput(iso: string | null | undefined) {
  if (!iso) return "";
  const d = new Date(iso);
  return `${ymd(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
export const fromLocalInput = (v: string) => (v ? new Date(v).toISOString() : null);
export const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
export const safeUrl = (u: string) => (/^https?:\/\//i.test(u) ? u : null);
/** A complete web link such as https://drive.google.com/… */
export const isLink = (u: string) => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) && /\.[a-z0-9-]{2,}$/i.test(x.hostname); } catch { return false; } };
export const domain = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return u; } };

export function fmtDayLabel(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const sameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  if (sameDay(d, now)) return "Today";
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(d, yesterday)) return "Yesterday";
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}
