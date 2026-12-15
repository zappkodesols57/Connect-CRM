# CI/CD: test, then deploy (Connect CRM)

Date: 14/12/2026

## How it works

One file, `.github/workflows/deploy.yml` (same shape as the Zems pipeline):

```
push / PR on any branch ──► job "Run Checks & Tests"
                              ├─ Backend: uv sync --frozen → check → makemigrations --check → migrate → tests (PostgreSQL 16)
                              └─ Frontend: npm ci → npm run build (tsc + vite)

push to main (or Actions → Run workflow on main) ──► tests ──pass──► job "Deploy to Server via SSH Key"
      └─ appleboy/ssh-action → cd /var/www/connect-crm → git pull --ff-only origin main → bash deploy/deploy.sh
```

`deploy/deploy.sh` on the server, in this order (it stops at the first error):
1. `git pull --ff-only origin main`. It stops if the server has local edits (run `git status` there).
2. `uv sync --frozen`
3. **Database backup** before migrating: `/var/backups/connect-crm/connect_crm_<date>.dump` (last 14 kept).
4. `manage.py check --deploy` + `migrate --noinput`
5. `npm ci` + `npm run build`
6. `systemctl restart connect-crm-backend`, `nginx -t`, `systemctl reload nginx`
7. Health check: `GET http://64.227.156.148/api/auth/csrf/` must answer 200 within 30 s.

Only one deploy runs at a time. A failed CI never deploys. A red "Deploy" run in GitHub = look at its log.

## One-time setup (Tushar does this; nothing here is done by Claude)

### 1. Change the root password
It was shared in chat. On the server: `passwd`.

### 2. SSH key (made on the server, like Zems)
```bash
ssh-keygen -t ed25519 -C "connect-crm-deploy" -f ~/.ssh/connect_crm_deploy -N ""
cat ~/.ssh/connect_crm_deploy.pub >> ~/.ssh/authorized_keys && chmod 600 ~/.ssh/authorized_keys
printf 'Host github.com\n  IdentityFile ~/.ssh/connect_crm_deploy\n  IdentitiesOnly yes\n' >> ~/.ssh/config
cd /var/www/connect-crm && git remote set-url origin git@github.com:zappkodesols57/Connect-CRM.git
```
- `.pub` → GitHub repo → Settings → **Deploy keys** (read-only, no write access): lets the server `git pull`.
- Private key (`cat ~/.ssh/connect_crm_deploy`) → GitHub secret `SERVER_SSH_KEY`: lets GitHub Actions log in.
- Check: `ssh -T git@github.com` and `git fetch origin main` work without a password.

### 3. GitHub (repo → Settings)
- **Secrets and variables → Actions**: `SERVER_HOST` = `64.227.156.148`, `SERVER_USER` = `root`, `SERVER_SSH_KEY` = the private key text.
- **Environments → `production`**: add yourself as *required reviewer* so a deploy waits for your click (optional).
- **Branches → protect `main`**: require a PR and the `Run Checks & Tests` check.

### 4. Server checks
- `systemctl cat connect-crm-backend`: `ExecStart` must use the real uv path (`which uv`, e.g. `/root/.local/bin/uv`).
  A wrong path gives `status=203/EXEC` and nginx `502` (happened on 14/12/2026).
- `backend/.env`: `DEBUG=False`, a real `SECRET_KEY`, `ALLOWED_HOSTS=64.227.156.148`, `USE_POSTGRES=True`, the `DB_*` values.
- Use `npm ci`, not `npm install`, on the server: `npm install` rewrites `package-lock.json` and then `git pull` can stop.
- First run by hand: `cd /var/www/connect-crm && git pull --ff-only origin main && bash deploy/deploy.sh`

## Daily use

1. Work on a `feature/...` branch, push: CI runs.
2. Open a PR to `main`. Merge only when CI is green.
3. The merge deploys by itself (or waits for your approval if the `production` environment has a reviewer).
4. Manual re-deploy: GitHub → Actions → Connect CRM CI/CD → Run workflow (branch `main`).

## When it goes wrong

| Problem | What to do |
| :--- | :--- |
| CI red | Open the run, fix on the branch, push again. Nothing was deployed. |
| Deploy stops at step 1 | Server repo has local edits: `git status` on the server. |
| Health check failed | `journalctl -u connect-crm-backend -n 100`; `tail -n 50 /var/log/nginx/error.log` |
| Roll back code | `cd /var/www/connect-crm && git checkout <old sha>` → restart the service |
| Roll back DB | `runuser -u postgres -- pg_restore --clean -d connect_crm /var/backups/connect-crm/<file>.dump` |
