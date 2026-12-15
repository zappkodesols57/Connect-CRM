# Connect CRM — Project Action Plan (`main` Branch)

**Branch:** `main` (React + Django)  
**Date:** 12/12/2026  
**Timezone Standard:** `Asia/Kolkata` (IST) | **Display Standard:** `DD/MM/YYYY hh:mm A`

---

## 1. Completed Baseline Cleanup
- Cleared all demo clients, demo calendars, demo tasks, demo chat messages, demo social trackers, and demo shoot schedules from `frontend/src/data/mockData.ts`.
- **Preserved Team Data:** Kept `INITIAL_EMPLOYEES` (8 ZEMS team members) and all 9 `User` accounts in `backend/db.sqlite3`.
- Cleared 11 demo `Client`s, 11 `MonthlyCalendar`s, and 360 `CalendarItem`s from `backend/db.sqlite3`.
- Removed unused demo files (`mockData_new.ts`, `demo.html`, `gen_mockdata.py`, `excel_dump.txt`, `gen_log.txt`, `run_demo.bat`) and verified `npm run build` (`tsc && vite build`) passes cleanly.

---

## 2. The 6-Point Action Plan (What We Will Build Next)

1. **AI Client Onboarding:**  
   Add full brand details (logo, brand colors, MOTO, CTA, brand values, guidelines) when creating a client (`CreateClientModal.tsx` & `backend/clients/`), with AI auto-fill support so AI tools always follow the client's brand rules.
2. **Update Calendar Feature:**  
   Upgrade `ClientCalendarView.tsx` & `backend/content/` with AI next-month calendar planning (analyzing previous calendars + client brand rules) and `DD/MM/YYYY hh:mm A` (IST) date/time formatting.
3. **Fix Create Calendar Flow:**  
   Fix `CreateCalendarModal.tsx` where switching clients keeps stale creative/reel targets, remove hardcoded `October` / `2026` defaults, and align the payload (`client_id` vs `client`) cleanly with the Django API.
4. **Fix Posting & Reel Templates:**  
   Fix `AddPostModal.tsx` hardcoded `2026-10-06` date, timezone day-of-week shift, and default pillar; separate Post vs. Reel fields clearly; and fix `ClientReelsView.tsx` so it shows Reels from **all** monthly calendars instead of only `calendars[0]`.
5. **Connect Missing Backend APIs & IST:**  
   Set `TIME_ZONE = 'Asia/Kolkata'` in `backend/zkconnect/settings.py`, register `accounts/` and `tasks/` API routes in `backend/zkconnect/urls.py`, sync `crmApi.ts` with live Django endpoints, and add server-side pagination.
6. **3-Revision Limit Alert:**  
   Track client-side revision/change cycles per creative (limit = **3**). Once a creative exceeds 3 client changes, automatically highlight it in **Red ("Exceeded Correction Limits")**.

---

## 3. End-to-End User Flow (Target)
1. **Admin Login → Onboard Client:** Admin creates a new client with Brand Hub guidelines (assisted by AI auto-fill).
2. **Create / Generate Monthly Calendar:** Admin or Manager creates a monthly calendar (manual, Excel import, or AI next-month draft).
3. **Post / Reel Planning & Assignment:** Team members and managers add Posts/Reels, attach Google Drive media links, and collaborate via comments/suggestions.
4. **Client Review & Revision Tracking:** Client reviews items; if suggestions exceed 3 cycles, the item flags Red ("Exceeded Correction Limits").

---

## 4. Verification & QA Checklist
| Check / Test Case | Expected Result |
| :--- | :--- |
| `cd frontend && npm run build` | TypeScript compiles and Vite production bundle builds with 0 errors. |
| `cd backend && uv run python manage.py check` | Django system check passes with 0 errors. |
| Empty Clients State Login | Admin & Team logins open cleanly without crashing when 0 clients exist. |
| Create Client → Create Calendar → Add Reel | Client targets auto-sync, calendar saves to Django DB, and Reels appear in Reels Hub across all months. |
| 4th Client Revision on Creative | Creative row/card highlights **Red** with badge **Exceeded Correction Limits**. |
