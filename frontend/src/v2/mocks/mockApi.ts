/* In-browser demo backend, used when VITE_USE_MOCKS=true (`npm run dev:mock`).
   Same shapes as the Django API so pages don't care which one they talk to. */

import type { Api } from "../lib/api";
import { ApiError } from "../lib/http";
import type {
  CalendarItem, ChatMessage, ClientSummary, CreativeDetail, Dashboard, NewMessage,
  Platform, Review, ReviewAction, Role, Status, Thread, User
} from "../types";

const wait = <T>(v: T, ms = 120) => new Promise<T>((r) => setTimeout(() => r(structuredClone(v)), ms));

const USERS: Record<string, User> = {
  "manish.jain": { id: 1, username: "manish.jain", name: "Manish Jain", initials: "MJ", role: "admin", roleLabel: "Admin / Manager", color: "#C4320A", clientId: null },
  "riya.sharma": { id: 2, username: "riya.sharma", name: "Riya Sharma", initials: "RS", role: "teamlead", roleLabel: "Team Lead", color: "#3E4784", clientId: null },
  "neha.kapoor": { id: 3, username: "neha.kapoor", name: "Neha Kapoor", initials: "NK", role: "editor", roleLabel: "Video editor", color: "#C1215B", clientId: null },
  "ananya@brewhaven.in": { id: 9, username: "ananya@brewhaven.in", name: "Ananya Desai", initials: "AD", role: "client", roleLabel: "Client · Brew Haven Café", color: "#7A2E0E", clientId: 1 }
};

const CLIENTS: ClientSummary[] = [
  { id: 1, name: "Brew Haven Café", initials: "BH", color: "#7A2E0E", industry: "Food & Beverage", teamLead: "Riya Sharma" },
  { id: 2, name: "Pulse Dental", initials: "PD", color: "#0E7490", industry: "Healthcare", teamLead: "Dev Mehta" },
  { id: 3, name: "UrbanNest Realty", initials: "UR", color: "#3E4784", industry: "Real estate", teamLead: "Pooja Nair" }
];

const RAW: Record<number, [Platform, string, string, Status][]> = {
  1: [["ig", "Post", "December offers teaser", "posted"]],
  2: [["fb", "Post", "Winter menu launch", "posted"], ["ig", "Story", "Menu poll", "posted"]],
  3: [["yt", "Short", "Latte art in 30s", "posted"]],
  4: [["gb", "Update", "Holiday hours", "posted"]],
  5: [["ig", "Reel", "Behind the bar", "posted"]],
  7: [["ig", "Post", "Customer spotlight", "approved"]],
  8: [["fb", "Post", "Gift cards are here", "approved"], ["ig", "Story", "Gift card swipe-up", "approved"]],
  9: [["ig", "Reel", "Cinnamon roll ASMR", "client"]],
  10: [["wb", "Blog", "5 winter drinks to try", "client"]],
  11: [["ig", "Post", "Weekend brunch", "admin"]],
  12: [["gb", "Post", "Brunch offer", "admin"]],
  14: [["ig", "Reel", "Christmas countdown", "tl"], ["ig", "Story", "Advent day 14", "progress"]],
  15: [["fb", "Post", "Hot chocolate bar", "changes"]],
  16: [["yt", "Video", "Barista vlog ep. 4", "progress"]],
  17: [["ig", "Post", "Team of the month", "progress"]],
  18: [["ig", "Story", "Advent day 18", "progress"], ["gb", "Post", "Christmas pre-order", "draft"]],
  19: [["ig", "Reel", "Secret Santa", "draft"]],
  21: [["ig", "Carousel", "Christmas menu", "draft"]],
  22: [["fb", "Post", "Last-minute gifts", "draft"]],
  24: [["ig", "Reel", "Christmas Eve", "draft"], ["fb", "Post", "Holiday hours", "draft"], ["gb", "Update", "Closed 25th", "draft"]],
  25: [["ig", "Post", "Merry Christmas", "draft"]],
  31: [["ig", "Reel", "NYE countdown", "draft"]]
};
const TEAM = ["Aman Verma", "Neha Kapoor", "Kabir Rao"];

let nextId = 1;
const ITEMS: CalendarItem[] = [];
Object.entries(RAW).forEach(([day, list]) => list.forEach(([platform, format, title, status], i) => {
  const d = Number(day);
  ITEMS.push({ id: nextId++, date: `2026-12-${String(d).padStart(2, "0")}`, platform, format, title, status,
    assignee: TEAM[(d + i) % 3], due: `2026-12-${String(Math.max(1, d - 2)).padStart(2, "0")}` });
}));

const author = (u: User) => ({ name: u.name, initials: u.initials, color: u.color, roleLabel: u.roleLabel });
const sys = (id: number, thread: Thread, text: string, at: string): ChatMessage => ({ id, thread, system: true, text, link: null, author: null, createdAt: at, attachments: [] });

const MESSAGES: Record<number, ChatMessage[]> = {};
function seedThread(cid: number): ChatMessage[] {
  if (MESSAGES[cid]) return MESSAGES[cid];
  const neha = USERS["neha.kapoor"], riya = USERS["riya.sharma"];
  MESSAGES[cid] = [
    sys(1, "team", "Neha submitted v3 for Team Lead review", "2026-12-12T14:10:00Z"),
    { id: 2, thread: "team", system: false, author: author(neha), createdAt: "2026-12-12T14:12:00Z", link: null,
      text: "v3 is up. Changed the opening to the cup pour and added the countdown number. Raw clips attached.",
      attachments: [{ id: 1, kind: "video", name: "countdown_raw_clips.mp4", size: 88080384, url: "#" }] },
    { id: 3, thread: "team", system: false, author: author(riya), createdAt: "2026-12-14T03:45:00Z", link: "https://example.com/holiday-reel-trend",
      text: "@Neha looks great. Logo must sit 60px inside the safe zone — see guideline PDF p.4.",
      attachments: [{ id: 2, kind: "file", name: "BrewHaven_Brand_Guidelines.pdf", size: 3355443, url: "#" }] },
    sys(4, "client", "Client sees this thread only after Admin approval", "2026-12-12T14:10:00Z")
  ];
  return MESSAGES[cid];
}

/* Same workflow rules as backend/crm/workflow.py */
function transition(status: Status, role: Role, action: ReviewAction): Status | null {
  const internal = role !== "client";
  if (action === "submit" && internal && ["draft", "progress", "changes"].includes(status)) return "tl";
  if (status === "tl" && ["teamlead", "admin", "manager"].includes(role)) return action === "approve" ? "admin" : action === "reject" ? "changes" : null;
  if (status === "admin" && ["admin", "manager"].includes(role)) return action === "approve" ? "client" : action === "reject" ? "changes" : null;
  if (status === "client" && role === "client") return action === "approve" ? "approved" : action === "reject" ? "changes" : null;
  return null;
}

function allowed(status: Status, role: Role): ReviewAction[] {
  return (["submit", "approve", "reject"] as ReviewAction[]).filter((a) => transition(status, role, a));
}

function session(): User {
  const u = sessionStorage.getItem("mock_user");
  if (!u) throw new ApiError(401, "Authentication credentials were not provided.");
  return USERS[u];
}

function detail(id: number): CreativeDetail {
  const it = ITEMS.find((i) => i.id === id);
  if (!it) throw new ApiError(404, "Not found.");
  const me = session();
  return {
    id: it.id, title: it.title, client: CLIENTS[0], platform: it.platform, format: it.format, status: it.status,
    postAt: `${it.date}T13:00:00Z`, due: it.due,
    brief: "Daily advent-style countdown. Warm close-ups of the seasonal menu, big number on screen for the first 2s, end card with pre-order CTA. Use brand brown + orange, Poppins headings.",
    caption: "14 days to Christmas. Our gingerbread latte is back — and so is the cinnamon roll you dream about. Pre-order your holiday box today, link in bio.",
    hashtags: "#BrewHaven #ChristmasCountdown #CoffeeLovers #MumbaiCafe", cta: "Pre-order holiday box",
    specs: it.format === "Reel" ? "1080×1920 · ≤ 30s" : "1080×1350", audio: "Approved holiday track #3",
    team: [{ role: "Editor", name: "Neha Kapoor" }, { role: "Designer", name: it.assignee }, { role: "Team Lead", name: "Riya Sharma" }],
    versions: [1, 2, 3].map((n) => ({ number: n, url: null, uploadedAt: `2026-12-${8 + n}T10:00:00Z` })),
    pins: [{ n: 1, author: "Riya", text: "Logo is too close to the safe zone — move 60px in." }, { n: 2, author: "Aman", text: "Swapped to the new cup shot from the Dec shoot." }],
    activity: [{ at: "2026-12-12T14:10:00Z", text: "Neha submitted v3" }, { at: "2026-12-02T04:45:00Z", text: "Riya created the creative" }],
    allowedActions: allowed(it.status, me.role),
    threads: me.role === "client" ? ["client"] : ["team", "client"]
  };
}

export const api: Api = {
  async login(username, password) {
    const u = USERS[username.trim().toLowerCase()];
    if (!u || !password) throw new ApiError(400, "That username and password don’t match.");
    sessionStorage.setItem("mock_user", u.username);
    return wait(u);
  },
  async requestOtp(_identifier) {
    return wait({ detail: "Mock OTP sent (use 123456)." });
  },
  async verifyOtp(identifier, _code) {
    const u = USERS[identifier.trim().toLowerCase()];
    if (!u) throw new ApiError(400, "Invalid or expired code.");
    sessionStorage.setItem("mock_user", u.username);
    return wait(u);
  },
  async logout() { sessionStorage.removeItem("mock_user"); return wait(null); },
  async me() { return wait(session()); },

  async clients() { session(); return wait(CLIENTS); },
  async createClient(form) {
    const name = String(form.get("name") || "New client");
    const c: ClientSummary = { id: CLIENTS.length + 1, name, initials: name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase(), color: "#4F46E5", industry: String(form.get("industry") || ""), teamLead: "Riya Sharma" };
    CLIENTS.push(c);
    return wait(c, 400);
  },
  async calendar(clientId, month, mine) {
    const me = session();
    const client = CLIENTS.find((c) => c.id === clientId) ?? CLIENTS[0];
    let items = client.id === 1 ? ITEMS.filter((i) => i.date.startsWith(month)) : [];
    if (mine) items = items.filter((i) => i.assignee === me.name || me.name === "Neha Kapoor");
    const count = (formats: string[]) => items.filter((i) => formats.includes(i.format) && ["approved", "posted"].includes(i.status)).length;
    return wait({
      client, month, items,
      events: { "2026-12-24": "Xmas Eve", "2026-12-25": "Christmas", "2026-12-31": "NYE" },
      quotas: [
        { label: "Posts", done: count(["Post", "Carousel"]), total: 12 }, { label: "Stories", done: count(["Story"]), total: 10 },
        { label: "Reels", done: count(["Reel"]), total: 6 }, { label: "YouTube", done: count(["Short", "Video"]), total: 2 },
        { label: "Google Business", done: count(["Update"]), total: 4 }, { label: "Blogs", done: count(["Blog"]), total: 2 }
      ]
    });
  },

  async creative(id) { return wait(detail(id)); },
  async review(id, action, comment = "") {
    const me = session();
    const it = ITEMS.find((i) => i.id === id)!;
    const next = transition(it.status, me.role, action);
    if (!next) throw new ApiError(403, "You can’t do that at this stage.");
    it.status = next;
    const thread: Thread = me.role === "client" ? "client" : "team";
    const msgs = seedThread(id);
    msgs.push(sys(Date.now(), "team", `${me.name} ${action === "approve" ? "approved" : action === "submit" ? "submitted" : "requested changes"}${comment ? ": " + comment : ""}`, new Date().toISOString()));
    if (me.role === "client" && comment) msgs.push({ id: Date.now() + 1, thread, system: false, text: comment, link: null, author: author(me), createdAt: new Date().toISOString(), attachments: [] });
    return wait(detail(id));
  },
  async uploadVersion(id) { return wait(detail(id)); },
  async messages(id, thread) {
    const me = session();
    if (me.role === "client" && thread === "team") throw new ApiError(403, "Not allowed.");
    return wait(seedThread(id).filter((m) => m.thread === thread));
  },
  async sendMessage(id: number, msg: NewMessage) {
    const me = session();
    const m: ChatMessage = {
      id: Date.now(), thread: msg.thread, system: false, text: msg.text, link: msg.link || null, author: author(me),
      createdAt: new Date().toISOString(),
      attachments: msg.files.map((f, i) => ({ id: i, name: f.name, size: f.size, url: URL.createObjectURL(f),
        kind: f.type.startsWith("image/") ? "image" : f.type.startsWith("video/") ? "video" : "file" }))
    };
    seedThread(id).push(m);
    return wait(m);
  },

  async dashboard() {
    session();
    const pipeline = Object.fromEntries((["draft", "progress", "tl", "changes", "admin", "client", "approved", "posted"] as Status[]).map((s) => [s, 0])) as Dashboard["pipeline"];
    Object.assign(pipeline, { draft: 72, progress: 64, tl: 18, changes: 6, admin: 7, client: 21, approved: 42, posted: 188 });
    const queue = ITEMS.filter((i) => i.status === "admin").map((i, n) => ({ id: i.id, title: i.title, client: "Brew Haven Café", platform: i.platform, format: i.format,
      postAt: `${i.date}T13:00:00Z`, by: i.assignee, tlBy: "Riya Sharma", waitingHours: [26, 20, 6][n] ?? 2, thumb: ["#3B1F12", "#7C2D12", "#0E7490"][n % 3] }));
    return wait<Dashboard>({
      kpis: { activeClients: 18, newClients: 2, creativesThisMonth: 412, posted: 188, awaitingMe: queue.length, oldestWaitingHours: 26, overdue: 9, overdueClients: 4, clientApprovalRate: 86 },
      pipeline, queue,
      clients: [{ id: 1, name: "Brew Haven Café", done: 13, total: 36, late: 0 }, { id: 2, name: "Pulse Dental", done: 18, total: 24, late: 0 }, { id: 3, name: "UrbanNest Realty", done: 9, total: 30, late: 3 }],
      team: [{ name: "Neha Kapoor", initials: "NK", color: "#C1215B", role: "Video editor", open: 11 }, { name: "Aman Verma", initials: "AV", color: "#1E7E34", role: "Designer", open: 14 }, { name: "Kabir Rao", initials: "KR", color: "#3E4784", role: "Designer", open: 9 }, { name: "Riya Sharma", initials: "RS", color: "#4F46E5", role: "Team Lead", open: 6 }]
    });
  },

  async reviews() {
    const me = session();
    if (me.role !== "client") throw new ApiError(403, "Clients only.");
    const thumbs = ["#7C2D12", "#3B1F12", "#9A3412", "#44403C"];
    return wait<Review[]>(ITEMS.filter((i) => ["client", "approved", "changes"].includes(i.status) && i.date <= "2026-12-12").map((i, n) => ({
      id: i.id, title: i.title, platform: i.platform, format: i.format, postAt: `${i.date}T13:00:00Z`, thumb: thumbs[n % 4],
      ratio: i.format === "Reel" ? "9 / 16" : i.format === "Blog" ? "4 / 3" : "4 / 5",
      caption: "Fresh from the Brew Haven kitchen — see you at the counter. #BrewHaven",
      status: i.status === "client" ? "pending" : i.status === "changes" ? "changes" : "approved",
      thread: seedThread(i.id).filter((m) => m.thread === "client" && !m.system)
    })));
  }
};
