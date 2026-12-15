# connectCRM — Session Updates Log

**Branch:** `zconnectraj` (`https://github.com/zappkodesols57/Connect-CRM`)  
**Date:** 2026-12-15

---

## 1. Database & Migrations
- Generated and applied `clients/migrations/0002_alter_client_team_lead.py`.
- Generated and applied `clients/migrations/0003_calendarimport_source_client_approving_manager_and_more.py` (Part B client onboarding models).
- Generated and applied `clients/migrations/0004_client_brand_values_client_cta_client_guidelines_and_more.py` (Brand Hub fields).
- Cleaned up incompatible migration files pulled from `origin/main` (`accounts/0002_roles_manager_can_assign.py`, `clients/0002_client_brand_fields.py`, `clients/0003_client_onboarding.py`) so `python manage.py migrate` runs cleanly.

---

## 2. Login Page & Task Comments Cleanup
- **`frontend/src/pages/LoginPage.tsx`:**
  - Removed the `Sample client` progress card (`lg-card`).
  - Replaced sample username placeholder with `"Enter your username or email"` and added `"Enter your password"` placeholder.
- **`frontend/src/tasks/CommentsPanel.tsx`:**
  - Removed the `"Internal — clients never see task comments"` notice.

---

## 3. Client Onboarding (Backend + Frontend)
- **`backend/clients/models.py`:**
  - Added `Client` fields: `logo`, `locations`, `contract_start`, `contract_end`, `handles`, `audience`, `goals`, `tone`, `posting_days`, `posting_time`, `brand_colors`, `secondary_color`, `moto`, `cta`, `brand_values`, `guidelines`, `special_notes`, `fonts`, `dos`, `donts`, `approving_manager`.
  - Added `ClientDeliverable` and `ClientFile` models.
  - Updated `CalendarImport` with `source` (`excel` / `generated`) and optional `file` / `file_name`.
- **`backend/clients/views.py`, `services.py`, `config/urls.py`:**
  - Added full client CRUD, `/api/clients/<id>/logo/`, `/api/clients/<id>/files/`, `/api/client-files/<id>/`, `/api/clients/<id>/generate-calendar/`, and `quotas` in client overview.
- **`backend/tasks/management/commands/seed_demo.py`:**
  - Seeded onboarding fields and default `ClientDeliverable` quotas for demo clients.
- **`backend/clients/tests/test_onboarding.py`:**
  - Added tests for full client creation, logo/file upload, portal login, calendar generation, overview quotas, and validation/permissions.
- **`frontend/src/pages/OnboardingPage.tsx` & `frontend/src/styles/app.css`:**
  - Built the single-page client onboarding form (`#s-business`, `#s-brand`, `#s-deliverables`, `#s-team`, `.form-actions`) at `/clients/new`, `/clients/:id/edit`, and `/v2/onboarding`.
  - Added `.logo-drop` preview with file name/size/remove, brand color swatches with `×` remove, unified `guidelines` textarea with `+` attach button (images & documents) + file list, platform toggles, `Enter`-key submit guard, `refreshAll()` sidebar sync, and success/error banners.
  - Scoped `.cc-ob-page .cc-chip` to inline pills with `#4F46E5` / `#EEF2FF` active styling.

---

## 4. Verification
- `python manage.py test` → **10 tests passed** (`OK`).
- `npm run build` (`tsc --noEmit && vite build`) → **succeeded** with 0 TypeScript errors.
