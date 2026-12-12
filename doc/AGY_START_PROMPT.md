# Prompt to start Antigravity (agy) on Connect CRM

Copy everything inside the box and paste it as the first message to agy (run agy from `F:\zkconnect`).

---

```
You are continuing work on Connect CRM (F:\zkconnect). Claude Code did the earlier work.

STEP 1 — Read these files fully before doing anything:
  1. doc/MEMORY.md          (project, how to run, my rules, architecture, role matrix, pending list)
  2. doc/WORK_DONE.md       (everything already built, commit by commit)
  3. ~/.gemini/GEMINI.md    (my coding rules)
  4. doc/LOCAL_CREDENTIALS.md (local test logins, never commit this file)

STEP 2 — Check state:
  git status ; git branch -a ; git log --oneline -6
  The latest work is on branch feature/error-logging (already pushed). Nothing is merged into main yet.
  Run: cd backend; uv run python manage.py test   (52 tests must pass)
       cd frontend; npm run build                 (must pass)
  Tell me the result.

STEP 3 — Next task = item 3 of section 5 in doc/MEMORY.md ("Calendars + Posts on backend").
  - Make a new branch from feature/error-logging: feature/calendar-backend
  - First investigate and explain the ROOT CAUSE and your PLAN in small steps. Wait for my OK
    before changing any code.
  - Keep each step small (1–2 files), and run the tests after each step.

RULES (always):
  - Reply in Maranglish/Hinglish, the same style I use. Code and technical terms stay in English.
  - Python only via "uv run". Dates DD/MM/YYYY, time IST (Asia/Kolkata), safe .strip(),
    new tables get a prefix, password fields get an eye toggle, table APIs use server-side pagination.
  - Every API call in the frontend goes through frontend/src/api/http.ts (cookie + CSRF).
  - Every new client-related backend viewset uses ClientScopedQuerysetMixin + role permissions
    from backend/accounts/permissions.py. Add tests for allowed and blocked roles.
  - Commit ONLY when I say "commit"; push ONLY when I say "push". Commit message is one line:
    feat(scope): what (YYYY-MM-DD). No AI attribution lines.
  - Never force-push, reset --hard, rebase or delete branches.
  - SERVER 64.227.156.148 is READ-ONLY: never insert/update/delete/migrate there. Give me the commands
    and I will run them. Never put private keys or passwords in the repo.
  - When a feature is done: list the changed files, tell me how to test it and what changed in local data,
    and update doc/WORK_DONE.md and doc/MEMORY.md (status + pending list).
  - Errors while testing: check backend/logs/errors.log.
```

---

## Later tasks (give one at a time, after the previous one is done)
Use the same prompt, only change STEP 3 to the next item from section 5 of `doc/MEMORY.md`:
4. Tasks API · 5. Chat / Shoots / Attendance · 6. IST + pagination · 7. 3-revision limit · 8. Audit log · 9. AI phase

## Server data cleanup (when the SSH key is ready)
Follow `doc/private/SERVER_SSH_SETUP.md`. Tell agy:
"Connect with `ssh zkconnect-server` READ-ONLY. Find which code and DB are running and what demo data exists.
Give me a report + exact backup and delete commands. Do NOT run any change yourself."
