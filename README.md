# connectCRM — Digital marketing CRM

Client calendars, posts, creatives and videos for a digital marketing agency, organised in one place:
**import the client’s monthly Excel calendar → assign → work → 3 internal approvals → client approval → posted**.

| Layer | Stack |
|---|---|
| Backend | Django 5.2, Django REST Framework, session auth + CSRF, openpyxl (Excel) |
| Database | PostgreSQL (production) / SQLite (local) — see `docs/DATABASE.md` |
| Frontend | React 19, TypeScript, Vite 6, React Router 7, plain CSS (no UI kit) |

## Run it locally (about 5 minutes)

```bash
# 1. Backend
cd backend
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python manage.py migrate
python manage.py seed_demo          # demo users, 5 clients, 4 months of calendars and tasks at every stage
python manage.py runserver          # http://127.0.0.1:8000

# 2. Frontend (new terminal)
cd frontend
npm install
npm run dev                         # http://localhost:5173  (/api is proxied to Django)
```

**Demo logins** (password for all: `Connect@2026`):

| Username | Role |
|---|---|
| manish | Admin |
| priya | Manager |
| riya, dev | Employee · **First approver** |
| neha | Employee · Video Editor |
| aman | Employee · Graphic Designer |
| kabir | Employee · Content Writer |
| ananya, kavita, rohit, sneha, meera | Client users (Brew Haven Café, Pulse Dental, UrbanNest, FitFuel, Kala Boutique) |

The sample Excel calendars (Nelson, Fanchat — Dec 2026) are in `samples/`. Import them from **+ New → New client from Excel**.

## What’s inside

- **4 roles: Admin, Manager, Employee, Client — one login and the same interface for everyone.** Internal users all get the same sidebar, pages and task view; clients get the same shell with only their pages (To review, Calendar).
- **First approver checkbox:** when adding (or editing) an employee, tick “Add as a first approver”. That employee can assign tasks, approve or reject submitted work with a reason / suggested changes, and send approved work to the Manager → Admin → Client.
- **Permission-based stages:** every task shows the same stage stepper (Created → … → Posted). Only the stages this user may move the task to are clickable; the rest show who can do them.
- **ClickUp-style shell.**
  - The sidebar has a few main links plus a **Clients** tree (client → its monthly calendars, with item counts). Hovering a client shows ⋯ (Overview, Calendar history, Open this month, Import, New task) and +.
  - Header quick actions: search (Ctrl K), Today, notifications, **+ New** (task / import / new client).
  - The footer has quick chips: Due today, Overdue, Awaiting approval, Needs assignment.
  - On mobile, a bottom tab bar replaces the footer chips.
- **Calendar:** month grid, then the day view with a week strip, then the task modal. Filters for client, platform and "only my tasks". The state is kept in the URL, so Back/Forward and refresh work. On phones the month shows as an agenda.
- **Client pages:** a list of all clients, and for each client:
  - **Overview:** progress by stage and by content type, client details, latest calendar.
  - **Calendars** (history): Open, Re-import, Remove (with confirmation), and an Open-month picker.
  - The client’s month calendar.
- **Excel import:** the server parses the file, shows a preview (items, dates, fixed dd/mm dates, notes) and then imports it. Re-importing a month replaces it.
- **Task modal** (ClickUp style):
  - stage pill with "waiting on …"
  - action buttons that change by role (assign, start, submit with files or links, approve, reject with a reason, re-assign, send to client, mark as posted)
  - inline editing; due date must be earlier than the post date (checked in the UI, the API and the database)
  - reference links and media, submitted versions v1, v2…
  - pipeline timeline with the time spent in each stage, time logs and a start/stop timer
  - an **internal comments panel** with @mentions and attachments, plus an activity tab
- **Approvals:** queues for First, Second and Third approval, Needs assignment, With client and Ready to post, with inline Approve / Reject.
- **Client portal:** cards with the creative, caption and post date, plus Approve / Request changes. No internal data is shown.
- **Team chat** (internal only): #general, one channel per client and DMs, with unread counts. Clients get 404.
- **Team page** (everyone sees it, Admin edits): roles, designation (job title), the **First approver** checkbox, which clients each employee works on, and adding users.
- **Overview** (Admin and Manager): KPIs, pipeline by stage, daily planned vs posted, client progress, items waiting for approval, team workload.

## Project layout

```
backend/
  config/            settings (env-driven), urls (all API routes)
  accounts/          Profile (role, is_first_approver, designation, client), Designation, access rules, auth/users API
  clients/           Client, CalendarImport, excel_import.py (parser), services.py, API
  tasks/             Task + timeline/links/media/deliverables/time/comments/feedback/notifications,
                     workflow.py (the only place a stage changes), API, seed_demo, tests
  chat/              ChatChannel, ChatMessage, ChatRead, API
frontend/src/
  lib/               http (CSRF), api (every endpoint), types, constants (stages, colours, nav), format
  auth/              AuthContext (React 19 `use`), Guard
  layout/AppShell    sidebar tree, header quick actions, footer chips, mobile tab bar, modal hosts
  pages/             Login, Overview, Calendar, ClientPages, ImportCalendarModal, Work (my tasks, approvals,
                     search), Portal, Chat, Team
  tasks/             TaskModal, CommentsPanel, CreateTaskModal
  styles/            app.css (tokens + all pages), task.css, login.css
docs/                DATABASE.md, schema_postgres.sql, API.md
deploy/nginx.conf    production example
samples/             the two real Excel calendars
```

## Tests

```bash
cd backend && python manage.py test
```

There are 8 tests:
- the full pipeline with two rejection loops
- client isolation (404s and no internal data in the portal)
- the permission table (employees, First approver’s own work, ticking the First approver checkbox)
- concurrent approvals (409)
- due date must be before the post date
- Excel parsing of both real sample files
- import, preview and re-import

## Production

1. `DJANGO_DEBUG=false`, a long `DJANGO_SECRET_KEY`, `DJANGO_ALLOWED_HOSTS`, `CSRF_TRUSTED_ORIGINS`, and the `POSTGRES_*` variables (see `backend/.env.example`).
2. `python manage.py migrate && python manage.py collectstatic`, then `gunicorn config.wsgi -w 3 -b 127.0.0.1:8000`.
3. `cd frontend && npm ci && npm run build`. nginx serves `frontend/dist` and proxies `/api` (see `deploy/nginx.conf`).
4. Uploaded files are **not** public. They are downloaded through `/api/media/:id/` after an access check. For large videos, move `MEDIA_ROOT` to S3-compatible storage (django-storages) later.

## Security built in

- Session cookies are HttpOnly, CSRF is checked on every write (login included), and login is limited to 10 tries per minute.
- Role checks are done on the server for every endpoint. Client users get 404 rather than 403, so internal endpoints aren’t revealed.
- Workflow changes run in one database transaction with `SELECT … FOR UPDATE`.
- File uploads are restricted by type and size (no SVG or HTML). They are served with `nosniff` and a strict CSP.
- Links must be http(s) and open with `rel="noopener noreferrer"`. User text is rendered as text, never as HTML.

## Open questions for the agency

1. In the Excel sheets, should **"Done"** mean *approved and ready to post* (current) or *already posted*?
2. Can the sheets get **platform, time and assignee** columns? Right now every row gets the default platform and 10:00 AM.
3. Should a **First approver** also be allowed to import calendars? Right now only Admin and Manager can.

## Next steps (not built yet)

- WebSockets for live chat and comments (right now: polling every 5 s / 15 s)
- Email and WhatsApp notifications
- Auto-posting to Meta and YouTube
- Monthly PDF reports for clients
