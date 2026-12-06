#!/usr/bin/env bash
# The demo of this pack's own suite: the web analytics app's official image on GHCR, by digest (its Next.js server; its
# start runs the database's migrations), with PostgreSQL 17 by digest beside it, on a network of their own, both capped.
# Its telemetry and update check are off, and its websites' icons come from itself (FAVICON_URL), so it makes no
# outside request. The app seeds its admin as admin / umami:
# demo/umami-demo.py replaces that password at once with the one in a file only you can read (never on a command line),
# makes a demo website and sends it made-up page views the way its tracker does, all to the demo.
#   UMAMI_DEMO_PASSWORD_FILE=… UMAMI_DEMO_SECRET_FILE=… bash .github/scripts/build-demo.sh <line>   (3.5.1, 3.4.1)
set -uo pipefail
LINE="${1:-3.5.1}"
case "${LINE}" in
  3.5.1) IMAGE='ghcr.io/umami-software/umami@sha256:3a7d6bc4a873db874c0674fd38cddb2507d416dc7beccacd19e2d196d02222a0' ; PORT=8792 ;;
  3.4.1) IMAGE='ghcr.io/umami-software/umami@sha256:e69d1a7932e9dab0fc523edc7be1f3a53f3c261f57856fc2167ae74a8fc022e8' ; PORT=8793 ;;
  *) echo "No line ${LINE}: the demo has 3.5.1 and 3.4.1." ; exit 1 ;;
esac
PG='docker.io/library/postgres@sha256:f9cf3e1f0066f0eb0c48707d864f0ac5941e9ff454a072077d97a4d278d07d73'   # 17.12-alpine
MEMORY="${UMAMI_DEMO_MEMORY:-768m}"
for f in "${UMAMI_DEMO_PASSWORD_FILE:-}" "${UMAMI_DEMO_SECRET_FILE:-}" ; do
  [ -n "${f}" ] && [ -s "${f}" ] || { echo "Set UMAMI_DEMO_PASSWORD_FILE and UMAMI_DEMO_SECRET_FILE to files only you can read (the admin's password, 12 characters or more; the app's secret, 32 or more)." ; exit 1 ; }
done
[ "$(wc -c < "${UMAMI_DEMO_SECRET_FILE}")" -ge 32 ] || { echo "The app's secret must be 32 characters or more." ; exit 1 ; }
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
TAG="${LINE//./-}" ; NAME="umami-steps-${TAG}" ; NET="${NAME}-net" ; DIR="${ROOT}/demo-app/${TAG}"
docker rm -f "${NAME}" "${NAME}-db" > /dev/null 2>&1 ; docker network rm "${NET}" > /dev/null 2>&1
rm -rf "${DIR}" ; mkdir -p "${DIR}" ; chmod 700 "${DIR}"
( umask 077
  dbpw="$(openssl rand -hex 24)"
  printf 'POSTGRES_USER=umami\nPOSTGRES_DB=umami\nPOSTGRES_PASSWORD=%s\n' "${dbpw}" > "${DIR}/db.env"
  { echo "DATABASE_URL=postgresql://umami:${dbpw}@db:5432/umami" ; echo "APP_SECRET=$(tr -d '\n' < "${UMAMI_DEMO_SECRET_FILE}")"
    echo "TWO_FACTOR_ENCRYPTION_KEY=$(openssl rand -hex 32)"
    # No outside request: no telemetry, no update check.
    echo 'DISABLE_TELEMETRY=1' ; echo 'DISABLE_UPDATES=1'
    # Its websites' icons from the app itself, not from a favicon service elsewhere: its PNG icon (the browser draws no
    # image from /favicon.ico there).
    echo 'FAVICON_URL=/favicon-32x32.png' ; } > "${DIR}/umami.env" )
docker network create "${NET}" > /dev/null || exit 1
docker run -d --name "${NAME}-db" --network "${NET}" --network-alias db --memory 384m --memory-swap 384m \
  --env-file "${DIR}/db.env" "${PG}" > /dev/null || exit 1
for i in $(seq 1 60) ; do docker exec "${NAME}-db" pg_isready -U umami -q && break ; sleep 1 ; done
docker run -d --name "${NAME}" --network "${NET}" --memory "${MEMORY}" --memory-swap "${MEMORY}" --init -p "127.0.0.1:${PORT}:3000" \
  --env-file "${DIR}/umami.env" "${IMAGE}" > /dev/null || exit 1
for i in $(seq 1 120) ; do
  [ "$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:${PORT}/api/heartbeat")" = 200 ] && break ; sleep 2
done
python3 -I "${ROOT}/demo/umami-demo.py" "http://127.0.0.1:${PORT}" < "${UMAMI_DEMO_PASSWORD_FILE}" 2>&1 | grep -E '^The demo:|Error|error|could not|must be' | sed -E 's/[0-9a-f]{32,}/…/g'
if [ "$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:${PORT}/login")" = 200 ] ; then
  echo "The demo of the web analytics app ${LINE} is up at http://127.0.0.1:${PORT} (the user admin)." ; exit 0
fi
echo "The demo of the web analytics app ${LINE} did not come up." ; docker logs --tail 40 "${NAME}" 2>&1 | sed -E 's/[0-9a-f]{32,}/…/g' ; exit 1
