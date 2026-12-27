#!/usr/bin/env bash
# From the developer's machine: build the images, send them to the server, release them.
# Usage: make deploy h=<ssh host>
set -euo pipefail
cd "$(dirname "$0")/.."

HOST="${1:?usage: ship.sh <ssh host>}"
DIR=/opt/hackglobe

if [ -n "$(git status --porcelain)" ]; then
  echo "ERROR: commit your changes first, so that the version online is always a known one" >&2
  exit 1
fi
TAG=$(git rev-parse --short=12 HEAD)

echo "==> building $TAG for the server (linux/amd64)"
docker build -q --platform linux/amd64 -t "hackglobe-backend:$TAG" backend &
backend=$!
docker build -q --platform linux/amd64 -t "hackglobe-frontend:$TAG" frontend &
frontend=$!
wait $backend
wait $frontend

# One connection for everything: the firewall refuses bursts of SSH connections.
socket=$(mktemp -d)/ssh
remote() { ssh -o ControlMaster=auto -o ControlPath="$socket" -o ControlPersist=60 "$HOST" "$@"; }
trap 'ssh -O exit -o ControlPath="$socket" "$HOST" 2>/dev/null || true' EXIT

echo "==> sending the images"
docker save "hackglobe-backend:$TAG" "hackglobe-frontend:$TAG" | gzip -1 | remote 'gunzip | docker load'

echo "==> releasing"
COPYFILE_DISABLE=1 tar cz --no-xattrs docker-compose.yml docker-compose.prod.yml deploy | remote "mkdir -p $DIR && tar xz -C $DIR"
remote "$DIR/deploy/release.sh $TAG"
