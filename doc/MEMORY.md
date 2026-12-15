# Connect CRM — Handoff Memory (for Antigravity / next AI session)

> Read this file first before doing any work. It tells you what the project is, how Tush works,
> what is already built and what to do next. Also read `doc/WORK_DONE.md` (full log) and
> `~/.gemini/GEMINI.md` (coding rules). Local logins for testing are in `doc/LOCAL_CREDENTIALS.md` (local only).

**Last updated:** 12/12/2026 (IST) · **Current branch:** `feature/error-logging` (contains all work)

---

## 1. What this project is
Connect CRM is a social media agency CRM (ZEMS team, Zappcode). It has three portals:
- **Admin portal** (`/admin`): agency director. Onboards clients, plans calendars, tracks social growth.
- **Team portal** (`/team`): designers, editors, managers. Works on assigned posts and reels.
- **Client portal** (`/client`): the client reviews posts and reels, approves them or asks for changes.

Stack: `frontend/` React 19 + Vite + TypeScript + Tailwind · `backend/` Django 6 + DRF · SQLite locally
(PostgreSQL when `USE_POSTGRES=True` in `backend/.env`). The Vite dev server (port 5174) proxies `/api` to Django on port 8001.

## 2. How to run
```powershell
cd backend;  uv run python manage.py migrate;  uv run python manage.py runserver 8001
cd frontend; npm install; npm run dev        # http://localhost:5174
cd backend;  uv run python manage.py test    # 59 tests, all must pass
cd frontend; npm run build                   # tsc + vite build, must pass
```
Errors while developing are written to `backend/logs/errors.log` (backend tracebacks + `[FRONTEND]` browser errors).

## 3. How Tush works (MUST follow)
- Reply in Hinglish or Marathi-English (Maranglish), the same style Tush writes in. Keep code and terms in English.
- **Branch first**: check `git status` / `git branch -a`, then make `feature/<x>` or `bugfix/<x>`.
- **Investigate → explain root cause → plan → wait for OK → implement.** Keep changes small and focused.
- **Commit only when Tush says "commit"**, push only on "push". Message is one line:
  `feat(scope): what (YYYY-MM-DD)`. **No AI attribution lines** in commits.
- Python only through `uv run`. Dates `DD/MM/YYYY`, time IST (`Asia/Kolkata`), safe `.strip()`,
  new tables get a prefix (`social_...`, `log_...`), password fields need an eye toggle, table APIs need server-side pagination.
- Server DB access is READ-ONLY. Fix things locally and tell Tush what the server needs.
- After a feature: list the changed files, how to test it, and what changed in local data.

## 4. Architecture you must know

### Auth (session cookie + CSRF)
- `POST /api/auth/login/` with `{portal: admin|team|client, identifier, password}`.
  admin = username/email (role ADMIN) · team = mobile number (MANAGER/EMPLOYEE) · client = username (CLIENT linked to a client).
- `GET /api/auth/me/` restores the session on refresh. `POST /api/auth/logout/`. `GET /api/auth/csrf/` sets the cookie.
- Admin only: `POST /api/auth/client-users/` (create a client login), `POST /api/auth/users/<id>/set-password/`,
  `POST/PATCH /api/auth/team-members/` (add/edit team member, Manager rights, deactivate; no delete). Team may GET (active only).
- Frontend: always call APIs through `frontend/src/api/http.ts` (`apiJson` / `apiFetch`). It adds the cookie and CSRF and handles 401.
- `App.tsx`: `startSession(user)` maps the server role to UI roles (`admin` / `team` / `client`).
  The team list comes from `GET /api/auth/team-members/` (`frontend/src/api/teamApi.ts`); the logged-in team user is matched by DB id.

### Roles and access (enforced in backend, `backend/accounts/permissions.py`)
| Feature | Admin | Manager | Employee | Client |
| :--- | :--- | :--- | :--- | :--- |
| Clients / Brand Hub | write | read | read | read own only |
| Social accounts & numbers | write (no delete for anyone) | read | read | read own only |
| Team members list | ✅ | ✅ | ✅ | ❌ |
| Calendars | write | write | read | read own |
| Calendar items | all | all | only own assigned: `status`, `uploaded_asset_url`, `media_url`, `media_type` | own: `status` = APPROVED/CHANGES_REQ, `suggestion` |
| Comments (activities) | all | add/read | add/read | add/read own; author is always the logged-in user |

Use `ClientScopedQuerysetMixin` + `client_lookup` on every new client-related viewset.

### APIs that exist
`/api/auth/*` · `/api/crm/clients/` · `/api/social/accounts|metrics|team-members/` ·
`/api/content/calendars|items|activities/` · `/api/dev/frontend-log/` (DEBUG only) · `/django-admin/` (Django admin)

### Data that is still ONLY in browser state (lost on refresh!)
Calendars, posts/reels (calendar items), ad-hoc tasks, team chat, shoot schedules, attendance.
The backend models for calendars/items/tasks exist, but the frontend does not use them yet.

## 5. NEXT WORK (in this order) — pending list
1. **Push + merge**: `feature/error-logging` is not pushed yet. Then merge everything into `main` (ask Tush: PR or direct).
2. **Go live checklist** (Tush does it on the server):
   - Run `migrate`.
   - `.env`: `DEBUG=False`, new `SECRET_KEY`, `ALLOWED_HOSTS`, `CSRF_TRUSTED_ORIGINS=https://<domain>`, `SECURE_COOKIES=True`.
   - Set strong passwords in `/django-admin/`.
   - Serve React and `/api` on the same domain (nginx).
3. **Calendars + Posts on backend** (action plan #2/#3/#4):
   - Connect `CreateCalendarModal`, `AddPostModal`, approve/suggest to `/api/content/`. Fix the wrong `crmApi.ts` calendar URLs (`/api/calendars/` should be `/api/content/calendars/`).
   - Add the missing actions (create-for-client, approve, suggest, approve-all, export-excel).
   - Fix the stale client targets, the hardcoded `October`/`2026`/`2026-10-06`, and `ClientReelsView` using only `calendars[0]`.
   - Fix the "October 2026 Schedule" header shown for clients with no calendar.
4. **Tasks API**: the `AdHocTask` model exists and has no API. Enforce the manager `can_assign_tasks` rule in the backend.
5. **Chat, Shoot schedules, Attendance**: new models + APIs (no backend yet).
6. **IST + pagination**: set `TIME_ZONE = 'Asia/Kolkata'`, add pagination to the `clients` and `content` list APIs (the frontend expects plain arrays today, so update both sides).
7. **3-revision limit** (action plan #6): count client CHANGES_REQ per item. On the 4th one, show red "Exceeded Correction Limits".
8. **Audit log**: who changed social numbers, and when.
9. **AI phase (later)**: AI auto-fill for Brand Hub, AI next-month calendar planning, AI client review.

Small cleanups: `frontend/src/components/ClientLogin.tsx` is unused (old login). `INITIAL_EMPLOYEES` in mockData.ts is no
longer used by App (team now comes from the DB). DB user `zappadmin` is an EMPLOYEE with no name or password set (deactivate it?).

## 6. Gotchas
- The `runserver` autoreload keeps `backend/logs/*.log` open on Windows, so the files cannot be deleted while it runs (use `Clear-Content`).
- Tests use a fast MD5 hasher (only when `manage.py test` runs). Real logins use the normal slow hasher.
- PowerShell shows `git push` output as an error (exit 255) even when the push works. Check the output text.
- The `backend/portal/` folder belongs to the `pure-django-v2` branch (an old pure Django version). It is not used here.
