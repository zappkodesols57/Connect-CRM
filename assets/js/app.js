/* =========================================================
   connectCRM — base front-end script (vanilla JS, no build step)
   Each page sets <body data-page="..."> and gets its own init below.
   Demo data lives in DEMO; replace it with API calls in your backend.
   ========================================================= */
(function () {
  "use strict";

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /* ---------- Session (demo only — use real auth + server-side roles) ---------- */
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage unavailable */ } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } }
  };

  /* Role → landing panel. The server should return the role after authentication. */
  const ROLE_HOME = {
    admin: "admin.html",
    manager: "admin.html",
    teamlead: "calendar.html",
    designer: "creative.html",
    editor: "creative.html",
    writer: "creative.html",
    client: "client.html"
  };

  const DEMO_USERS = {
    "manish.jain": { name: "Manish Jain", ini: "MJ", role: "admin", label: "Admin / Manager", color: "#C4320A" },
    "riya.sharma": { name: "Riya Sharma", ini: "RS", role: "teamlead", label: "Team Lead", color: "#3E4784" },
    "neha.kapoor": { name: "Neha Kapoor", ini: "NK", role: "editor", label: "Video editor", color: "#C1215B" },
    "ananya@brewhaven.in": { name: "Ananya Desai", ini: "AD", role: "client", label: "Client · Brew Haven Café", color: "#7A2E0E" }
  };

  /* ---------- Shared UI ---------- */
  function toast(msg) {
    let t = $(".toast");
    if (!t) { t = document.createElement("div"); t.className = "toast"; t.setAttribute("role", "status"); document.body.appendChild(t); }
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(t._h);
    t._h = setTimeout(() => t.classList.remove("show"), 2400);
  }

  function initShell() {
    const menu = $(".menu-btn");
    const overlay = $(".overlay");
    if (menu) menu.addEventListener("click", () => document.body.classList.toggle("nav-open"));
    if (overlay) overlay.addEventListener("click", () => document.body.classList.remove("nav-open", "chat-open"));
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") document.body.classList.remove("nav-open", "chat-open"); });

    // Role guard (demo). Clients may only use the client portal.
    // Enforce this on the server too — front-end checks are not security.
    const user = store.get("crm_user");
    if (user && user.role === "client" && $(".sidebar")) { location.replace("client.html"); return; }

    // Current user chip in the topbar
    const chip = $("[data-user-chip]");
    if (chip && user) {
      chip.innerHTML = `<span class="avatar" style="background:${user.color}">${esc(user.ini)}</span>`;
      chip.setAttribute("aria-label", `${user.name}, ${user.label}`);
    }
    $$("[data-logout]").forEach((b) => b.addEventListener("click", () => { store.del("crm_user"); location.href = "index.html"; }));
  }

  /* Status + platform maps used across pages */
  const STATUS = {
    draft: "Draft", progress: "In progress", tl: "TL review", changes: "Changes requested",
    admin: "Admin review", client: "Client review", approved: "Approved", posted: "Posted"
  };
  const PLATFORM = { ig: "Instagram", fb: "Facebook", yt: "YouTube", gb: "Google Business", wb: "Website / Blog" };
  const STEP_LEVEL = { draft: 0, progress: 0, changes: 0, tl: 1, admin: 2, client: 3, approved: 4, posted: 4 };

  /* =========================================================
     LOGIN
     ========================================================= */
  function initLogin() {
    const form = $("#loginForm");
    const user = $("#username");
    const pass = $("#password");
    const err = $("#loginError");

    $(".pw-toggle").addEventListener("click", (e) => {
      const show = pass.type === "password";
      pass.type = show ? "text" : "password";
      e.currentTarget.textContent = show ? "Hide" : "Show";
      e.currentTarget.setAttribute("aria-pressed", String(show));
    });

    $$("[data-demo]").forEach((b) => b.addEventListener("click", () => {
      user.value = b.dataset.demo; pass.value = "demo1234"; err.hidden = true; user.focus();
    }));

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const u = user.value.trim().toLowerCase();
      if (!u || !pass.value) return showErr("Enter your username and password.");
      // TODO: replace with POST /api/login → { user, role }
      const account = DEMO_USERS[u];
      if (!account) return showErr("That username and password don’t match. Try again or reset your password.");
      store.set("crm_user", { username: u, ...account });
      location.href = ROLE_HOME[account.role] || "calendar.html";
    });

    function showErr(m) { err.textContent = m; err.hidden = false; }
  }

  /* =========================================================
     CALENDAR
     ========================================================= */
  const CAL_ITEMS = {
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
    23: [["ig", "Story", "Advent day 23", "draft"]],
    24: [["ig", "Reel", "Christmas Eve", "draft"], ["fb", "Post", "Holiday hours", "draft"], ["gb", "Update", "Closed 25th", "draft"]],
    25: [["ig", "Post", "Merry Christmas", "draft"], ["fb", "Post", "Merry Christmas", "draft"]],
    28: [["wb", "Blog", "Year in coffee", "draft"]],
    29: [["ig", "Post", "Thank you 2026", "draft"]],
    31: [["ig", "Reel", "NYE countdown", "draft"], ["ig", "Story", "NYE hours", "draft"]]
  };
  const CAL_EVENTS = { 24: "Xmas Eve", 25: "Christmas", 31: "NYE" };
  const TEAM = ["Aman Verma (Designer)", "Neha Kapoor (Editor)", "Kabir Rao (Designer)"];

  function initCalendar() {
    const state = { year: 2026, month: 11, today: new Date(2026, 11, 14), off: new Set(), selected: "14-0" };
    const grid = $("#calGrid");
    const agenda = $("#calAgenda");
    const label = $("#monthLabel");
    const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

    $$("[data-platform]").forEach((chip) => chip.addEventListener("click", () => {
      const p = chip.dataset.platform;
      state.off.has(p) ? state.off.delete(p) : state.off.add(p);
      chip.setAttribute("aria-pressed", String(!state.off.has(p)));
      render();
    }));
    $$("[data-month-step]").forEach((b) => b.addEventListener("click", () => {
      state.month += Number(b.dataset.monthStep);
      if (state.month < 0) { state.month = 11; state.year--; }
      if (state.month > 11) { state.month = 0; state.year++; }
      render();
    }));
    $$(".segmented button").forEach((b) => b.addEventListener("click", () => {
      $$(".segmented button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      toast(`${b.textContent} view — hook up in your app`);
    }));

    function itemsFor(day) {
      // Demo data exists only for December 2026
      if (state.year !== 2026 || state.month !== 11) return [];
      return (CAL_ITEMS[day] || []).map((r, i) => ({ key: `${day}-${i}`, day, pf: r[0], format: r[1], title: r[2], status: r[3] }))
        .filter((it) => !state.off.has(it.pf));
    }

    function itemBtn(it) {
      return `<button class="cal-item st-${it.status}${it.key === state.selected ? " is-selected" : ""}" data-key="${it.key}" title="${esc(it.title)} · ${STATUS[it.status]}">
        <span class="pf pf-${it.pf}">${it.pf.toUpperCase()}</span><span>${esc(it.title)}</span></button>`;
    }

    function render() {
      label.textContent = `${MONTHS[state.month]} ${state.year}`;
      const first = new Date(state.year, state.month, 1);
      const offset = (first.getDay() + 6) % 7; // Monday-first
      const days = new Date(state.year, state.month + 1, 0).getDate();
      const prevDays = new Date(state.year, state.month, 0).getDate();
      const cells = Math.ceil((offset + days) / 7) * 7;
      let html = "", list = "";

      for (let i = 0; i < cells; i++) {
        const d = i - offset + 1;
        const inMonth = d >= 1 && d <= days;
        const n = inMonth ? d : (d < 1 ? prevDays + d : d - days);
        const isToday = inMonth && state.today.getFullYear() === state.year && state.today.getMonth() === state.month && state.today.getDate() === d;
        const items = inMonth ? itemsFor(d) : [];
        const ev = inMonth && state.month === 11 ? CAL_EVENTS[d] : "";
        html += `<div class="cal-day${inMonth ? "" : " is-out"}${isToday ? " is-today" : ""}">
          <div class="row" style="gap:4px"><span class="cal-num">${n}</span>${ev ? `<span class="cal-event">${ev}</span>` : ""}</div>
          ${items.slice(0, 3).map(itemBtn).join("")}
          ${items.length > 3 ? `<span class="cal-more">+${items.length - 3} more</span>` : ""}
        </div>`;
        if (inMonth && items.length) {
          const wd = new Date(state.year, state.month, d).toLocaleDateString("en", { weekday: "short" });
          list += `<div class="agenda-day"><div class="agenda-date"><small>${wd}</small><b>${d}</b></div><div class="agenda-items">${items.map(itemBtn).join("")}</div></div>`;
        }
      }
      grid.innerHTML = html;
      agenda.innerHTML = list || `<p class="muted" style="padding:20px">No creatives planned for this month.</p>`;
      renderPreview();
    }

    function renderPreview() {
      const [day, idx] = state.selected.split("-").map(Number);
      const it = itemsFor(day)[idx] || null;
      const panel = $("#previewPanel");
      if (!it) { panel.querySelector("[data-p=title]").textContent = "Select a creative"; return; }
      const lvl = STEP_LEVEL[it.status];
      panel.querySelector("[data-p=date]").textContent = `Dec ${day}, 2026`;
      panel.querySelector("[data-p=title]").textContent = it.title;
      panel.querySelector("[data-p=status]").className = `badge st-${it.status}`;
      panel.querySelector("[data-p=status]").textContent = STATUS[it.status];
      panel.querySelector("[data-p=format]").innerHTML = `<span class="pf pf-${it.pf}">${it.pf.toUpperCase()}</span>${PLATFORM[it.pf]} ${it.format}`;
      panel.querySelector("[data-p=who]").textContent = TEAM[(day + idx) % 3];
      panel.querySelector("[data-p=due]").textContent = `Dec ${Math.max(1, day - 2)}`;
      panel.querySelector("[data-p=steps]").innerHTML = [0, 1, 2, 3].map((i) => `<i class="${i < lvl ? "done" : i === lvl ? "current" : ""}"></i>`).join("");
    }

    document.addEventListener("click", (e) => {
      const btn = e.target.closest(".cal-item");
      if (!btn) return;
      state.selected = btn.dataset.key;
      $$(".cal-item").forEach((b) => b.classList.toggle("is-selected", b.dataset.key === state.selected));
      renderPreview();
      if (window.matchMedia("(max-width: 1200px)").matches) $("#previewPanel").scrollIntoView({ behavior: "smooth", block: "start" });
    });

    render();
  }

  /* =========================================================
     CREATIVE WORKSPACE + CHAT
     ========================================================= */
  const THREADS = {
    team: [
      { sys: "Neha submitted v3 for Team Lead review · Dec 12, 7:40 PM" },
      { ini: "NK", color: "#C1215B", name: "Neha Kapoor", role: "Video editor", time: "7:42 PM", text: "v3 is up. Changed the opening to the cup pour and added the countdown number. Raw clips attached.", files: [{ type: "MP4", color: "#7A5AF8", name: "countdown_raw_clips.mp4", size: "84 MB" }] },
      { ini: "AV", color: "#1E7E34", name: "Aman Verma", role: "Designer", time: "8:05 PM", text: "New stills from the Dec shoot for the end card.", images: ["cup_v2.jpg", "roll_close.jpg"] },
      { ini: "RS", color: "#3E4784", name: "Riya Sharma", role: "Team Lead", time: "Today 9:15 AM", text: "@Neha looks great. Logo must sit 60px inside the safe zone — see guideline PDF p.4. Also this trend for pacing:", files: [{ type: "PDF", color: "#B42318", name: "BrewHaven_Brand_Guidelines.pdf", size: "3.2 MB" }], link: { title: "Reference: holiday reel trend", url: "https://example.com" } },
      { ini: "MJ", color: "#C4320A", name: "Manish Jain", role: "Manager", time: "Today 9:40 AM", text: "Once TL approves, I’ll review before lunch so it reaches the client by 2 PM." }
    ],
    client: [
      { sys: "Client sees this thread only after Admin approval" },
      { ini: "BH", color: "#7A2E0E", name: "Ananya (Brew Haven)", role: "Client", time: "Dec 9", text: "Previous reel feedback: please always show the price on the end card." }
    ]
  };

  function msgHTML(m) {
    if (m.sys) return `<div class="msg-sys">${esc(m.sys)}</div>`;
    const files = (m.files || []).map((f) => `<a class="file-card" href="${f.url || "#"}" ${f.url ? 'download="' + esc(f.name) + '"' : ""}>
      <span class="file-ico" style="background:${f.color}">${esc(f.type)}</span>
      <span style="min-width:0"><b class="small" style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(f.name)}</b><span class="muted small">${esc(f.size)}</span></span></a>`).join("");
    const imgs = m.images ? `<div class="img-row">${m.images.map((src) => /^(blob:|https?:)/.test(src)
      ? `<img class="img-thumb" src="${src}" alt="Attached image">` : `<div class="img-thumb">${esc(src)}</div>`).join("")}</div>` : "";
    const link = m.link ? `<a class="file-card" href="${esc(m.link.url)}" target="_blank" rel="noopener"><span style="min-width:0"><b class="small" style="display:block;color:var(--ink)">${esc(m.link.title)}</b><span class="muted small" style="overflow-wrap:anywhere">${esc(m.link.url)}</span></span></a>` : "";
    return `<div class="msg"><span class="avatar" style="background:${m.color}">${esc(m.ini)}</span>
      <div class="msg-body"><div class="msg-meta"><b>${esc(m.name)}</b>${esc(m.role)} · ${esc(m.time)}</div>
      ${m.text ? `<div class="msg-text">${esc(m.text)}</div>` : ""}${imgs}${files}${link}</div></div>`;
  }

  function initCreative() {
    const body = $("#chatBody");
    const note = $("#chatNote");
    const input = $("#chatInput");
    const fileInput = $("#chatFile");
    const pending = $("#attachList");
    const linkRow = $("#linkRow");
    let tab = "team";
    let attachments = [];

    function renderChat() {
      body.innerHTML = THREADS[tab].map(msgHTML).join("");
      body.scrollTop = body.scrollHeight;
      const internal = tab === "team";
      note.className = `chat-note ${internal ? "internal" : "client"}`;
      note.textContent = internal ? "Internal only — clients never see this thread." : "Visible to the client. Keep it final and polished.";
      input.placeholder = internal ? "Message the team… use @ to mention" : "Reply to client suggestions…";
    }

    $$("[data-chat-tab]").forEach((t) => t.addEventListener("click", () => {
      tab = t.dataset.chatTab;
      $$("[data-chat-tab]").forEach((x) => x.setAttribute("aria-selected", String(x === t)));
      renderChat();
    }));

    // Attachments: image / video / pdf all go through one hidden file input
    $$("[data-attach]").forEach((b) => b.addEventListener("click", () => {
      fileInput.accept = { image: "image/*", video: "video/*", file: ".pdf,.doc,.docx,.xls,.xlsx,.zip,.ppt,.pptx" }[b.dataset.attach];
      fileInput.click();
    }));
    fileInput.addEventListener("change", () => {
      Array.from(fileInput.files).forEach((f) => attachments.push(f));
      fileInput.value = "";
      renderPending();
    });
    $("[data-link-toggle]").addEventListener("click", () => { linkRow.hidden = !linkRow.hidden; if (!linkRow.hidden) $("#linkInput").focus(); });
    $("[data-mention]").addEventListener("click", () => { input.value += (input.value && !input.value.endsWith(" ") ? " " : "") + "@"; input.focus(); });

    function renderPending() {
      pending.innerHTML = attachments.map((f, i) => `<span class="attach-pill">${esc(f.name)}<button type="button" aria-label="Remove ${esc(f.name)}" data-rm="${i}">×</button></span>`).join("");
    }
    pending.addEventListener("click", (e) => {
      const rm = e.target.closest("[data-rm]");
      if (rm) { attachments.splice(Number(rm.dataset.rm), 1); renderPending(); }
    });

    function fmtSize(b) { return b > 1048576 ? (b / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(b / 1024)) + " KB"; }

    $("#chatForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const text = input.value.trim();
      const url = $("#linkInput").value.trim();
      if (!text && !attachments.length && !url) return;
      const user = store.get("crm_user") || { name: "Riya Sharma", ini: "RS", label: "Team Lead", color: "#3E4784" };
      const images = attachments.filter((f) => f.type.startsWith("image/")).map((f) => URL.createObjectURL(f));
      const files = attachments.filter((f) => !f.type.startsWith("image/")).map((f) => ({
        type: (f.name.split(".").pop() || "FILE").toUpperCase().slice(0, 4),
        color: f.type.startsWith("video/") ? "#7A5AF8" : f.type === "application/pdf" ? "#B42318" : "#475467",
        name: f.name, size: fmtSize(f.size), url: URL.createObjectURL(f)
      }));
      THREADS[tab].push({ ini: user.ini, color: user.color, name: user.name, role: user.label, time: "now", text,
        images: images.length ? images : null, files, link: url ? { title: url.replace(/^https?:\/\//, "").split("/")[0], url: /^https?:/.test(url) ? url : "https://" + url } : null });
      // TODO: POST /api/creatives/:id/messages (multipart) and broadcast via WebSocket
      input.value = ""; $("#linkInput").value = ""; linkRow.hidden = true; attachments = []; renderPending();
      renderChat();
    });
    input.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); $("#chatForm").requestSubmit(); } });

    // Mobile chat sheet
    $$("[data-chat-open]").forEach((b) => b.addEventListener("click", () => document.body.classList.add("chat-open")));
    $$("[data-chat-close]").forEach((b) => b.addEventListener("click", () => document.body.classList.remove("chat-open")));

    // Versions
    $$(".versions button").forEach((b) => b.addEventListener("click", () => {
      $$(".versions button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      $("#versionTag").textContent = "Version " + b.dataset.version;
    }));

    // Detail tabs
    $$("[data-detail-tab]").forEach((t) => t.addEventListener("click", () => {
      $$("[data-detail-tab]").forEach((x) => x.setAttribute("aria-selected", String(x === t)));
      $$("[data-detail-panel]").forEach((p) => { p.hidden = p.dataset.detailPanel !== t.dataset.detailTab; });
    }));

    // Approve / request changes
    const changeBox = $("#changeBox");
    $$("[data-reject]").forEach((b) => b.addEventListener("click", () => { changeBox.hidden = !changeBox.hidden; if (!changeBox.hidden) $("#changeText").focus(); }));
    $("#sendBack").addEventListener("click", () => {
      const reason = $("#changeText").value.trim();
      if (!reason) { $("#changeText").focus(); return toast("Add what needs to change"); }
      THREADS.team.push({ sys: "Riya requested changes: " + reason });
      changeBox.hidden = true; setStage(1, "Changes requested", "st-changes"); renderChat(); toast("Sent back to editor");
    });
    $("#approveBtn").addEventListener("click", () => {
      THREADS.team.push({ sys: "Riya approved v3 → sent to Admin / Manager" });
      setStage(4, "Awaiting Admin review", "st-admin"); renderChat(); toast("Approved and sent to Admin");
      $("#approveBtn").disabled = true; $("#approveBtn").textContent = "Sent to Admin ✓";
    });

    function setStage(stage, label, cls) {
      $$(".stepper .step").forEach((s, i) => {
        s.classList.toggle("done", i < stage); s.classList.toggle("current", i === stage);
        s.querySelector(".step-dot").textContent = i < stage ? "✓" : String(i + 1);
      });
      const st = $("#statusBadge"); st.className = "badge " + cls; st.textContent = label;
    }

    renderChat();
  }

  /* =========================================================
     ADMIN DASHBOARD
     ========================================================= */
  function initAdmin() {
    const count = $("#pendingCount");
    document.addEventListener("click", (e) => {
      const b = e.target.closest("[data-queue-action]");
      if (!b) return;
      const item = b.closest(".queue-item");
      const title = item.querySelector("strong").textContent;
      item.style.opacity = ".4";
      setTimeout(() => { item.remove(); count.textContent = $$(".queue-item").length; }, 250);
      toast(b.dataset.queueAction === "approve" ? `“${title}” sent to client` : `“${title}” returned to Team Lead`);
    });
    $("#bulkApprove").addEventListener("click", () => {
      const checked = $$(".queue-item input:checked");
      if (!checked.length) return toast("Select creatives first");
      checked.forEach((c) => c.closest(".queue-item").remove());
      count.textContent = $$(".queue-item").length;
      toast(`${checked.length} creative(s) sent to client`);
    });
  }

  /* =========================================================
     ONBOARDING
     ========================================================= */
  function initOnboarding() {
    const logo = $("#logoInput");
    const drop = $("#logoDrop");
    drop.addEventListener("click", () => logo.click());
    drop.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); logo.click(); } });
    logo.addEventListener("change", () => {
      const f = logo.files[0];
      if (f) drop.innerHTML = `<img src="${URL.createObjectURL(f)}" alt="Client logo preview">`;
    });
    const total = () => { $("#totalDeliverables").textContent = $$(".qty input").reduce((s, i) => s + (parseInt(i.value, 10) || 0), 0); };
    $$(".qty input").forEach((i) => i.addEventListener("input", total));
    total();
    $$(".tone .chip").forEach((c) => c.addEventListener("click", () => c.setAttribute("aria-pressed", String(c.getAttribute("aria-pressed") !== "true"))));
    $("#onboardForm").addEventListener("submit", (e) => {
      e.preventDefault();
      // TODO: POST /api/clients then generate calendar slots from deliverables
      toast("Client saved — generating December calendar…");
      setTimeout(() => (location.href = "calendar.html"), 900);
    });
  }

  /* =========================================================
     CLIENT PORTAL
     ========================================================= */
  const REVIEWS = [
    { id: "a", title: "Cinnamon roll ASMR", platform: "Instagram reel", date: "Wed, Dec 9 · 6:30 PM", thumb: "#7C2D12", ratio: "9 / 16", status: "pending",
      caption: "That first pull-apart moment. Fresh cinnamon rolls, out of the oven every morning at 8. Tag someone who owes you breakfast. #BrewHaven #CinnamonRoll",
      thread: [{ ini: "RS", color: "#3E4784", name: "Riya", role: "Brew Haven account team", time: "Dec 8", text: "Shared for your approval — price added on the end card as you asked last time." }] },
    { id: "b", title: "5 winter drinks to try", platform: "Website blog", date: "Thu, Dec 10", thumb: "#3B1F12", ratio: "4 / 3", status: "pending",
      caption: "From the gingerbread latte to our spiced orange cold brew — five seasonal drinks worth braving the queue for.", thread: [] },
    { id: "c", title: "Gift cards are here", platform: "Facebook post", date: "Tue, Dec 8", thumb: "#9A3412", ratio: "1 / 1", status: "approved",
      caption: "Give the gift of coffee. Brew Haven gift cards now available in-store and online.", thread: [] },
    { id: "d", title: "Customer spotlight", platform: "Instagram post", date: "Mon, Dec 7", thumb: "#44403C", ratio: "4 / 5", status: "approved",
      caption: "Meet Rohan, our Monday regular since day one.", thread: [] }
  ];
  const REVIEW_BADGE = { pending: ["Pending", "st-tl"], approved: ["Approved", "st-approved"], changes: ["Changes sent", "st-changes"] };

  function initClient() {
    let sel = "a";
    const list = $("#reviewList");

    function render() {
      list.innerHTML = REVIEWS.map((r) => `<button class="review-item" data-id="${r.id}" aria-current="${r.id === sel}">
        <span class="queue-thumb" style="background:${r.thumb};width:46px;height:56px"></span>
        <span style="flex:1;min-width:0"><b style="display:block;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(r.title)}</b><span class="small muted">${esc(r.platform)} · ${esc(r.date.split(" ·")[0])}</span></span>
        <span class="badge ${REVIEW_BADGE[r.status][1]}">${REVIEW_BADGE[r.status][0]}</span></button>`).join("");
      $("#pendingBadge").textContent = REVIEWS.filter((r) => r.status === "pending").length;
      const r = REVIEWS.find((x) => x.id === sel);
      const prev = $("#reviewPreview");
      prev.style.background = r.thumb; prev.style.aspectRatio = r.ratio;
      prev.querySelector("[data-r=platform]").textContent = r.platform;
      prev.querySelector("[data-r=title]").textContent = r.title;
      $("#reviewTitle").textContent = r.title;
      $("#reviewDate").textContent = "Scheduled for " + r.date;
      $("#reviewCaption").textContent = r.caption;
      $("#reviewActions").hidden = r.status !== "pending";
      const done = $("#reviewDone");
      done.hidden = r.status === "pending";
      done.textContent = r.status === "approved" ? "Approved — the agency will post it as scheduled." : "Suggestion sent — the agency will share a revised version.";
      $("#reviewThread").innerHTML = r.thread.length ? r.thread.map(msgHTML).join("") : `<p class="small muted">No suggestions yet.</p>`;
    }

    list.addEventListener("click", (e) => {
      const b = e.target.closest(".review-item");
      if (b) { sel = b.dataset.id; $("#suggestBox").hidden = true; render(); }
    });
    $("#approveCreative").addEventListener("click", () => { REVIEWS.find((r) => r.id === sel).status = "approved"; render(); toast("Thanks! Creative approved."); });
    $("#suggestToggle").addEventListener("click", () => { const box = $("#suggestBox"); box.hidden = !box.hidden; if (!box.hidden) $("#suggestText").focus(); });
    $("#suggestForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const t = $("#suggestText").value.trim();
      if (!t) return $("#suggestText").focus();
      const r = REVIEWS.find((x) => x.id === sel);
      r.status = "changes";
      r.thread.push({ ini: "AD", color: "#7A2E0E", name: "Ananya (you)", role: "Client", time: "now", text: t });
      $("#suggestText").value = ""; $("#suggestBox").hidden = true; render(); toast("Suggestion sent to the agency");
    });
    render();
  }

  /* ---------- Boot ---------- */
  document.addEventListener("DOMContentLoaded", () => {
    initShell();
    const page = document.body.dataset.page;
    ({ login: initLogin, calendar: initCalendar, creative: initCreative, admin: initAdmin, onboarding: initOnboarding, client: initClient }[page] || (() => {}))();
  });
})();
