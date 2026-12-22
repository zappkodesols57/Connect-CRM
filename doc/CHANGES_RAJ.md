# Connect CRM — Changes Log (`connectcrm-raj`)

**Branch:** `connectcrm-raj`  
**Date:** 14/12/2026 (IST)  
**Reference:** `connectcrm-stack/frontend/`

---

## 1. New Reference-Aligned React Screens (`frontend/src/pages/`)

1. **`AdminOverviewScreen.tsx`** (ref: `admin.html`)
   - KPI grid (Active clients, Total creatives, Awaiting approval, Approved & posted)
   - Pipeline this month stacked progress bar + 8-stage status legend
   - Approval queue with multi-select checkboxes and bulk approve
   - Client progress bars and Team workload cards

2. **`ClientOnboardingScreen.tsx`** (ref: `onboarding.html`)
   - 5-step sticky wizard sidebar (Business details, Audience & goals, Monthly deliverables, Brand guidelines, Team & client access)
   - Interactive tone-of-voice chips, brand color swatches + color picker, file upload dropzone
   - Platform deliverable counters (IG, FB, YT, GB, WB) with live monthly total calculation

3. **`ContentCalendarScreen.tsx`** (ref: `calendar.html`)
   - Client header, month navigation, Month / Week / List view toggle
   - Platform filter chips (IG, FB, YT, GB, WB) and status filter dropdown
   - Monthly calendar grid + right-hand Selected creative preview panel

4. **`CreativeDetailScreen.tsx`** (ref: `creative.html`)
   - Breadcrumb, platform/status/version badges, Approve & Request changes action bar
   - 7-stage approval progress stepper + inline change-request box
   - Media preview player, version switcher (`v1`, `v2`), upload new version, and 4 detail tabs (`Brief & caption`, `Specs`, `Pinned comments`, `Activity`)

5. **`ClientReviewPortalScreen.tsx`** (ref: `client.html`)
   - Warm client portal header with pending review badge
   - Left review queue + right split detail view (media preview, caption, Approve creative / Suggest changes, attachment-enabled suggestion form, and suggestions thread)

---

## 2. Routing (`frontend/src/App.tsx`)
- Root `/` redirects directly to `/v2/login` (new React 19 UI).
- `/v2/*` mounts `v2/App.tsx` wrapped with `V2AuthProvider` and `V2ToastProvider`.

## 3. Verification
- `frontend`: `npm run build` (`tsc && vite build`)

---

## 22 Dec 2026 — MOM Phase 1 & Phase 2 + UI Redesign Updates
- **Platforms (LinkedIn & Pinterest)**: Added `LinkedIn` (`li`) and `Pinterest` (`pi`) to `backend/clients/models.py`, `frontend/src/lib/types.ts`, and `frontend/src/lib/constants.ts`.
- **Maharashtra Calendar Events**: Added `Client.state` (`0006_client_state.py`), State dropdown in `OnboardingPage.tsx`, and filtered `industry_events` so Indian/Maharashtra calendar events only pre-populate for Maharashtra clients.
- **Create Task Defaults & Validation**: Pre-selected Facebook + Instagram (`["fb", "ig"]`), defaulted Due date to today (`18:00`) while keeping it optional, and marked required fields with `*`.
- **Username Validation**: Required new usernames to include both letters and numbers (`backend/accounts/views.py`).
- **Z-Connect Brand Palette & Dashboard**: Updated `:root` tokens in `app.css` (`#11103A`, `#F2553F`, `#5B47D6`, `#0A94E0`, `#12A38A`, `#F5A300`), added 4×2 KPIs + date filters (`Today`, `Yesterday`, `Weekly`, `Monthly`, `Yearly`) + time/festival greeting in `OverviewPage.tsx`, and moved page title back to `AppShell.tsx` header.
- **Task Modal & Comments**: Unified Description & Caption into a single sticky **Save** button (`TaskModal.tsx`), styled comment composer in Coral (`#F2553F`), added emoji picker (`CommentsPanel.tsx` & `ChatPage.tsx`), and added **Reply**, **Edit** (15-min window), and **Delete** on comments.
- **Team-Grouped Assignment**: Added `Team` model + `Profile.team` (`0005_team_and_seed.py` seeding `Social Media`, `Graphic Designer`, `Video Editor`, `SEO`), `/api/teams/` endpoint, and team-grouped assignee picker in `CreateTaskModal.tsx`.
