# Connect CRM — Pure Django v2 Documentation & QA Guide

**Branch:** `pure-django-v2`  
**Date:** 01/12/2026  
**Timezone:** `Asia/Kolkata` (IST) | **Display Format:** `DD/MM/YYYY hh:mm A`

---

## 1. What Was Built & File Architecture
- **`backend/portal/`**: New Pure Django app for Admin & Team Portals:
  - `models.py`: `ClientBrandProfile` (Brand Hub), `CalendarEntry` (with `is_revision_exceeded` check), `CalendarComment` (Suggestions, Requests, Queries).
  - `forms.py`: Defensive form parsing (`(val or '').strip()`).
  - `views.py`: Role-aware views with server-side `Paginator` (10 items/page).
  - `urls.py` & `tests.py`: Portal routing and unit tests.
- **`backend/templates/`**:
  - `base.html`: Bootstrap 5 + Bootstrap Icons + HTMX + password eye-toggle.
  - `partials/pagination.html`: Reusable pagination bar.
  - `portal/`: `login.html`, `admin_dashboard.html`, `client_list.html`, `client_form.html`, `calendar_list.html`, `calendar_form.html`, `calendar_detail.html`.

---

## 2. Step-by-Step End-to-End User Flow
1. **Login (`/portal/login/`):** Sign in with username/password (with eye-icon toggle).
2. **Admin — Create Client (`/portal/clients/new/`):** Add client name, industry, logo URL, brand values, guidelines, color palette, CTA, MOTO, and max revision limit (default `3`).
3. **Admin or Manager/Team Lead — Create Calendar (`/portal/calendar/new/`):** Select client, title, type (`Post`/`Reel`/`Story`/`Carousel`), scheduled date/time (IST), caption, and Google Drive media link.
4. **Team Member — View & Suggest (`/portal/calendar/team/`):** View shared calendar entries and post a **Suggestion**, **Request**, or **Query** on any entry.

---

## 3. Unit Testing & QA Manual Test Cases
### Automated Tests
```powershell
cd backend
uv run python manage.py test portal
```

### Manual QA Cases
| Case | Input / Action | Expected Output |
| :--- | :--- | :--- |
| **Revision Limit Exceeded** | Set `revision_count = 4` on a client with `max_revision_limit = 3` | Row turns **Red** with badge **Exceeded Correction Limits**. |
| **Team Member Restriction** | Login as Team Member and visit `/portal/calendar/new/` | Redirected with error message; cannot create/edit calendar. |
| **Manager Calendar Creation** | Login as user in `Manager` group and create calendar | Entry saved and visible in both Admin & Team calendars. |
