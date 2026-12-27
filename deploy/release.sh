#!/usr/bin/env bash
# On the server: put a version online, check it, clean up. Safe to run again.
# Usage: /opt/hackglobe/deploy/release.sh <tag>   (an older tag still present = rollback)
set -euo pipefail
cd "$(dirname "$0")/.."

export IMAGE_TAG="${1:?usage: release.sh <tag>}"
SITE=/etc/caddy/sites/hackglobe.caddy
compose() { docker compose -f docker-compose.yml -f docker-compose.prod.yml "$@"; }

# One release at a time.
exec 9>/tmp/hackglobe-deploy.lock
flock -w 600 9 || { echo "ERROR: another release is still running" >&2; exit 1; }

[ -f .env ] || { echo "ERROR: $PWD/.env is missing, see docs/DEPLOYMENT.md" >&2; exit 1; }
DOMAIN=$(sed -n 's|^FRONTEND_URL=https://\([A-Za-z0-9.-]*\)/*$|\1|p' .env)
[ -n "$DOMAIN" ] || { echo "ERROR: FRONTEND_URL must be https://<domain> in $PWD/.env" >&2; exit 1; }

previous=$(docker inspect -f '{{.Config.Image}}' hackglobe-backend-1 2>/dev/null | sed 's/.*://' || true)

# The API applies the migrations when it starts: keep a copy of the data from before.
if [ -n "$previous" ]; then
  echo "==> saving the database"
  umask 077
  mkdir -p backups
  compose exec -T postgres sh -c 'pg_dump -Fc -U "$POSTGRES_USER" "$POSTGRES_DB"' \
    > backups/tmp && mv backups/tmp "backups/$(date +%Y%m%d-%H%M%S).dump"
  ls -1t backups/*.dump | tail -n +6 | xargs -r rm --
fi

echo "==> starting $IMAGE_TAG (previous: ${previous:-none})"
if ! compose up -d --no-build --remove-orphans --wait --wait-timeout 180; then
  compose logs --tail 40 backend worker frontend >&2
  echo "ERROR: a service is not healthy. Rollback: $0 ${previous:-<tag>}" >&2
  exit 1
fi

# Caddy serves the other projects too: validate before reloading, and undo if it is refused.
wanted=$(mktemp)
sed "s/{\$DOMAIN} {/$DOMAIN {/" deploy/hackglobe.caddy > "$wanted"
if ! cmp -s "$wanted" "$SITE"; then
  echo "==> updating the Caddy site"
  saved=$(mktemp)
  [ -f "$SITE" ] && cp "$SITE" "$saved"
  install -m 644 "$wanted" "$SITE"
  if ! caddy validate --config /etc/caddy/Caddyfile >/dev/null 2>&1; then
    if [ -s "$saved" ]; then cp "$saved" "$SITE"; else rm -f "$SITE"; fi
    echo "ERROR: Caddy refuses this configuration, the old one is still in place" >&2
    exit 1
  fi
  systemctl reload caddy
fi

echo "==> checking https://$DOMAIN"
for path in / /explore /data/session; do
  curl -sf -m 15 --retry 8 --retry-delay 4 --retry-all-errors -o /dev/null \
    --resolve "$DOMAIN:443:127.0.0.1" "https://$DOMAIN$path" \
    || { echo "ERROR: https://$DOMAIN$path does not answer" >&2; exit 1; }
done

# Keep this version and the previous one, to go back. Only our own images are touched.
docker images --format '{{.Repository}}:{{.Tag}}' | grep -E '^hackglobe-(backend|frontend):' \
  | grep -vE ":($IMAGE_TAG|${previous:-$IMAGE_TAG})$" | xargs -r docker rmi >/dev/null || true

compose ps --format 'table {{.Service}}\t{{.Status}}'
echo "==> $IMAGE_TAG is online: https://$DOMAIN"
