/* Demo data — same generator as the canvas design, so screens match.
   Replace with the real API in useCalendar.ts. */
import type { CalendarMonth, CalendarItem, ClientRef, CurrentUser, Platform, Role, Status } from "./types";

export const CLIENTS: (ClientRef & { titles: string[] })[] = [
  { id: "1", name: "Brew Haven Café", initials: "BH", color: "#7A2E0E", titles: ["Weekend brunch", "Latte art reel", "Cinnamon roll ASMR", "Gift cards", "Holiday menu", "Barista tips"] },
  { id: "2", name: "Pulse Dental", initials: "PD", color: "#0E7490", titles: ["Smile makeover", "Flossing tips", "Meet Dr. Rao", "Whitening offer", "Clinic tour"] },
  { id: "3", name: "UrbanNest Realty", initials: "UR", color: "#3E4784", titles: ["3BHK walkthrough", "New launch teaser", "Home loan tips", "Site visit invite"] },
  { id: "4", name: "FitFuel Nutrition", initials: "FF", color: "#1E7E34", titles: ["Protein shake recipe", "Transformation story", "New flavour launch", "Trainer tips"] },
  { id: "5", name: "Kala Boutique", initials: "KB", color: "#9F1239", titles: ["Festive collection", "Saree draping reel", "New arrivals", "Styling tips"] }
];

export const TEAM = [
  { id: 11, name: "Aman Verma", initials: "AV", color: "#1E7E34" },
  { id: 12, name: "Neha Kapoor", initials: "NK", color: "#C1215B" },
  { id: 13, name: "Kabir Rao", initials: "KR", color: "#3E4784" },
  { id: 14, name: "Sara Ali", initials: "SA", color: "#C4320A" }
];

export const DEMO_USERS: Record<Role, CurrentUser> = {
  admin: { id: 1, name: "Manish Jain", initials: "MJ", color: "#C4320A", role: "admin", roleLabel: "Admin", clientId: null },
  manager: { id: 2, name: "Priya Menon", initials: "PM", color: "#3E4784", role: "manager", roleLabel: "Manager", clientId: null },
  employee: { id: 12, name: "Neha Kapoor", initials: "NK", color: "#C1215B", role: "employee", roleLabel: "Employee · Video editor", clientId: null },
  client: { id: 9, name: "Ananya Desai", initials: "AD", color: "#7A2E0E", role: "client", roleLabel: "Client · Brew Haven Café", clientId: "1" }
};

/** The design's "today" — swap for new Date() in production */
export const DEMO_TODAY = new Date(2026, 11, 14);

const FORMATS: Record<Platform, string[]> = { ig: ["Post", "Reel", "Story", "Carousel"], fb: ["Post", "Reel"], yt: ["Video", "Short"], gb: ["Post", "Offer"], wb: ["Blog", "Banner"] };
const PL: Platform[] = ["ig", "ig", "ig", "fb", "fb", "yt", "gb", "wb"];
const TIMES = ["10:00", "11:30", "13:00", "16:00", "18:30", "19:30"];
const pad = (n: number) => String(n).padStart(2, "0");

const cache = new Map<string, CalendarMonth>();

export function mockMonth(y: number, m: number): CalendarMonth {
  const key = `${y}-${pad(m + 1)}`;
  const hit = cache.get(key);
  if (hit) return hit;

  let seed = y * 100 + m + 7;
  const r = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
  const days = new Date(y, m + 1, 0).getDate();
  const items: CalendarItem[] = [];
  let n = 0;
  const push = (d: number, time: string, c: ClientRef, p: Platform, format: string, title: string, status: Status, a: number) => {
    const date = `${key}-${pad(d)}`;
    const due = new Date(y, m, d - 2);
    items.push({
      id: `${key}-${n++}`, date, time, client: { id: c.id, name: c.name, initials: c.initials, color: c.color }, platform: p, format, title, status,
      assignee: TEAM[a], due: `${due.getFullYear()}-${pad(due.getMonth() + 1)}-${pad(due.getDate())}`,
      postUrl: status === "posted" ? "https://example.com/post" : null
    });
  };

  for (let d = 1; d <= days; d++) {
    if (y === 2026 && m === 11 && d === 14) {
      const fixed: [string, number, Platform, string, string, Status, number][] = [
        ["10:00", 0, "ig", "Reel", "Christmas countdown", "tl", 1], ["11:30", 1, "ig", "Carousel", "Smile makeover results", "admin", 0],
        ["13:00", 0, "ig", "Story", "Advent day 14", "progress", 2], ["16:00", 3, "fb", "Post", "Protein shake recipe", "posted", 0],
        ["18:30", 2, "yt", "Video", "3BHK walkthrough", "client", 1], ["19:00", 4, "ig", "Post", "Festive collection", "approved", 2],
        ["20:00", 0, "gb", "Offer", "Christmas pre-order", "client", 3]
      ];
      fixed.forEach(([t, c, p, f, title, st, a]) => push(d, t, CLIENTS[c], p, f, title, st, a));
      continue;
    }
    const dow = new Date(y, m, d).getDay();
    const count = dow === 0 ? Math.floor(r() * 2) : 1 + Math.floor(r() * 4);
    const diff = Math.round((new Date(y, m, d).getTime() - DEMO_TODAY.getTime()) / 86400000);
    for (let k = 0; k < count; k++) {
      const c = CLIENTS[Math.floor(r() * CLIENTS.length)];
      const p = PL[Math.floor(r() * PL.length)];
      const f = FORMATS[p][Math.floor(r() * FORMATS[p].length)];
      const x = r();
      let st: Status;
      if (diff < 0) st = x < 0.92 ? "posted" : "changes";
      else if (diff <= 3) st = (["client", "admin", "tl", "progress", "changes", "approved"] as Status[])[Math.floor(x * 6)];
      else if (diff <= 10) st = (["tl", "progress", "progress", "draft", "changes"] as Status[])[Math.floor(x * 5)];
      else st = x < 0.6 ? "draft" : "progress";
      const a = ["Reel", "Video", "Short"].includes(f) ? 1 : f === "Blog" ? 3 : r() < 0.5 ? 0 : 2;
      push(d, TIMES[Math.floor(r() * TIMES.length)], c, p, f, c.titles[Math.floor(r() * c.titles.length)], st, a);
    }
  }
  items.sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));
  const result: CalendarMonth = { month: key, items, events: y === 2026 && m === 11 ? { "2026-12-24": "Xmas Eve", "2026-12-25": "Christmas", "2026-12-31": "NYE" } : {} };
  cache.set(key, result);
  return result;
}
