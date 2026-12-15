# connectCRM — API (Django REST, all under `/api/`)

**Auth:** session cookie plus the `X-CSRFToken` header on every non-GET request.

**Errors:** always `{"detail": "...", "fields": {...}}`.

**Client users:** get **404** on every internal endpoint (chat, comments, events, time, users, clients).

| Method | Path | Who | What |
|---|---|---|---|
| GET | auth/csrf/ | anyone | sets the csrftoken cookie |
| POST | auth/login/ | anyone | `{username or email, password, remember}` → me (10 tries/min) |
| POST | auth/logout/ | signed in | |
| GET | auth/me/ | signed in | `{id, name, role, roleLabel, isFirstApprover, clientId…}` |
| GET / POST | users/ | internal / Admin | list (`?role=employee&client=ID`) / create |
| PATCH | users/:id/ | Admin | role, designationId, **isFirstApprover**, clientId, clients[], isActive |
| GET / POST | designations/ | internal / Admin | |
| GET / POST | clients/ | internal / staff | list with this month’s progress and calendars / create |
| GET / PATCH | clients/:id/ | internal / staff | details |
| GET | clients/:id/overview/?month= | internal | progress, by stage, by type, latest import |
| GET | clients/:id/calendars/ | internal | import history with progress |
| POST | calendar-imports/ | Admin, Manager | multipart: file, year, month, defaultPlatform, clientId or newClientName, `dryRun=1` for preview |
| GET / DELETE | calendar-imports/:id/ | internal / staff | download the original .xlsx / remove it (its tasks too) |
| GET | calendar/?month=YYYY-MM&client= | everyone (filtered by role) | `{items, events}` |
| GET / POST | tasks/ | everyone / Admin, Manager, First approver | list (`client, stage, assignee=me, month, search`) / create (optional assignees and dueAt) |
| GET / PATCH / DELETE | tasks/:id/ | by role | detail includes `allowedActions` and `waitingOn` |
| POST | tasks/:id/transition/ | by rules | `{action, note, assignees, dueAt, mediaIds, links, postedUrl, expectedStage}` → 409 if already moved |
| GET | tasks/:id/events/ | internal | timeline |
| POST / DELETE | tasks/:id/links/ · task-links/:id/ | internal | |
| POST | tasks/:id/media/ | internal | multipart file, purpose = reference / deliverable / comment |
| GET / DELETE | media/:id/ | by access | download (checked) / delete |
| POST | tasks/:id/timer/start/ · timer/stop/ | assignees | one running timer per user |
| GET / POST | tasks/:id/time/ | internal | time logs / manual entry |
| DELETE | time-entries/:id/ | owner or staff | |
| GET / POST | tasks/:id/comments/ | internal | `{body, mediaIds, mentions, parentId}` |
| PATCH / DELETE | comments/:id/ | author (delete: staff too) | soft delete |
| GET | queues/my-tasks · needs-assignment · approval-1 · approval-2 · approval-3 · with-client · ready-to-post | internal | |
| GET | dashboard/?month= | internal | KPIs, by stage, clients, team, days, waiting |
| GET | counts/ | signed in | dueToday, overdue, approvals, postsToday, myTasks, needsAssignment, unread |
| GET / POST | notifications/ · notifications/read/ | signed in | |
| GET | portal/review/?all=1 | client | creatives to review (no internal data) |
| POST | portal/review/:id/approve/ · changes/ | client | note (required for changes), optional file |
| GET / POST | chat/channels/ | internal | list with unread / open a DM `{userId}` |
| GET / POST | chat/channels/:id/messages/?after= | internal | polling every 5 s |
| POST | chat/channels/:id/read/ | internal | |
| GET | chat/attachments/:id/ | internal | |
