# connectCRM — Database structure

- **Engine:** PostgreSQL 15+ in production, SQLite for local dev (same Django models).
- **Source of truth:** the Django models in `backend/*/models.py`. Change the schema only through migrations (`python manage.py makemigrations && migrate`).
- **Full DDL:** `docs/schema_postgres.sql` (generated from the migrations).
- **Tables:** 16 tables of our own plus Django’s built-in `auth_user`, `django_session` and the others.

## 1. Diagram

```mermaid
erDiagram
    auth_user ||--|| accounts_profile : "has"
    accounts_designation ||--o{ accounts_profile : "designation (employees)"
    clients_client ||--o{ accounts_profile : "client users"
    auth_user ||--o{ clients_client : "team_lead"
    clients_client }o--o{ auth_user : "members (employees)"
    clients_client ||--o{ clients_calendarimport : "monthly Excel calendars"
    clients_client ||--o{ tasks_task : "tasks / posts"
    clients_calendarimport ||--o{ tasks_task : "imported rows"
    tasks_task }o--o{ auth_user : "assignees"
    tasks_task ||--o{ tasks_taskevent : "timeline"
    tasks_task ||--o{ tasks_tasklink : "reference links"
    tasks_task ||--o{ tasks_taskmedia : "files"
    tasks_task ||--o{ tasks_deliverable : "submitted work v1, v2…"
    tasks_deliverable }o--o{ tasks_taskmedia : "files"
    tasks_task ||--o{ tasks_timeentry : "time logs"
    tasks_task ||--o{ tasks_taskcomment : "internal comments"
    tasks_taskcomment }o--o{ tasks_taskmedia : "attachments"
    tasks_task ||--o{ tasks_clientfeedback : "client approve / changes"
    auth_user ||--o{ tasks_notification : "in-app notifications"
    clients_client ||--o| chat_chatchannel : "client channel"
    chat_chatchannel ||--o{ chat_chatmessage : "messages"
    chat_chatchannel ||--o{ chat_chatread : "read markers"
```

## 2. Roles and who sees what

| Role | Stored as | Sees |
|---|---|---|
| Admin | `profile.role = 'admin'` | Everything. Gives the Third approval and sends work to the client. Manages users. |
| Manager | `profile.role = 'manager'` | All clients and tasks. Gives the Second approval and can also give the First. |
| Employee | `profile.role = 'employee'` (+ optional `designation_id`, a job title only) | Clients where they are a member or team lead, and any task assigned to them. |
| First approver | An employee with **`profile.is_first_approver = true`** (the “Add as a first approver” checkbox) | Same as an employee, plus: can create and assign tasks, approve or reject (with a reason / suggested changes) submitted work on their clients, and send approved work to the Manager. Cannot approve their own submission. |

Every user gets the **same interface and the same task view**. Only the actions differ: the task’s stage stepper enables just the stages this user may move the task to (`allowedActions` from the API).
| Client | `profile.role = 'client'` plus `profile.client_id` | Only their own client’s tasks in `client_approval` or `posted`. Gets a 404 for comments, chat, time logs, events and users. |

All of these rules live in `backend/accounts/access.py` (`visible_clients`, `visible_tasks`) and `backend/tasks/workflow.py` (`allowed_actions`).

## 3. Tables

### accounts_designation
| Column | Type | Notes |
|---|---|---|
| id | bigint PK | |
| name | varchar(60) UNIQUE | job titles only: Creative Head, Graphic Designer, Video Editor, Content Writer, Social Media Executive (seeded) — no permissions |
| created_at | timestamptz | |

### accounts_profile (one per `auth_user`)
| Column | Type | Notes |
|---|---|---|
| id | bigint PK | |
| user_id | int FK → auth_user UNIQUE | created automatically when a user is created |
| role | varchar(10), indexed | `admin` / `manager` / `employee` / `client` |
| designation_id | FK → accounts_designation, NULL | employees only (job title) |
| **is_first_approver** | boolean | employees only — the “Add as a first approver” checkbox (assign + First approval) |
| client_id | FK → clients_client, NULL | client users only |
| color | varchar(9) | avatar colour |
| phone | varchar(20) | |

### clients_client
| Column | Type | Notes |
|---|---|---|
| id | bigint PK | |
| name | varchar(160) UNIQUE | |
| color | varchar(9) | used in the sidebar, chips and avatars |
| industry, website, contact_name, contact_email, contact_phone, about | text fields | |
| platforms | jsonb | e.g. `["ig","fb","gb"]` |
| approval_rule | varchar(6) | `all` (every creative needs client approval) / `video` (reels and videos only) / `none` |
| team_lead_id | FK → auth_user, NULL | usually a Creative Head |
| is_active | boolean | |
| created_at | timestamptz | |
| **clients_client_members** | M2M (client_id, user_id) UNIQUE | employees who work on this client |

### clients_calendarimport — one Excel calendar per client per month
| Column | Type | Notes |
|---|---|---|
| id | bigint PK | |
| client_id | FK → clients_client | |
| year, month | smallint | **UNIQUE (client_id, year, month)**. Re-importing a month replaces it. |
| file | varchar (path) | stored under `media/imports/<client>/<YYYY-MM>/`; downloaded only through the API |
| file_name, title | varchar | |
| default_platform | varchar(2) | used when the sheet has no platform column |
| item_count | int | |
| events | jsonb | occasions by date, e.g. `{"2026-12-25": "X-mass"}` |
| columns | jsonb | which sheet header was used for each field |
| warnings | jsonb | parser notes and skipped rows |
| imported_by_id | FK → auth_user | |
| imported_at | timestamptz | |

### tasks_task — every post, creative or video on a calendar
| Column | Type | Notes |
|---|---|---|
| id | bigint PK | shown as `CRM-<1000+id>` |
| client_id | FK → clients_client | indexed together with `post_at` |
| calendar_import_id | FK → clients_calendarimport, NULL, CASCADE | set when the task came from Excel. Removing the import removes its tasks. |
| title | varchar(200) | |
| description | text | plain text, shown with line breaks (no HTML, so no XSS) |
| platform | varchar(2) | `ig` `fb` `yt` `gb` `wb` |
| content_type | varchar(10) | post, reel, story, carousel, video, short, blog, banner, offer |
| **stage** | varchar(20), indexed | `created` → `assigned` → `working` → `done` → `approval_1` → `approval_2` → `approval_3` → `client_approval` → `posted`, plus `changes_requested` |
| client_approved | boolean | `true` means the client approved and the task is ready to post |
| round | smallint | starts at 1; goes up by 1 on every rejection |
| priority | varchar(6) | low / normal / high / urgent |
| tags | jsonb | |
| **post_at** | timestamptz, indexed | the go-live date, which is the calendar date |
| **due_at** | timestamptz NULL, indexed | **CHECK `due_at IS NULL OR due_at < post_at`** (constraint `task_due_before_post`) |
| estimate_minutes | int NULL | |
| caption | text | |
| posted_url | varchar(200) | live post link (http/https only) |
| sr, occasion, purpose, visuals, sheet_status, source_row | | extra columns kept from the Excel sheet |
| assigned_by_id, created_by_id | FK → auth_user | |
| created_at, updated_at, stage_changed_at | timestamptz | `stage_changed_at` drives the "waiting 2d 4h" text |
| **tasks_task_assignees** | M2M (task_id, user_id) | |

### tasks_taskevent — timeline (one row per stage change)
`id, task_id, actor_id NULL, action, from_stage, to_stage, note, round, assignees_snapshot jsonb, created_at (indexed)`

`action` is one of: create, import, assign, reassign, start, submit, auto, approve, reject, send_to_client, client_approve, client_changes, posted, edit, upload.

The time spent in each stage is the gap between consecutive events.

### tasks_tasklink
`id, task_id, title, url (http/https), added_by_id, created_at`

### tasks_taskmedia — every uploaded file
`id, task_id, purpose (reference | deliverable | comment | feedback), file, name, size, kind (image | video | file), added_by_id, created_at`

- **Allowed types:** images (jpg, png, gif, webp), videos (mp4, mov, webm, m4v), and pdf, xlsx, docx, pptx, txt, zip. SVG and HTML are never accepted.
- **Size limits:** images 20 MB, videos 500 MB, other files 20 MB.

### tasks_deliverable — submitted work
`id, task_id, version (UNIQUE per task), round, note, links jsonb, submitted_by_id, submitted_at, result (pending | approved | rejected), result_note`

Files are linked through the M2M table `tasks_deliverable_files`.

### tasks_timeentry
`id, task_id, user_id, started_at, ended_at NULL (running), minutes, note, manual`

Partial unique index **`one_running_timer_per_user`**: a user can have only one row with `ended_at IS NULL`, so only one timer runs at a time.

### tasks_taskcomment — internal comments, never shown to clients
`id, task_id, author_id, body, parent_id NULL (replies), created_at, edited_at, deleted_at (soft delete)`

M2M tables: `attachments` → taskmedia, `mentions` → auth_user.

### tasks_clientfeedback
`id, task_id, author_id, approved boolean, body, attachment_id NULL → taskmedia, created_at`

### tasks_notification
`id, user_id, task_id NULL, kind, text, read_at NULL, created_at`

Index on (user_id, read_at).

### chat_chatchannel / chat_chatmessage / chat_chatread — team chat (internal only)
- **chatchannel:** `id, name, kind (general | client | dm), client_id UNIQUE NULL, members M2M (DMs), created_at`
- **chatmessage:** `id, channel_id, author_id, body, attachment, attachment_name, parent_id NULL, mentions M2M, created_at (indexed), edited_at`
- **chatread:** `id, channel_id, user_id, last_read_at`, with UNIQUE (channel_id, user_id) used for unread counts

## 4. Pipeline rules (enforced in `tasks/workflow.py`, inside `SELECT … FOR UPDATE`)

| Action | From → To | Who |
|---|---|---|
| assign | created → assigned | Admin, Manager, First approver of that client (needs assignees and `due_at < post_at`) |
| start | assigned → working | an assignee |
| submit | working → done → approval_1 | an assignee (needs at least one file or link; creates Deliverable vN) |
| approve | approval_1 → approval_2 (“Approve & send to Manager”) | First approver (not their own submission), Manager, Admin |
| approve | approval_2 → approval_3 | Manager, Admin |
| send_to_client | approval_3 → client_approval | Admin. If `approval_rule` = none, the task is marked approved straight away. |
| reject | approval_1/2/3 → changes_requested | whoever may approve that stage; reason / suggested changes required; `round + 1`; the pending deliverable is marked rejected |
| client_approve | client_approval (`client_approved = true`) | the client user of that client |
| client_changes | client_approval → changes_requested | the client; feedback required; `round + 1` |
| reassign | changes_requested → assigned | Admin, Manager, First approver (keep, change or add people) |
| mark_posted | client_approval (approved) → posted | Admin, Manager; needs the live URL |

If another user has already moved the task, the API answers **409 "Already moved"** (the `expectedStage` check).

## 5. Excel import mapping (`clients/excel_import.py`)

| Sheet column (any of these names) | Saved to |
|---|---|
| date (dd-mm-yyyy text, or an Excel date with day and month swapped) | `post_at` (10:00 AM). Swapped dates are fixed using the selected month and the *day* column. |
| day | used only to check the date |
| occasion / festival / event | `occasion`, and `calendarimport.events` |
| account / platform / channel | `platform` (default platform when the sheet has none) |
| content type / type / format | `content_type` |
| content / script, content /script, copy | `description`; the chip title is taken from it |
| caption | `caption` |
| visuals / design notes | `visuals` |
| reference / refrence / link | a TaskLink when it is a URL, otherwise added to `visuals` |
| status | **Done** → client approved, ready to post · **Posted** → posted · empty or **Pending** → created (needs assignment) |
| purpose / pillar / theme, sr | `purpose`, `sr` |
