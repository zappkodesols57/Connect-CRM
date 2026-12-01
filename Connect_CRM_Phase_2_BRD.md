# Connect CRM — Phase 2 Business Requirements Document (BRD)

**Document Version:** 1.0  
**Date:** 30/11/2026  
**Timezone Standard:** Indian Standard Time (IST / Asia/Kolkata)  
**Date & Time Display Standard:** `DD/MM/YYYY` and `hh:mm A` (12-hour IST)

---

## 1. Executive Summary & Objective
Phase 2 expands **Connect CRM** from a core CRM/operations platform into an **AI-powered Creative, Social Media, SEO, and Team Performance Management System**. It standardizes client brand compliance, automates next-month content calendar planning, enforces client revision limits, tracks team hours & milestone incentives, and centralizes analytics, SEO rankings, competitor tracking, and monthly reporting.

---

## 2. Scope Definition

### 2.1 In-Scope (Phase 2)
1. **Client Brand Hub & Guidelines**
   - Detailed client profiles storing: Brand Guidelines, Brand Values, Logo(s), Color Palette (Hex/RGB), Call-to-Action (CTA) templates, and Brand MOTO.
   - Mandatory enforcement: All AI tools (calendar generator, content checker) must inject and follow the selected client's brand profile.
2. **AI Next-Month Calendar Generator**
   - Analyzes client-wise previous calendars (posting frequency, themes, engagement patterns).
   - Generates a structured next-month content calendar draft per client.
3. **AI Content Correction & Compliance Tool**
   - Checks copy/captions for grammar, spelling, Brand MOTO alignment, CTA presence, and Brand Guidelines compliance.
4. **Posting Scheduling & Reminders**
   - Schedule posts with target date/time (`DD/MM/YYYY hh:mm A` IST).
   - Automated reminders for upcoming scheduled posts and pending approvals.
5. **Out-of-Calendar Tasks**
   - Dedicated workflow to log, assign, and track ad-hoc/urgent tasks outside the planned monthly calendar.
6. **Creative Revision Cycle & Limit Enforcement**
   - Track client-side change/suggestion cycles per creative.
   - **Default Limit:** **3** client-side rework/change cycles per creative (configurable per client).
   - **Red Alert Rule:** Once a creative exceeds 3 client-side changes, its status automatically turns **Red** and flags **"Exceeded Correction Limits"**.
7. **Media Storage & Google Workspace Integration**
   - All creative media assets are uploaded to **Google Workspace / Google Drive**, and Connect CRM fetches/caches media links and previews directly from there.
7. **User Time Tracking on Creatives**
   - Log and aggregate hours spent by each user on individual creatives and out-of-calendar tasks.
8. **Post Engagement & Analytics**
   - Track post-level performance: Views, Likes, Comments, and Shares.
   - Support manual/CSV entry in Phase 2 (with architecture ready for future social APIs).
9. **SEO Tool — Keyword Rankings**
   - Track client-wise target keywords and their ranking positions over time.
10. **Competitor Analysis, Events & Special Programs**
    - Client-wise competitor tracking (handles, campaigns, notes).
    - Client-wise Events, Special Posting, and Special Programs calendar/log.
11. **Monthly Performance Report**
    - Consolidated client-wise monthly report covering: planned vs. executed posts, out-of-calendar tasks, revision counts, hours spent, engagement metrics, SEO keyword movements, and competitor/event highlights.
    - Exportable (PDF/Excel) with `DD/MM/YYYY` and IST timestamps.
12. **Milestone-Based Team Incentives**
    - On every milestone achievement, the team members who worked on the creative(s) earn configurable incentives (points or monetary amount).

### 2.2 Out-of-Scope (Future Phases)
- Direct automated publishing via live third-party social media APIs (Instagram/LinkedIn/Meta/YouTube) — *planned for Phase 3 unless prioritized*.
- Automated payroll disbursement (Phase 2 tracks and calculates incentives; payout happens externally).

---

## 3. User Roles & Permissions
| Role | Key Responsibilities |
| :--- | :--- |
| **Admin / Account Manager** | Manage client brand profiles, approve calendars, configure revision limits & incentive rules, view all reports. |
| **Creative / Content Team** | Use AI calendar & content checker, log hours on creatives, handle revisions, execute scheduled & out-of-calendar tasks. |
| **SEO / Analytics Specialist** | Update/import keyword rankings, log post engagements, maintain competitor analysis. |
| **Client (Optional Portal/Review)** | Review creatives, submit change suggestions (counted toward revision limit). |

---

## 4. Functional Requirements & User Flows

### 4.1 Client Brand Hub
- **Flow:** Create/Edit Client → Upload Logo → Set Brand Colors, Values, MOTO, CTA, and Guidelines → Save.
- **Rule:** AI prompts automatically pull this profile whenever generating calendars or checking content for that client.

### 4.2 AI Next-Month Calendar & Content Checker
- **Calendar Flow:** Select Client → Select Target Month → AI analyzes previous months' calendars → Generates draft calendar → Team edits/approves.
- **Content Checker Flow:** Paste/select caption → AI checks Grammar, Spelling, MOTO, CTA, and Guidelines → Returns score & suggested corrections.

### 4.3 Creative Revisions & Red Flagging
- **Flow:** Creative submitted → Client requests changes → Cycle count increments (`1`, `2`, `3`).
- **Rule:** If `cycle_count > max_limit` (2 or 3, configurable), UI highlights the row/card in **Red** with badge **"Exceeded Correction Limits"**.

### 4.4 Time Tracking & Milestone Incentives
- **Time Flow:** User logs hours against a Creative ID or Out-of-Calendar Task ID.
- **Incentive Flow:** Milestone marked **Achieved** → System identifies all team members who logged work on the associated creative(s) → Credits configured incentive to each member's incentive ledger.

### 4.5 Reporting & Tables
- All data tables (Calendars, Tasks, SEO Keywords, Engagement Logs, Incentive Ledger) must use **server-side pagination** (10/20/25 items per page) with Previous/Next and `Page X of Y` controls.
- All dates formatted as `DD/MM/YYYY` and times as `hh:mm A` (IST).

---

## 5. Locked Decisions (Signed Off)
1. **Revision Limit Default:** **3** client-side rework cycles per creative (marks Red as **"Exceeded Correction Limits"** after 3).
2. **Media Storage:** All creative media is uploaded to **Google Workspace / Google Drive** and fetched/cached in Connect CRM.
3. **Incentive Structure:** Tracked **in points** per milestone achievement (no monetary payout calculation in Phase 2).
4. **Social Engagement Input:** **Manual / CSV upload** is in scope for Phase 2.

---

## 6. Next Step
Upon Tush's approval of this BRD, we will create **`Connect_CRM_Phase_2_TRD.md`** detailing the Django/database schema, API endpoints, AI integration architecture, UI wireframes, and QA test cases.
