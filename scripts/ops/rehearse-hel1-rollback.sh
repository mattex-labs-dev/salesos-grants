#!/usr/bin/env bash
# Isolated, authenticated Grants rollback rehearsal. Never touches production service.
set -Eeuo pipefail
umask 077
BASE=/opt/grants/rollback-proof/current-baseline
CANDIDATE=/opt/grants/releases/7027b91-candidate
ROOT=$(mktemp -d /run/grants-rollback.XXXXXXXX)
UNIT=grants-rollback-rehearsal-${ROOT##*.}
PORT=13201
cleanup() {
  systemctl stop "$UNIT.service" >/dev/null 2>&1 || true
  systemctl reset-failed "$UNIT.service" >/dev/null 2>&1 || true
  rm -rf -- "$ROOT"
}
trap cleanup EXIT
[[ $(id -u) -eq 0 ]] || { echo 'Run as root on HEL1' >&2; exit 1; }
[[ -f "$BASE/lib/cli.js" && -f "$CANDIDATE/lib/cli.js" ]] || { echo 'Missing build' >&2; exit 1; }
[[ -f "$BASE/web/app.js" && -f "$CANDIDATE/web/app.js" ]] || { echo 'Missing web release asset' >&2; exit 1; }
if cmp -s "$BASE/web/app.js" "$CANDIDATE/web/app.js"; then echo 'Candidate web asset matches baseline; rollback would be ambiguous' >&2; exit 1; fi
chmod 0711 "$ROOT"
install -d -o grants -g grants -m 0700 "$ROOT/runtime"
KEY=$(openssl rand -hex 32)
printf 'SALESOS_GRANTS_API_KEY=%s\nSALESOS_GRANTS_RUNTIME_DIR=%s\nSALESOS_GRANTS_HOST_ADAPTER_ENABLED=false\nSALESOS_GRANTS_RUNTIME_WRITES_ENABLED=false\nSALESOS_GRANTS_LIVE_DISPATCH_ENABLED=false\n' "$KEY" "$ROOT/runtime" > "$ROOT/env"
chmod 0600 "$ROOT/env"
probe() {
  local label=$1 dir=$2
  local ready code unauth wrong correct asset expected
  for _ in $(seq 1 40); do
    if ready=$(curl --silent --show-error --fail --max-time 2 "http://127.0.0.1:$PORT/health/ready" 2>/dev/null); then break; fi
    sleep 0.25
  done
  [[ -n "$ready" ]] || { echo "$label readiness failed" >&2; return 1; }
  printf '%s' "$ready" | node -e 'let x="";process.stdin.on("data",b=>x+=b).on("end",()=>{const j=JSON.parse(x);if(!j.ok||j.apiKeyRequired!==true||j.capabilities?.runtimeWrites!==false||j.capabilities?.liveDispatch!==false)process.exit(1)})'
  unauth=$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$PORT/v1/stats")
  wrong=$(curl -s -o /dev/null -w '%{http_code}' -H 'x-api-key: invalid-test-key' "http://127.0.0.1:$PORT/v1/stats")
  correct=$(curl -s -o /dev/null -w '%{http_code}' -H "x-api-key: $KEY" "http://127.0.0.1:$PORT/v1/stats")
  [[ "$unauth" == 401 && "$wrong" == 401 && "$correct" == 200 ]] || { echo "$label auth failed: $unauth/$wrong/$correct" >&2; return 1; }
  asset=$(curl -fsS --max-time 5 "http://127.0.0.1:$PORT/app.js" | sha256sum | cut -d' ' -f1)
  expected=$(sha256sum "$dir/web/app.js" | cut -d' ' -f1)
  [[ "$asset" == "$expected" ]] || { echo "$label static asset hash did not match release" >&2; return 1; }
  echo "$label PASS: readiness, auth, runtime restrictions, exact web asset SHA256"
}
run_version() {
  local label=$1 dir=$2
  systemd-run --unit="$UNIT" --uid=grants --gid=grants --working-directory="$dir" \
    --property="EnvironmentFile=$ROOT/env" \
    --property="ReadWritePaths=$ROOT/runtime" \
    --property="ProtectSystem=strict" \
    --property="ProtectHome=yes" \
    --property="NoNewPrivileges=yes" \
    --property="PrivateTmp=yes" \
    --property="IPAddressDeny=any" \
    --property="IPAddressAllow=localhost" \
    /usr/bin/node "$dir/lib/cli.js" server --port "$PORT"
  probe "$label" "$dir"
  systemctl stop "$UNIT.service"
  systemctl reset-failed "$UNIT.service" >/dev/null 2>&1 || true
}
run_version baseline "$BASE"
run_version candidate "$CANDIDATE"
run_version rollback "$BASE"
echo 'ROLLBACK_REHEARSAL_PASS'
