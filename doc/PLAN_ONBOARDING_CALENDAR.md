# Connect CRM: Client Onboarding + Content Calendar + Approvals (plan)

Date: 14/12/2026
Design reference: "connectCRM UI design" (6 screens: Main, Calendar, Creative, Onboarding, Admin, Client).
Data reference: `november calender.xlsx` (the team's real monthly calendars, 13 client sheets).

Who does what:
- **Backend** (Tushar + Claude): Django / DRF, tasks B1–B7.
- **Frontend** (frontend dev): React, tasks F1–F7.

How we work in parallel: **contract first.** Section 4 fixes the API shape now. The frontend dev builds
against it (mock data with the same JSON). When a backend task is done, the frontend task switches to the
real API. If the contract has to change, the backend side updates this file first and tells the frontend dev.

---

## 0. API index: every endpoint and where it is used

Base URL in dev: the Vite proxy sends `/api/...` to Django on `127.0.0.1:8001`. Call everything through
`frontend/src/api/http.ts` (`apiFetch` / `apiJson`): it sends the session cookie and the `X-CSRFToken` header.
Roles: **A** = ADMIN, **M** = MANAGER (Team Lead), **E** = EMPLOYEE, **C** = CLIENT. "Team" = A + M + E.
Details and JSON examples for the new APIs are in section 4.

### 0.1 Login and users (already used by the app)

| Method + URL | Who | Used on screen | What it does |
| :--- | :--- | :--- | :--- |
| `GET /api/auth/csrf/` | anyone | App start | Sets the CSRF cookie |
| `POST /api/auth/login/` `{portal: admin\|team\|client, identifier, password}` | anyone | Admin / Team / Client login pages | Team logs in with the mobile number; client with its username |
| `POST /api/auth/logout/` | logged in | Sidebar "Sign out" | Ends the session |
| `GET /api/auth/me/` | logged in | App start (who am I, role) | Current user, role, client |
| `GET /api/auth/team-members/?active=true\|false&page=` | Team (A: all, others: active only) | Team page, every "assign to" dropdown | Team list (MANAGER + EMPLOYEE) |
| `POST /api/auth/team-members/` · `PATCH /api/auth/team-members/{id}/` | A | Team page: Add / Edit / Deactivate member | Create or edit a member |
| `POST /api/auth/client-users/` | A | Old client form (onboarding now does this) | Create a client portal login |
| `POST /api/auth/users/{id}/set-password/` | A | Team page, client settings | Reset a password |

### 0.2 Clients and onboarding

| Method + URL | Who | Used on screen | What it does |
| :--- | :--- | :--- | :--- |
| `GET /api/crm/clients/` · `GET /api/crm/clients/{id}/` | logged in (C: own only) | Sidebar "My clients", client lists, Brand Hub | Clients + brand fields |
| `POST/PATCH /api/crm/clients/...` | A | Old Brand Hub edit | Basic client edit |
| `POST /api/crm/clients/onboard/` | A, M | **F2 Onboarding wizard** (save) | Client + deliverables + team + client login in one call |
| `GET /api/crm/clients/{id}/onboard/` | Team | **F2** edit mode, client profile | Full onboarding data |
| `PATCH /api/crm/clients/{id}/onboard/` | A, client's TL | **F2** edit mode | Change only the fields sent |

### 0.3 Calendar and items

| Method + URL | Who | Used on screen | What it does |
| :--- | :--- | :--- | :--- |
| `POST /api/content/calendars/generate/` | A, M | **F2** last step "Generate calendar"; **F3** "New month" | Month slots from deliverables (all DRAFT) |
| `GET /api/content/calendars/?client=&month=&year=` | logged in (C: own) | **F3** month picker, client calendar list | Calendars with counts (not paginated: one row per client-month) |
| `GET /api/content/calendars/{id}/` | logged in (C: own, review-ready items only) | **F3** month grid | One calendar with its items |
| `POST /api/content/calendars/` | A, M | (rare) empty calendar by hand | Create a calendar |
| `GET /api/content/items/?calendar=&client=&platform=&status=&item_format=&assigned_to=&page=` | logged in (C: own, review-ready only) | **F3** list view + filters, "My tasks" (`assigned_to=me`), **F7** client lists | Items, paginated |
| `GET /api/content/items/{id}/` | logged in | **F3** side panel, **F5** creative page | One item with `allowed_actions`, `latest_version`, `comment_counts` |
| `PATCH /api/content/items/{id}/` | A, M: all fields; E (assigned): media fields only | **F5** brief / caption edit, **F3** assign + due date | Edit item (never `status`; content locked while in review) |
| `POST /api/content/items/` | A, M | **F3** "+ New creative" | Add one item (starts DRAFT) |

### 0.4 Excel import

| Method + URL | Who | Used on screen | What it does |
| :--- | :--- | :--- | :--- |
| `POST /api/content/calendars/import/sheets/` (file) | A, M | **F4** step 1, **F2** "Upload Excel" | Sheet names for the dropdown |
| `POST /api/content/calendars/import/` (file, sheet, client, month, year, …) | A, M (`replace` / `set_deliverables`: A or client's TL) | **F4** preview (`dry_run=true`) then save (`dry_run=false`) | Preview with row errors, then save |

### 0.5 Approval, chat and versions

| Method + URL | Who | Used on screen | What it does |
| :--- | :--- | :--- | :--- |
| `POST /api/content/items/{id}/transition/` `{action, reason?, posted_url?}` | depends on the step (section 2) | **F5** Approve / Request changes / Submit / Publish buttons, **F7** client Approve / Suggest changes | Moves the item one step |
| `POST /api/content/items/bulk-transition/` `{ids, action}` | the reviewer of that step | **F6** "Bulk approve selected" | Approve many at once |
| `GET /api/content/items/approvals/?step=tl\|admin\|client` | A, M, C (E gets 403) | **F6** approval queue, sidebar "Approvals" count (`count`), **F7** "To review" | Review queue, oldest first |
| `GET/POST /api/content/items/{id}/comments/?visibility=INTERNAL\|CLIENT` | Team: both; C: CLIENT only | **F5** right panel tabs "Team chat · internal" / "Client suggestions", **F7** suggestion thread | Chat + workflow events |
| `GET/POST /api/content/items/{id}/versions/` | GET: logged in (C: latest only); POST: assigned E, client's TL, A | **F5** version buttons v1/v2/v3 + "Upload new version" | Creative versions (links) |
| `GET /api/content/activities/` | logged in | **Old screens only.** New screens use `/comments/` | Legacy activity list |

### 0.6 Dashboard and social

| Method + URL | Who | Used on screen | What it does |
| :--- | :--- | :--- | :--- |
| `GET /api/content/dashboard/?month=&year=` | Team (C: 403) | **F6** KPI cards, pipeline bar, client progress, team workload; Team Lead and member home | Monthly numbers, scoped by role |
| `GET/POST/PATCH /api/social/accounts/` · `/api/social/metrics/` | read: logged in (C: own); write: A | Social Media Growth page (already built) | Followers / reach targets vs actuals |
| `GET /api/social/team-members/` | Team | Social page "assign" dropdown | Assignable members |

### 0.7 Test logins (local only)

Logins are in `doc/LOCAL_CREDENTIALS.md` (kept out of git; ask Tushar). Local data has 2 real clients with
November 2026 imported: **Prerna International School** (30 items) and **Kohinoor** (25 items), Team Lead Shreya.

---

## 1. Decisions (fixed)

| Topic | Decision |
| :--- | :--- |
| Roles | ADMIN, MANAGER, EMPLOYEE, CLIENT. **Team Lead = MANAGER** (no new role). |
| Platforms | Same as Social: INSTAGRAM, FACEBOOK, YOUTUBE, LINKEDIN, PINTEREST. |
| Approval | **Every** item (post, carousel, reel, story, video) goes through the full chain. |
| Excel | The team's current sheet format is the import format. Columns are found by **header name**, not by position. |
| Dates | API sends ISO (`2026-11-01`). UI shows DD/MM/YYYY. Time zone IST (Asia/Kolkata). |
| Lists | Server-side pagination everywhere (`page`, `page_size`, max 100). |

**Backend status (14/12/2026): B1–B7 all done** on branch `feature/onboarding-calendar` (115 tests pass).
Start with **section 0** below: every API, who can call it and on which screen it is used.

---

## 2. Approval flow (every item)

```
DRAFT ─► IN_PROGRESS ─► SUBMITTED ─► INTERNAL_APPROVED ─► READY_FOR_CLIENT ─► APPROVED ─► PUBLISHED
            ▲            (Manager       (Admin review)      (Client review)     (client ok)  (posted link)
            │             / TL review)
            └──────────── CHANGES_REQ ◄── a reject from any review step (reason required)
```

| Action | From status | To status | Who can do it | Extra |
| :--- | :--- | :--- | :--- | :--- |
| `start` | DRAFT, CHANGES_REQ | IN_PROGRESS | assigned EMPLOYEE, the client's Team Lead, ADMIN | |
| `submit` | DRAFT, IN_PROGRESS, CHANGES_REQ | SUBMITTED | assigned EMPLOYEE, the client's Team Lead, ADMIN | needs a creative link: upload a version first (it sets `media_url`) |
| `tl_approve` | SUBMITTED | INTERNAL_APPROVED | the client's Team Lead (any MANAGER if none is set), ADMIN | |
| `admin_approve` | INTERNAL_APPROVED | READY_FOR_CLIENT | ADMIN | client can see it from now on |
| `client_approve` | READY_FOR_CLIENT | APPROVED | CLIENT (own client only) | |
| `reject` | SUBMITTED, INTERNAL_APPROVED, READY_FOR_CLIENT | CHANGES_REQ | the reviewer of that step (TL / ADMIN / CLIENT); ADMIN at any step | `reason` **required** |
| `publish` | APPROVED | PUBLISHED | MANAGER, ADMIN | `posted_url` required |

Rules:
- Every action writes one `ItemActivity` row (who, what, when, reason). This is the audit trail.
- A CLIENT sees only items in READY_FOR_CLIENT, APPROVED and PUBLISHED, and only CLIENT-visible comments.

---

## 3. Backend tasks (Tushar + Claude)

Branch: `feature/onboarding-calendar`. Status: **all done** (B1 `c76eca5`, B2 `279532f`, B3 `c1249b9`, B4 `bfd7979`, B5 `c11d59e`, B7 `be81e62`, B6 `bd625de` + fix `ff3fb35`).

### B1. Client onboarding (full)
- `Client` new fields:
  - about, location, contact_name, contact_email, contact_phone
  - contract_start, contract_end
  - target_audience, goals, tone_of_voice (comma list), fonts, dos, donts
  - posting_days (e.g. `MON,WED,FRI,SAT`), posting_time (e.g. `18:30`)
  - `team_lead` (FK → MANAGER user), `team_members` (M2M → EMPLOYEE users)
- New table `ClientDeliverable` (prefix rule): client, platform, format, count_per_month. Unique on (client, platform, format).
- Formats: POST, CAROUSEL, REEL, STORY, VIDEO, SHORT.
- Old fields `target_creatives / target_reels / target_stories` are filled from the deliverables, so the old screens keep working.
- One API call creates or updates client + deliverables + team + client login.
- **Done when:** the onboarding API saves everything, a wrong value gives a clear field error, and tests pass.

### B2. Calendar create
- `CalendarItem` new fields: `platform`, `content` (the idea or copy text), `reference_url`, `posted_url`, `due_date`.
- `POST /api/content/calendars/generate/`: from the deliverables and posting days, create one item per deliverable in the month.
  - Spread items over the posting days.
  - Mark Indian festival / special days only if they are filled in by hand (no external API).
- The calendar list and detail return the items, with `?client=&month=&year=` filters.
- **Done when:** generate for a client with 20 creatives + 10 reels gives 30 items on the right days. Running it twice does not create duplicates.

### B3. Excel import + 2 real clients
- `POST /api/content/calendars/import/` (multipart: file, sheet, client, month, year, `dry_run`).
  - Finds the header row ("Sr. No" + "Date").
  - Maps columns by header name: Date, Days, Special Day, Content Pillar, Type, Content, Script, Visual, Status, Reference / Link, Reel bytes, Caption.
  - Columns without a header are guessed from their data: DONE/PENDING → status, http links → reference_url.
  - Reads "Content count" at the top (creatives / reel / stories) into the deliverables.
  - Type mapping: IMAGE / post → POST, Crousel Post → CAROUSEL, REEL → REEL, STORY → STORY.
  - `dry_run=true` returns a preview and a row-wise error list, and saves nothing.
- Command: `uv run python manage.py import_calendar "<file>" --sheet "<name>" --client <slug> --month 11 --year 2026`.
- Import November 2026 for **2 real clients** (default: International School and Kohinoor) into the local DB, then check them.
- A clean template `doc/templates/calendar_template.xlsx` for the team to use from next month (sheet "calendar" + a "how to fill" sheet; Type and Status have dropdowns).
- **Done when:** both sheets import with the right dates, types and statuses, the error list is correct for bad rows, and running it again does not duplicate.

### B4. Approval workflow
- `POST /api/content/items/{id}/transition/` with `{action, reason?, posted_url?}` follows the table in section 2.
- `POST /api/content/items/bulk-transition/` with `{ids:[], action}` (approve only, no reject).
- `GET /api/content/items/approvals/?step=tl|admin|client` returns the role's queue with `waiting_hours`.
- **Done when:** every allowed and blocked move is tested per role, a reject without a reason gives 400, and the audit rows are written.

### B5. Comments / chat per item
- `ItemActivity` new field `visibility`: INTERNAL (team chat) or CLIENT (client suggestions).
- New field `attachment_url` (link to an image, video, PDF or Drive file).
- `GET /api/content/items/{id}/comments/?visibility=` and `POST` to the same URL (paginated).
- A CLIENT can read and write only CLIENT comments.
- **Done when:** a client can never get INTERNAL comments (tested).

### B6. Versions (link first)
- New table `CreativeVersion`: item, version_no (auto 1, 2, 3…), file_url, note, uploaded_by, created_at.
- `GET/POST /api/content/items/{id}/versions/`.
- Real file upload comes later, because server storage must be decided first.

### B7. Dashboard API
- `GET /api/content/dashboard/?month=12&year=2026` returns:
  - KPIs: active clients, items this month, posted count, waiting for my approval, overdue, first-time client approval %
  - pipeline counts per status
  - client progress (done / total / late)
  - team workload (open items per member)

---

## 4. API contract (frontend builds on this)

All calls use the session cookie and the `X-CSRFToken` header (already done in `frontend/src/api/http.ts`).
Errors look like this: `{"field_name": ["message"]}` or `{"detail": "message"}`.

**Onboard client**: `POST /api/crm/clients/onboard/` (ADMIN, MANAGER). Read with `GET /api/crm/clients/{id}/onboard/` (any team user). Edit with `PATCH /api/crm/clients/{id}/onboard/` (ADMIN, or the client's Team Lead). `slug` is optional (made from the name). PATCH changes only the fields sent; `deliverables` and `team_members`, when sent, replace the old list.
```json
{
  "name": "Prerna International School", "industry": "Education", "website_url": "https://...",
  "about": "...", "location": "Nagpur", "contact_name": "...", "contact_email": "...", "contact_phone": "9xxxxxxxxx",
  "contract_start": "2026-12-01", "contract_end": "2027-11-30",
  "target_audience": "...", "goals": "...", "tone_of_voice": ["Warm", "Local"],
  "primary_color": "#7A2E0E", "secondary_color": "#F79009", "fonts": "Poppins, Lora",
  "dos": "...", "donts": "...", "guidelines": "...",
  "posting_days": ["MON", "WED", "FRI", "SAT"], "posting_time": "18:30",
  "deliverables": [
    {"platform": "INSTAGRAM", "format": "POST", "count_per_month": 20},
    {"platform": "INSTAGRAM", "format": "REEL", "count_per_month": 10},
    {"platform": "INSTAGRAM", "format": "STORY", "count_per_month": 30}
  ],
  "team_lead": 3, "team_members": [5, 7],
  "client_login": {"username": "prerna", "password": "..."}
}
```
Response `201`: the full client. Related fields come back like this:
```json
{"id": 7, "slug": "prerna-international-school", "tone_of_voice": ["Warm", "Local"], "posting_days": ["MON", "WED", "SAT"],
 "posting_time": "18:30", "deliverables_total": 60,
 "team_lead": {"id": 3, "name": "Shreya", "role": "MANAGER"},
 "team_members": [{"id": 5, "name": "Prachi", "role": "EMPLOYEE"}],
 "client_login": {"username": "prerna", "is_active": true}}
```
`client_login` is `null` when the client has no portal login yet. It can be sent only once (when there is no login).

**Generate calendar**: `POST /api/content/calendars/generate/` with `{"client": 5, "month": 12, "year": 2026}`.
The response (`201`) is the calendar with all its `items`, every item in status `DRAFT`. Posts, reels and videos
fall on the client's posting days; stories are spread over every day of the month. `due_date` = 2 days before the
post. If that month already has items, the answer is `400` with `{"detail": "December 2026 already has 60 items..."}`.
If the client has no deliverables, it is also `400`.

**Calendar list**: `GET /api/content/calendars/?client=5&month=12&year=2026` (`month` may be `12`, `dec` or `December`).
Each row has counts, not items:
```json
[{"id": 9, "client": 5, "client_name": "Prerna", "month": "December", "year": 2026, "title": "...", "status": "PLANNING",
  "target_creatives": 20, "target_reels": 10, "target_stories": 30, "items_count": 60, "posted_count": 0}]
```
`GET /api/content/calendars/{id}/` returns one calendar with `items`.

**Items (paginated)**: `GET /api/content/items/?calendar=9&client=5&platform=INSTAGRAM&status=DRAFT,SUBMITTED&item_format=REEL&assigned_to=5&page=1&page_size=50`.
`platform`, `status` and `item_format` accept comma lists (the param is `item_format` because DRF reserves `?format=`). The answer is `{"count", "next", "previous", "results": [...]}`, and one item looks like this:
```json
{
  "id": 41, "calendar": 9, "client": 5, "sr_no": 3, "scheduled_date": "2026-12-03", "scheduled_time": "06:30 PM",
  "day_of_week": "Thursday", "special_day": "", "content_pillar": "General", "platform": "INSTAGRAM", "format": "REEL",
  "content": "More than just a Diwali craft...", "visual_brief": "...", "reel_bytes_script": "...",
  "caption": "...", "hashtags": "...", "reference_url": "https://...",
  "status": "SUBMITTED", "assigned_to": {"id": 5, "name": "Prachi", "role": "EMPLOYEE"}, "due_date": "2026-12-01",
  "posted_url": "", "status_changed_at": "...", "waiting_hours": 5,
  "allowed_actions": ["tl_approve", "reject"], "comment_counts": {"internal": 4, "client": 1},
  "latest_version": {"version_no": 2, "file_url": "https://...", "created_at": "..."}
}
```
Formats: `IMAGE`, `CAROUSEL`, `REEL`, `STORY`, `VIDEO`, `SHORT`. To assign, send `{"assigned_to": <user id>}` (or `null`).
Edit an item with `PATCH /api/content/items/{id}/` (the brief and caption fields; status only through `transition`).

**Excel import** (ADMIN, MANAGER; multipart form, only `.xlsx`, max 10 MB). It takes two calls:
1. `POST /api/content/calendars/import/sheets/` with `file` returns `{"sheets": ["international calender", "kohinoor ", ...]}`. Show these as a dropdown.
2. `POST /api/content/calendars/import/` with `file`, `sheet`, `client`, `month` (1-12), `year`, `platform` (default `INSTAGRAM`),
   `dry_run` (default `true`), `replace` (default `false`) and `set_deliverables` (default `false`).
   - `dry_run=true` returns `200` with a preview, and saves nothing:
```json
{"sheet": "kohinoor ", "rows_ok": 25, "rows_failed": 1, "saved": false, "calendar": null,
 "content_count": {"POST": 20, "REEL": 10, "STORY": 30},
 "errors": [{"row": 34, "message": "Date missing or not a date."}],
 "preview": [{"sr_no": 1, "row": 21, "scheduled_date": "2026-11-01", "day_of_week": "Sunday", "format": "CAROUSEL",
              "status": "IN_PROGRESS", "content": "...", "visual_brief": "...", "special_day": "", "reference_url": "..."}]}
```
   - `dry_run=false` saves and returns `201` with `"saved": true, "calendar": <id>` and an empty `preview`.
   - If the month already has items, the answer is `400` `{"detail": "... Send replace=true to overwrite."}`. Ask the user, then resend with `replace=true`.
   - `set_deliverables=true` copies the sheet's "Content count" (creatives / reel / stories) into the client's deliverables for that platform.
   - A file problem gives `400` `{"detail": "..."}`; a missing field gives `400` `{"field": ["..."]}`.
   - Status from the sheet: `DONE` → `PUBLISHED`, `PENDING` → `IN_PROGRESS`, empty → `DRAFT`.

**Onboarding + Excel (wizard step 6):** after `POST /api/crm/clients/onboard/` succeeds, offer two choices for the first month:
- **"Generate calendar"**: `POST /api/content/calendars/generate/` (empty slots from the deliverables).
- **"Upload Excel"**: the 2 import calls above for the new client id, with `set_deliverables=true`, so the deliverables
  come from the sheet when the deliverables step was skipped.

**Approval**: `POST /api/content/items/{id}/transition/` with `{"action": "reject", "reason": "Logo too close to edge"}`
(`posted_url` too for `publish`). The response is the updated item.
- Every item has `allowed_actions` for the logged-in user (e.g. `["start", "submit"]`). **Show only those buttons.**
- Errors: `400 {"action": ["Cannot tl approve an item that is Draft."]}`, `400 {"reason": ["Please write what needs to change."]}`,
  `400 {"media_url": [...]}` (submit needs the creative link), `400 {"posted_url": [...]}`, `403 {"detail": "You are not allowed..."}`.
- `PATCH` with `status` gives `400`: status changes only through `transition`.
- When a Team Lead is not set on a client, any manager may act as its Team Lead.

**Bulk approve**: `POST /api/content/items/bulk-transition/` with `{"ids": [1, 2, 3], "action": "tl_approve"}` (also `admin_approve` and `client_approve`; max 100).
Each item passes or fails on its own: `{"done": [1, 2], "failed": [{"id": 3, "message": "..."}]}`.

**Approval queue**: `GET /api/content/items/approvals/?step=tl|admin|client&page=1` (paginated, oldest waiting first).
The default step comes from the role (MANAGER → tl, ADMIN → admin, CLIENT → client). A manager sees only its own clients. EMPLOYEE gets `403`.
Each row has `waiting_hours` and `status_changed_at`.

**Client view**: a CLIENT user only gets items in READY_FOR_CLIENT, APPROVED and PUBLISHED, in lists, calendar details and counts.

**Comments / chat**: `GET /api/content/items/{id}/comments/?visibility=INTERNAL|CLIENT&page=1` (oldest first, paginated)
and `POST` to the same URL with `{"text": "...", "visibility": "INTERNAL", "attachment_url": "https://..."}`.
```json
{"id": 1, "item": 41, "visibility": "INTERNAL", "action": "COMMENT", "text": "@Prachi check PDF p.4",
 "attachment_url": "https://...", "user": {"id": 3, "name": "Shreya", "role": "MANAGER"}, "created_at": "2026-12-14T09:15:00+05:30"}
```
- Two tabs: **Team chat · internal** (`INTERNAL`, the default for team posts) and **Client suggestions** (`CLIENT`).
- Workflow events come in the same list with `action` = `SUBMIT`, `TL_APPROVE`, `REJECT` and so on (show them as small system lines).
  `ADMIN_APPROVE`, `CLIENT_APPROVE`, `PUBLISH` and a client's `REJECT` are in the CLIENT thread; everything else is internal.
- A CLIENT user only ever gets the CLIENT thread, and only for items it can see. Its posts always go to CLIENT.
- Items carry `comment_counts`: `{"internal": 4, "client": 1}`. For a CLIENT user `internal` is `null`.
- `attachment_url` must be an http(s) link (Drive, image, PDF). Real file upload comes later.

**Edit lock**: while an item is `SUBMITTED` or later, `PATCH` cannot change `content`, `visual_brief`, `reel_bytes_script`, `caption`,
`hashtags`, `reference_url`, `media_url`, `uploaded_asset_url`, `media_type`, `format` or `platform` (answer `400`).
To change them, the reviewer rejects the item first (`CHANGES_REQ`). Planning fields (`assigned_to`, `due_date`, `scheduled_date`…) stay editable.

**Versions**: `GET|POST /api/content/items/{id}/versions/`. POST `{"file_url": "https://drive...", "note": "first cut"}` adds the next version (v1, v2…).
```json
{"id": 3, "item": 41, "version_no": 2, "file_url": "https://...", "note": "...",
 "uploaded_by": {"id": 5, "name": "Prachi", "role": "EMPLOYEE"}, "created_at": "..."}
```
- GET returns newest first (max 50). A CLIENT gets only the latest version, and only `id`, `item`, `version_no`, `file_url`, `created_at` (no `note`, no `uploaded_by`).
- Who can upload: the assigned member, the client's Team Lead, an admin. Only while the item is DRAFT, IN_PROGRESS or CHANGES_REQ (else `400 {"file_url": [...]}`).
- A new version becomes the item's `media_url`, so `submit` works after it. It also adds an internal `VERSION` line in team chat.
- Items carry `latest_version`: `{"version_no": 2, "file_url": "...", "created_at": "..."}` or `null`.
- `file_url` is a link for now (Drive, image, video, PDF). Real file upload comes later.

**Dashboard**: `GET /api/content/dashboard/?month=12&year=2026` (default: this month, IST). Team only; a CLIENT gets `403`.
ADMIN sees all clients (`scope: "all"`), a MANAGER the clients it leads (`"my_clients"`), an EMPLOYEE its own items (`"my_items"`).
```json
{"period": {"month": 12, "year": 2026, "start": "2026-12-01", "end": "2026-12-31", "today": "2026-12-14"},
 "scope": "all",
 "kpis": {"active_clients": 2, "onboarded_this_month": 1, "items": 55, "posted": 16, "posted_pct": 29,
          "waiting_for_me": 7, "waiting_oldest_since": "2026-12-13T08:10:00Z", "overdue": 9, "overdue_clients": 4,
          "unassigned": 3, "first_time_client_approval_pct": 86},
 "pipeline": [{"status": "DRAFT", "count": 37}, {"status": "IN_PROGRESS", "count": 2}, ...8 statuses in flow order],
 "clients": [{"id": 7, "name": "Kohinoor", "slug": "kohinoor", "primary_color": "#B45309", "done": 7, "total": 25, "late": 3, "pct": 28}],
 "team": [{"id": 5, "name": "Prachi", "role": "EMPLOYEE", "designation": "...", "open": 11, "late": 2, "clients": 3}]}
```
- `waiting_for_me`: ADMIN = items in Admin review, MANAGER = items in TL review, EMPLOYEE = its open to-dos.
- `overdue`: `due_date` before today and still with the maker (DRAFT, IN_PROGRESS, CHANGES_REQ).
- `first_time_client_approval_pct`: of the items the client reviewed, the share approved without a client reject (`null` when none).
- `onboarded_this_month` is only for ADMIN (`null` for others). `team` is empty for an EMPLOYEE.
- `clients` and `team` are capped at 100 rows each.

---

## 5. Frontend tasks (frontend dev)

Use the design's look:
- Background `#F5F6F8`; white cards with a 1px `#E4E7EC` border and 14px radius.
- Primary colour indigo `#4F46E5`.
- Fonts: Inter (text) and Space Grotesk (headings).
- Status colours as in the design's Calendar legend.
- Use the real data and names, not the design's sample data (Brew Haven and so on).
- Follow the project rules: DD/MM/YYYY dates, an eye toggle on every password field, server-side pagination, and `.strip()`-safe inputs.

| # | Task | Screen in the design | API | Done when |
| :--- | :--- | :--- | :--- | :--- |
| F1 | Theme + new white sidebar (nav: Dashboard, Content calendar, Clients, Approvals + count, Team, Social growth, Reports; "My clients" list) | Calendar (left nav) | none | All admin and team pages use the new theme; nothing broken |
| F2 | Onboarding wizard, 6 steps (business, audience, deliverables per platform with live total, brand, team + client login, review → "Save & generate calendar" or "Save & upload Excel") | Onboarding | onboard, generate, import | New client saved, calendar generated, errors shown per field |
| F3 | Content calendar: month grid, platform badges, status colours, quota bars, platform / status / member filters, right "Selected item" panel, Month / List views | Calendar | calendars, items | Real items show; filters work; clicking an item opens the panel |
| F4 | Excel import: upload → pick sheet → preview with error rows → confirm | (new) | import (`dry_run` then save) | The November sheet shows a preview; confirm saves it |
| F5 | Creative workspace: brief, caption, specs, 7-step tracker, versions, Approve / Request changes (reason box), chat with "Team chat · internal" and "Client suggestions" tabs | Creative | items, transition, comments, versions | Each role sees only its allowed buttons; reject needs a reason |
| F6 | Admin dashboard: KPI cards, pipeline bar, approval queue with checkboxes + bulk approve, client progress, team workload | Admin | dashboard, approvals, bulk-transition | The numbers match the DB; bulk approve works |
| F7 | Client portal: "Ready for your review" list, big preview, Approve / Suggest changes, suggestion thread; tabs To review / Calendar / Posted | Client | items, transition, comments | The client sees only items ready for them, never internal chat |

Order: F1 now (needs no API), then F2 + F3 (after B1 + B2), then F4 (B3), then F5 + F7 (B4 + B5), then F6 (B7).

---

## 6. Timeline (order, not dates)

| Step | Backend | Frontend |
| :--- | :--- | :--- |
| 1 | B1 onboarding | F1 theme + sidebar |
| 2 | B2 calendar generate | F2 wizard (on mock data, then the real API) |
| 3 | B3 Excel import + 2 real clients | F3 calendar (real data from the 2 clients) |
| 4 | B4 approvals + B5 comments | F4 import screen, F5 creative workspace |
| 5 | B7 dashboard, B6 versions | F6 dashboard, F7 client portal |

Branches: backend `feature/onboarding-calendar`; frontend `feature/ui-redesign`. Both start from `feature/team-members`.
Merge to `main` only when Tushar says so.

---

## 7. Decisions taken (were open questions)

1. First 2 clients imported: **Prerna International School** and **Kohinoor** (November 2026).
2. Excel status: **DONE → PUBLISHED**, **PENDING → IN_PROGRESS**, **empty → DRAFT** (so a future month imports as a plan).
3. The admin step (`admin_approve`) is **ADMIN only**.

## 8. Known gaps (later)

- Real file upload (versions, chat attachments) needs server storage: links only for now.
- No "reopen" after a client approves; a change then needs a new item or an admin fix.
- `settings.TIME_ZONE` is still `UTC`; the dashboard uses IST on purpose. Switching the whole project to IST is a separate change.
- Notifications (email / WhatsApp) and the monthly PDF report are not built yet.
