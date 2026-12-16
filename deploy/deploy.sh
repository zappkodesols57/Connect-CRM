#!/usr/bin/env bash
# Runs ON THE SERVER (called by .github/workflows/deploy.yml after git pull, or by hand: bash deploy/deploy.sh).
# Steps: update code -> backend deps -> DB backup -> migrate -> frontend build -> restart -> health check.
# Any failing step stops the deploy (set -e). The DB backup is taken before migrate.
set -euo pipefail

# Django reads its settings from the environment, not from backend/.env. The service gets them through
# EnvironmentFile=; load the same file here, so check/migrate/backup use the same database as the site.
ENV_FILE="${ENV_FILE:-/etc/connect-crm.env}"
if [ -f "$ENV_FILE" ]; then set -a; . "$ENV_FILE"; set +a; fi

APP_DIR="${APP_DIR:-/var/www/connect-crm}"
BRANCH="${BRANCH:-main}"
SERVICE="${SERVICE:-connect-crm-backend}"
DB_NAME="${POSTGRES_DB:-connect_crm}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/connect-crm}"
KEEP_BACKUPS="${KEEP_BACKUPS:-14}"
HEALTH_URL="${HEALTH_URL:-http://127.0.0.1:8001/api/health/}"  # backend service listens on 8001 (ExecStart)

# uv lives in ~/.local/bin (new installer) or ~/.cargo/bin (old one): look in both.
export PATH="$HOME/.local/bin:$HOME/.cargo/bin:/usr/local/bin:$PATH"
log() { echo "[deploy $(TZ=Asia/Kolkata date '+%d/%m/%Y %H:%M:%S')] $*"; }

# Only one deploy at a time.
# Lock lives in root-only /run/lock (not world-writable /tmp); >> opens without truncating.
exec 9>>/run/lock/connect-crm-deploy.lock
flock -n 9 || { log "Another deploy is running. Stop."; exit 1; }

cd "$APP_DIR"
log "1/7 Update code ($BRANCH)"
git checkout -q "$BRANCH"
# --ff-only: stops if the server has local commits or edits, instead of overwriting them.
git pull --ff-only origin "$BRANCH"
log "Now at $(git log --oneline -1)"

log "2/7 Backend dependencies"
cd "$APP_DIR/backend"
uv sync --frozen

log "3/7 Database backup ($DB_NAME)"
# Backups hold all client data: root-only folder (700) and files (600).
install -d -m 700 "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"
backup="$BACKUP_DIR/${DB_NAME}_$(TZ=Asia/Kolkata date +%Y%m%d_%H%M%S).dump"
# umask only inside ( ): the frontend build below must stay readable for nginx.
(umask 077; runuser -u postgres -- pg_dump -Fc "$DB_NAME" > "$backup")
log "Backup: $backup ($(du -h "$backup" | cut -f1))"
ls -1t "$BACKUP_DIR"/*.dump | tail -n +"$((KEEP_BACKUPS + 1))" | xargs -r rm -f

log "4/7 Check + migrate"
# Plain check, same as CI. `check --deploy` stops on the console email backend (mail.E001); the app sends no email.
uv run python manage.py check
uv run python manage.py migrate --noinput

log "5/7 Frontend build"
cd "$APP_DIR/frontend"
npm ci --no-audit --no-fund
npm run build

log "6/7 Restart backend, reload nginx"
systemctl restart "$SERVICE"
nginx -t
systemctl reload nginx

log "7/7 Health check $HEALTH_URL"
for i in $(seq 1 15); do
  if curl -fsS -o /dev/null "$HEALTH_URL"; then
    log "OK. Deployed $(git -C "$APP_DIR" log --oneline -1)"
    exit 0
  fi
  sleep 2
done
log "Health check FAILED. Check: journalctl -u $SERVICE -n 100"
log "To go back: git checkout <old sha>, then restore the backup with pg_restore --clean -d $DB_NAME $backup"
exit 1
