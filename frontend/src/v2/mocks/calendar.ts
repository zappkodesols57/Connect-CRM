export type CalPlatform = "ig" | "fb" | "yt" | "gb" | "wb";
export type CalFormat = "Post" | "Reel" | "Story" | "Carousel" | "Video" | "Short" | "Offer" | "Blog" | "Banner";
export type CalStatus = "draft" | "progress" | "tl" | "changes" | "admin" | "client" | "approved" | "posted";

export interface CalClient {
  id: number;
  name: string;
  initials: string;
  color: string;
}

export interface CalAssignee {
  name: string;
  initials: string;
  color: string;
}

export interface CalItem {
  id: number;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  client: CalClient;
  platform: CalPlatform;
  format: CalFormat;
  title: string;
  status: CalStatus;
  assignee: CalAssignee | null;
  due: string; // YYYY-MM-DD
  postUrl: string | null;
}

export interface CalResponse {
  month: string; // YYYY-MM
  items: CalItem[];
  events: Record<string, string>;
}

export const MOCK_CLIENTS: CalClient[] = [
  { id: 1, name: "Brew Haven Café", initials: "BH", color: "#7A2E0E" },
  { id: 2, name: "SmileCare Clinic", initials: "SC", color: "#0E7490" },
  { id: 3, name: "UrbanFit Studio", initials: "UF", color: "#4F46E5" },
  { id: 4, name: "Aura Jewels", initials: "AJ", color: "#9F1239" },
  { id: 5, name: "GreenLeaf Organics", initials: "GL", color: "#1E7E34" },
];

const ASSIGNEES: CalAssignee[] = [
  { name: "Neha Kapoor", initials: "NK", color: "#C1215B" },
  { name: "Aman Verma", initials: "AV", color: "#1659C7" },
  { name: "Kabir Rao", initials: "KR", color: "#1E7E34" },
  { name: "Riya Sharma", initials: "RS", color: "#5925DC" },
];

const TITLES: string[] = [
  "Winter Latte Launch",
  "Holiday Combo Offer",
  "Behind the Scenes",
  "Customer Spotlight",
  "Weekend Special",
  "New Arrivals Showcase",
  "Tips & Tricks Carousel",
  "Flash Sale Countdown",
  "Festive Greetings",
  "Product Deep Dive",
  "Morning Routine Reel",
  "FAQ & Myth Busting",
];

const PLATFORMS: CalPlatform[] = ["ig", "fb", "yt", "gb", "wb"];
const FORMATS: Record<CalPlatform, CalFormat[]> = {
  ig: ["Post", "Reel", "Story", "Carousel"],
  fb: ["Post", "Reel"],
  yt: ["Video", "Short"],
  gb: ["Offer", "Post"],
  wb: ["Blog", "Banner"],
};
const STATUSES: CalStatus[] = ["draft", "progress", "tl", "changes", "admin", "client", "approved", "posted"];
const TIMES = ["10:00", "12:30", "15:00", "18:30", "20:00"];

export function getMockCalendar(month: string, clientFilter: string, mine: boolean): CalResponse {
  const [yStr, mStr] = month.split("-");
  const year = Number(yStr) || 2026;
  const mon = Number(mStr) || 12;
  const daysInMonth = new Date(year, mon, 0).getDate();
  const items: CalItem[] = [];
  let seq = year * 10000 + mon * 100;

  for (let d = 1; d <= daysInMonth; d++) {
    const dt = new Date(year, mon - 1, d);
    const dow = dt.getDay(); // 0=Sun..6=Sat
    if (dow === 0) continue; // skip Sundays for realistic weekday density
    const count = dow === 6 ? 1 : 2 + ((d + mon) % 3); // 2-4 on weekdays, 1 on Sat
    const dateStr = `${year}-${String(mon).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

    for (let k = 0; k < count; k++) {
      seq += 1;
      const client = MOCK_CLIENTS[(d + k) % MOCK_CLIENTS.length];
      if (clientFilter !== "all" && String(client.id) !== clientFilter) continue;

      const platform = PLATFORMS[(d + k * 2) % PLATFORMS.length];
      const fmts = FORMATS[platform];
      const format = fmts[(d + k) % fmts.length];
      const status = STATUSES[(d * 3 + k) % STATUSES.length];
      const assignee = ASSIGNEES[(d + k) % ASSIGNEES.length];
      if (mine && assignee.name !== "Neha Kapoor") continue;

      items.push({
        id: seq,
        date: dateStr,
        time: TIMES[(d + k) % TIMES.length],
        client,
        platform,
        format,
        title: TITLES[(d + k * 3) % TITLES.length],
        status,
        assignee,
        due: dateStr,
        postUrl: status === "posted" ? "https://instagram.com" : null,
      });
    }
  }

  const events: Record<string, string> = {};
  if (mon === 12) events[`${year}-12-25`] = "Christmas";
  if (mon === 1) events[`${year}-01-26`] = "Republic Day";
  if (mon === 8) events[`${year}-08-15`] = "Independence Day";
  if (mon === 10) events[`${year}-10-02`] = "Gandhi Jayanti";

  return { month, items, events };
}
