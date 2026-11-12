#!/usr/bin/env bash
# Isolated, authenticated Grants rollback rehearsal. Never touches production service.
#
# Usage:
#   sudo bash scripts/ops/rehearse-hel1-rollback.sh [BASE_DIR CANDIDATE_DIR]
#   sudo bash scripts/ops/rehearse-hel1-rollback.sh --base DIR --candidate DIR [--port PORT]
#   bash scripts/ops/rehearse-hel1-rollback.sh --local --base DIR --candidate DIR [--port PORT]
set -Eeuo pipefail
umask 077

BASE="/opt/grants/rollback-proof/current-baseline"
CANDIDATE="/opt/grants/releases/7027b91-candidate"
PORT="13201"
LOCAL_MODE=0
SERVICE_USER="grants"
POSITIONAL=()

usage() {
  cat <<'EOF'
usage: rehearse-hel1-rollback.sh [--base DIR] [--candidate DIR] [--port PORT] [--service-user USER] [--local] [BASE_DIR CANDIDATE_DIR]

Runs baseline -> candidate -> rollback in an isolated runtime directory, verifying:
  - /health/ready reports ok=true, apiKeyRequired=true, and all capability flags false
  - /v1/stats enforces x-api-key (401 unauthenticated, 401 wrong key, 200 valid key)
  - /app.js SHA-256 matches baseline, switches to candidate, and reverts on rollback
Prints ROLLBACK_REHEARSAL_PASS on success.
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --base)
      [[ $# -ge 2 ]] || { echo "rehearse-hel1-rollback: --base requires a path" >&2; exit 2; }
      BASE="$2"; shift 2 ;;
    --candidate)
      [[ $# -ge 2 ]] || { echo "rehearse-hel1-rollback: --candidate requires a path" >&2; exit 2; }
      CANDIDATE="$2"; shift 2 ;;
    --port)
      [[ $# -ge 2 ]] || { echo "rehearse-hel1-rollback: --port requires a port" >&2; exit 2; }
      PORT="$2"; shift 2 ;;
    --service-user)
      [[ $# -ge 2 ]] || { echo "rehearse-hel1-rollback: --service-user requires a user" >&2; exit 2; }
      SERVICE_USER="$2"; shift 2 ;;
    --local)
      LOCAL_MODE=1; shift ;;
    -h|--help)
      usage; exit 0 ;;
    --*)
      echo "rehearse-hel1-rollback: unknown option $1" >&2; exit 2 ;;
    *)
      POSITIONAL+=("$1"); shift ;;
  esac
done

if [[ ${#POSITIONAL[@]} -eq 2 ]]; then
  BASE="${POSITIONAL[0]}"
  CANDIDATE="${POSITIONAL[1]}"
elif [[ ${#POSITIONAL[@]} -ne 0 ]]; then
  echo "rehearse-hel1-rollback: expected 0 or 2 positional arguments (BASE_DIR CANDIDATE_DIR)" >&2
  exit 2
fi

[[ "$PORT" =~ ^[0-9]+$ ]] && (( PORT >= 1024 && PORT <= 65535 )) || {
  echo "rehearse-hel1-rollback: invalid --port '$PORT'" >&2
  exit 2
}

if [[ "$LOCAL_MODE" -eq 1 ]]; then
  ROOT="$(mktemp -d "${TMPDIR:-/tmp}/grants-rollback.XXXXXXXX")"
  NODE_BIN="${NODE_BIN:-$(command -v node)}"
else
  [[ $(id -u) -eq 0 ]] || { echo 'Run as root on HEL1 (or pass --local for unprivileged rehearsal)' >&2; exit 1; }
  ROOT="$(mktemp -d /run/grants-rollback.XXXXXXXX)"
  NODE_BIN="/usr/bin/node"
fi

UNIT="grants-rollback-rehearsal-${ROOT##*.}"
CHILD_PID=""

stop_active() {
  if [[ "$LOCAL_MODE" -eq 1 ]]; then
    if [[ -n "$CHILD_PID" ]] && kill -0 "$CHILD_PID" 2>/dev/null; then
      kill "$CHILD_PID" 2>/dev/null || true
      wait "$CHILD_PID" 2>/dev/null || true
    fi
    CHILD_PID=""
  else
    systemctl stop "$UNIT.service" >/dev/null 2>&1 || true
    systemctl reset-failed "$UNIT.service" >/dev/null 2>&1 || true
  fi
}

cleanup() {
  stop_active
  rm -rf -- "$ROOT"
}
trap cleanup EXIT

[[ -f "$BASE/lib/cli.js" && -f "$CANDIDATE/lib/cli.js" ]] || { echo 'Missing build' >&2; exit 1; }
[[ -f "$BASE/web/app.js" && -f "$CANDIDATE/web/app.js" ]] || { echo 'Missing web release asset' >&2; exit 1; }
if cmp -s "$BASE/web/app.js" "$CANDIDATE/web/app.js"; then
  echo 'Candidate web asset matches baseline; rollback would be ambiguous' >&2
  exit 1
fi

BASE="$(cd "$BASE" && pwd)"
CANDIDATE="$(cd "$CANDIDATE" && pwd)"

if [[ "$LOCAL_MODE" -eq 1 ]]; then
  chmod 0700 "$ROOT"
  mkdir -m 0700 "$ROOT/runtime"
else
  chmod 0711 "$ROOT"
  install -d -o "$SERVICE_USER" -g "$SERVICE_USER" -m 0700 "$ROOT/runtime"
fi

KEY="$("$NODE_BIN" -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('hex'))")"
printf 'SALESOS_GRANTS_API_KEY=%s\nSALESOS_GRANTS_RUNTIME_DIR=%s\nSALESOS_GRANTS_HOST_ADAPTER_ENABLED=false\nSALESOS_GRANTS_RUNTIME_WRITES_ENABLED=false\nSALESOS_GRANTS_LIVE_DISPATCH_ENABLED=false\n' \
  "$KEY" "$ROOT/runtime" > "$ROOT/env"
chmod 0600 "$ROOT/env"

probe() {
  local label=$1 dir=$2
  local ready="" unauth wrong correct asset expected
  for _ in $(seq 1 40); do
    if ready=$(curl --silent --show-error --fail --max-time 2 "http://127.0.0.1:$PORT/health/ready" 2>/dev/null); then
      break
    fi
    sleep 0.25
  done
  [[ -n "$ready" ]] || { echo "$label readiness failed" >&2; return 1; }
  printf '%s' "$ready" | "$NODE_BIN" -e '
    let x = "";
    process.stdin.on("data", (b) => { x += b; }).on("end", () => {
      const j = JSON.parse(x);
      if (
        !j.ok ||
        j.apiKeyRequired !== true ||
        j.capabilities?.hostAdapter !== false ||
        j.capabilities?.runtimeWrites !== false ||
        j.capabilities?.liveDispatch !== false
      ) {
        process.exit(1);
      }
    });
  '
  unauth=$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$PORT/v1/stats")
  wrong=$(curl -s -o /dev/null -w '%{http_code}' -H 'x-api-key: invalid-test-key' "http://127.0.0.1:$PORT/v1/stats")
  correct=$(curl -s -o /dev/null -w '%{http_code}' -H "x-api-key: $KEY" "http://127.0.0.1:$PORT/v1/stats")
  [[ "$unauth" == 401 && "$wrong" == 401 && "$correct" == 200 ]] || {
    echo "$label auth failed: $unauth/$wrong/$correct" >&2
    return 1
  }
  asset=$(curl -fsS --max-time 5 "http://127.0.0.1:$PORT/app.js" | sha256sum | cut -d' ' -f1)
  expected=$(sha256sum "$dir/web/app.js" | cut -d' ' -f1)
  [[ "$asset" == "$expected" ]] || { echo "$label static asset hash did not match release" >&2; return 1; }
  echo "$label PASS: readiness, auth, runtime restrictions, exact web asset SHA256 ($expected)"
}

run_version() {
  local label=$1 dir=$2
  if [[ "$LOCAL_MODE" -eq 1 ]]; then
    (
      cd "$dir"
      set -a
      # shellcheck disable=SC1091
      . "$ROOT/env"
      set +a
      exec "$NODE_BIN" "$dir/lib/cli.js" server --port "$PORT"
    ) >/dev/null 2>&1 &
    CHILD_PID=$!
  else
    systemd-run --unit="$UNIT" --uid="$SERVICE_USER" --gid="$SERVICE_USER" --working-directory="$dir" \
      --property="EnvironmentFile=$ROOT/env" \
      --property="ReadWritePaths=$ROOT/runtime" \
      --property="ProtectSystem=strict" \
      --property="ProtectHome=yes" \
      --property="NoNewPrivileges=yes" \
      --property="PrivateTmp=yes" \
      --property="IPAddressDeny=any" \
      --property="IPAddressAllow=localhost" \
      "$NODE_BIN" "$dir/lib/cli.js" server --port "$PORT"
  fi
  probe "$label" "$dir"
  stop_active
}

run_version baseline "$BASE"
run_version candidate "$CANDIDATE"
run_version rollback "$BASE"
echo "ROLLBACK_REHEARSAL_PASS base=$(basename "$BASE") candidate=$(basename "$CANDIDATE")"
