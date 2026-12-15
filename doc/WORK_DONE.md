# Connect CRM — Work Done Log

**Last updated:** 12/12/2026 (IST)
**Stack:** React + Vite + TypeScript (`frontend/`) · Django 6 + DRF (`backend/`) · SQLite locally (PostgreSQL via `.env`)

---

## Summary

| # | Feature | Branch | Commit | Status |
| :--- | :--- | :--- | :--- | :--- |
| 0 | Demo data cleanup (baseline) | `feature/client-onboarding` | `1ebafbe` | ✅ Done |
| 1 | Client Onboarding + Brand Hub | `feature/client-onboarding` | `1ebafbe` | ✅ Done |
| 2 | Social Media Performance Tracking | `feature/client-onboarding` | `13bffde` | ✅ Done |
| 3 | Backend Auth, Roles & Permissions (Phase A) | `feature/backend-auth` | `04ec2aa` | ✅ Done, pushed |
| 4 | Simple Dev Error Logging | `feature/error-logging` | `d1d266c` | ✅ Done, **not pushed yet** |

**Branch chain:** `main` → `feature/client-onboarding` → `feature/backend-auth` → `feature/error-logging` → `feature/team-members`.
Each branch contains the previous one. **`feature/team-members` has everything.** Nothing is merged into `main` yet.

**Tests:** `cd backend && uv run python manage.py test` → 59 tests, all pass. `cd frontend && npm run build` → passes.

---

## 0. Baseline cleanup
- Removed demo clients, calendars, tasks, chat, social trackers and shoot schedules from `frontend/src/data/mockData.ts`.
- Kept the 8 ZEMS team members (`INITIAL_EMPLOYEES`) and the DB user accounts.
- Deleted unused demo files (`mockData_new.ts`, `demo.html`, `gen_mockdata.py`, `run_demo.bat`, ...).

## 1. Client Onboarding + Brand Hub (`1ebafbe`)
**Problem found:** a new client was only kept in React state (lost on refresh), the API path was wrong (`/api/clients/` instead of `/api/crm/clients/`), and every new client got a fake "October 2026" calendar.

**Built:**
- `backend/clients/models.py`: new fields `website_url`, `secondary_color`, `color_palette`, `moto`, `cta`, `brand_values`, `guidelines` (migration `0002_client_brand_fields`).
- `backend/clients/serializers.py`: safe `.strip()` on text, hex color validation (stored uppercase).
- `frontend/src/components/CreateClientModal.tsx`: 3 sections, Client Details / Brand Hub (logo preview, color pickers, palette, MOTO, CTA, values, guidelines) / Monthly Quota. Errors are shown inline.
- `frontend/src/components/ClientBrandHubCard.tsx`: read-only Brand Hub card on the admin client page.
- `App.tsx`: creating a client calls the real API. Clients load from the DB. The fake calendar is gone.
- Tests: `backend/clients/tests.py`.

## 2. Social Media Performance Tracking (`13bffde`)
**Built:** new app `backend/social/`
- `SocialAccount` (table `social_account`): client, platform (FACEBOOK / INSTAGRAM / LINKEDIN / PINTEREST / YOUTUBE), handle, profile URL, **assigned team member**.
- `SocialMonthlyMetric` (table `social_monthly_metric`), one row per account per month:
  - Client targets: target followers, target reach.
  - Actuals: starting followers, followers, following, actual reach, views.
- Calculated fields: net gain, follower target %, reach target %, `updated_at_display` (DD/MM/YYYY hh:mm AM/PM IST).
- `starting_followers` left blank → copied from last month's followers (works across the year change).
- YouTube: "Subscribers", following forced to null (N/A). Pinterest: "Monthly Views".
- APIs (server-side paginated): `/api/social/accounts/`, `/api/social/metrics/`, `/api/social/team-members/`.
- Frontend: `frontend/src/components/SocialGrowthModal.tsx` rewritten. Client + month selector (default = current IST month), totals, Target vs Actual progress bars, inline number editing, team member dropdown. `frontend/src/api/socialApi.ts`.
- Only Admin edits (UI and backend). Team and client are read-only.
- Demo data (local DB): "Demo Wellness Clinic", 5 accounts with Nov + Dec 2026 numbers.
- Tests: `backend/social/tests.py`.

## 3. Backend Auth, Roles & Permissions — Phase A (`04ec2aa`)
**Problem found:** there was no backend login at all. All logins were checked only in the browser (hardcoded `admin123`, team passwords shown on screen, client login with no password). All APIs were `AllowAny`, and CORS was open to every origin with credentials.

**Built:**
- Roles in `CustomUser`: `ADMIN`, `MANAGER`, `EMPLOYEE`, `CLIENT` + `can_assign_tasks` (migration `accounts/0002`, which also turns existing superusers into `ADMIN`).
- `backend/accounts/views.py` + `urls.py` → `/api/auth/`:
  - `csrf/`, `login/`, `logout/`, `me/`.
  - `client-users/` (admin creates a client portal login).
  - `users/<id>/set-password/` (admin resets a password).
- Login by portal:
  - admin = username or email
  - team = mobile number
  - client = username
- The role must match the portal. Wrong password and unknown user give the same error. Login is limited to 10 tries a minute. Timing-safe.
- Session cookie (httpOnly) + CSRF. `REST_FRAMEWORK` default = `IsAuthenticated`.
- `backend/accounts/permissions.py`: `IsAdminOrReadOnly`, `IsManagerOrReadOnly`, `IsTeamMember`, `IsAdminRole`, `ClientScopedQuerysetMixin` (a client user sees only its own client).
- Access rules applied to `clients`, `social` and `content` (calendars / items / activities). See the matrix in `doc/MEMORY.md`.
- CORS closed by default (`CORS_ALLOWED_ORIGINS` env). New env keys are in `backend/.env.example`.
- Django admin: `CustomUser` registered (manage roles and passwords at `/django-admin/`).
- Frontend:
  - `api/http.ts` (cookie + CSRF + 401 handling) and `api/authApi.ts`.
  - The 3 login pages call the API. Fast Pass and hardcoded passwords are removed.
  - `components/PasswordInput.tsx` has the eye toggle.
  - Session is restored on refresh.
  - The onboarding form can also create the client portal login.
- Tests: `backend/accounts/tests.py` (24 tests: login, CSRF, rate limit, every role allowed/blocked).

## 4. Simple Dev Error Logging (`d1d266c`)
- `backend/logs/errors.log` holds errors only, with the full traceback, plus browser errors tagged `[FRONTEND]`. `backend/logs/app.log` holds one line per API request (method, path, status, ms, user). Both also print to the terminal.
- IST timestamps. Files rotate at 5 MB (3 backups). Request bodies are never logged. `backend/logs/` is git-ignored.
- `backend/zkconnect/logging_utils.py`: formatter, `RequestLogMiddleware`, `FrontendErrorLogView` (`/api/dev/frontend-log/`).
- Security (after review): the URL is routed only when `DEBUG=True`, accepts only localhost requests, and strips newlines and control characters (no fake log lines). Stack lines are indented with `|`.
- `frontend/src/api/devLogger.ts`: catches JS errors, unhandled promises, API 5xx and network failures. Runs only in `npm run dev`.
- Live view: `Get-Content backend/logs/errors.log -Wait -Tail 20`
- Tests: `backend/zkconnect/tests.py`.

## 5. Team Members: admin adds employees (branch `feature/team-members`, not committed yet)
- Replaces the fake "ZEMS Live Sync" (there was no real ZEMS API). Admin manages the team in the CRM itself.
- Backend: `TeamMemberViewSet` at `/api/auth/team-members/` (`backend/accounts/views.py`, `TeamMemberAdminSerializer` in `serializers.py`).
  - ADMIN can list, add and PATCH.
  - Team members can only read the active list. Clients get 403.
  - No delete: `is_active=false` blocks login and keeps past work.
  - Mobile must be 10 digits and unique; it is the Team portal login ID.
  - Username = email, or `team<mobile>` when there is no email.
  - Password is set only when creating; later use set-password.
- Frontend:
  - `api/teamApi.ts`, `components/AddTeamMemberModal.tsx` (password field with eye toggle).
  - `AdminTeamView.tsx`: Add button, Active/Inactive badge, Deactivate/Activate. The Manager toggle now saves `can_assign_tasks` to the DB.
  - `App.tsx` loads the team from the DB after login (no more `INITIAL_EMPLOYEES`). Inactive members are hidden from assign lists.
- Tests: 7 new tests in `backend/accounts/tests.py` (`TeamMemberApiTests`). Browser E2E checked:
  - add member; duplicate mobile shows an error;
  - Manager toggle survives a refresh;
  - the new member can log in;
  - after Deactivate, login is blocked.
