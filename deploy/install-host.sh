#!/usr/bin/env bash
# Host installer for the salesos-grants backup jobs (BL-020).
#
# Dry run by default. Every action is printed, nothing is written until --apply,
# and the preflight runs BEFORE any unit is enabled — installing timers against a
# host with a world-readable key is worse than not installing them, because it
# creates the appearance of a backup.
#
# Usage:
#   sudo deploy/install-host.sh                 # show the plan, change nothing
#   sudo deploy/install-host.sh --apply         # create user/dirs, install units
#   sudo deploy/install-host.sh --apply --enable
#                                               # ...and start the timers
#   deploy/install-host.sh --check              # preflight only, unprivileged
#   deploy/install-host.sh --root DIR --apply   # staged rehearsal under DIR
#
# The script never generates the key and never touches an existing one: key
# creation and escrow are a ceremony with two custodians (runbook §3, G-T10).
set -euo pipefail

INSTALL_ROOT="${GRANTS_INSTALL_ROOT:-/}"
APPLY=0
ENABLE=0
CHECK_ONLY=0

while [ $# -gt 0 ]; do
  case "$1" in
    --apply) APPLY=1 ;;
    --enable) ENABLE=1 ;;
    --check) CHECK_ONLY=1 ;;
    --root)
      shift
      [ $# -gt 0 ] || { echo "install-host: --root requires a directory" >&2; exit 2; }
      INSTALL_ROOT="$1"
      ;;
    -h|--help) sed -n '2,21p' "$0"; exit 0 ;;
    *) echo "install-host: unknown argument $1" >&2; exit 2 ;;
  esac
  shift
done

if [ "$INSTALL_ROOT" != "/" ]; then
  INSTALL_ROOT="${INSTALL_ROOT%/}"
  STAGED=1
else
  STAGED=0
fi

APP_REL="/opt/salesos-grants"
if [ "$STAGED" = "1" ]; then
  APP_DIR="${GRANTS_APP_DIR:-${INSTALL_ROOT}${APP_REL}}"
  UNIT_DIR="${INSTALL_ROOT}/etc/systemd/system"
  ENV_DIR="${INSTALL_ROOT}/etc/salesos-grants"
  KEY_DIR="${INSTALL_ROOT}/secure/grants-keyring"
  SNAP_DIR="${INSTALL_ROOT}/secure/grants-snapshots"
  RUNTIME_DIR="${INSTALL_ROOT}/var/lib/salesos-grants/runtime"
else
  APP_DIR="${GRANTS_APP_DIR:-${APP_REL}}"
  UNIT_DIR="/etc/systemd/system"
  ENV_DIR="/etc/salesos-grants"
  KEY_DIR="/secure/grants-keyring"
  SNAP_DIR="/secure/grants-snapshots"
  RUNTIME_DIR="/var/lib/salesos-grants/runtime"
fi
ENV_FILE="$ENV_DIR/backup.env"
RUN_USER="grants-backup"

say() { printf '%s\n' "$*"; }
plan() { printf '  %s\n' "$*"; }
fail() { printf 'INSTALL_FAIL: %s\n' "$*" >&2; exit 1; }

strip_env_val() {
  local val="$1"
  val="${val#"${val%%[![:space:]]*}"}"
  val="${val%"${val##*[![:space:]]}"}"
  if [[ "$val" == \"*\" && "$val" == *\" ]]; then
    val="${val:1:${#val}-2}"
  elif [[ "$val" == \'*\' && "$val" == *\' ]]; then
    val="${val:1:${#val}-2}"
  fi
  printf '%s' "$val"
}

run_preflight() {
  if [ "$STAGED" = "1" ]; then
    node -- "$APP_DIR/scripts/ops/host-preflight.cjs" --root "$INSTALL_ROOT" --app-dir "$APP_REL" --env-file "/etc/salesos-grants/backup.env"
  else
    node -- "$APP_DIR/scripts/ops/host-preflight.cjs" --app-dir "$APP_DIR" --env-file "$ENV_FILE"
  fi
}

[ -d "$APP_DIR" ] || fail "application directory $APP_DIR does not exist (clone the repo there first)"
[ -d "$APP_DIR/deploy/systemd" ] || fail "$APP_DIR/deploy/systemd is missing — is $APP_DIR the repository?"

# ------------------------------------------------------------------ preflight ---
say "== preflight =="
if ! run_preflight; then
  fail "preflight reported failures; fix them before installing (this is the point of the preflight)"
fi

if [ "$CHECK_ONLY" = "1" ]; then
  say "INSTALL_CHECK_ONLY: preflight only, nothing installed"
  exit 0
fi

if [ "$APPLY" != "1" ]; then
  say ""
  say "== plan (dry run; pass --apply to execute) =="
  plan "system group + user:   $RUN_USER (no shell, no login)"
  plan "directories:           $KEY_DIR (0700), $SNAP_DIR (0700), $ENV_DIR (0750)"
  plan "environment file:      $ENV_FILE (0600 root:$RUN_USER)"
  plan "units -> $UNIT_DIR:    $(cd "$APP_DIR/deploy/systemd" && ls *.service *.timer | tr '\n' ' ')"
  [ "$ENABLE" = "1" ] && plan "enable + start:        grants-backup.timer grants-freshness.timer grants-retention.timer"
  [ "$ENABLE" = "0" ] && plan "enable:                NOT requested (pass --enable)"
  say ""
  say "Nothing was changed. Units are NOT enabled by --apply alone: a host with no"
  say "key and no first backup would only produce nightly failures."
  say "INSTALL_DRYRUN"
  exit 0
fi

if [ "$(id -u)" != "0" ]; then
  if [ "$STAGED" != "1" ] || [ "${GRANTS_INSTALL_ALLOW_NONROOT:-0}" != "1" ]; then
    fail "--apply needs root"
  fi
fi

say ""
say "== applying =="
if [ "$STAGED" = "0" ]; then
  if ! getent group "$RUN_USER" >/dev/null; then
    say "  creating group $RUN_USER"
    groupadd --system "$RUN_USER"
  fi
  if ! id "$RUN_USER" >/dev/null 2>&1; then
    say "  creating user $RUN_USER"
    useradd --system --gid "$RUN_USER" --home-dir /var/lib/salesos-grants --no-create-home \
      --shell /usr/sbin/nologin "$RUN_USER"
  fi

  install -d -m 0700 -o root -g "$RUN_USER" "$KEY_DIR"
  install -d -m 0700 -o "$RUN_USER" -g "$RUN_USER" "$SNAP_DIR"
  install -d -m 0750 -o root -g "$RUN_USER" "$ENV_DIR"
else
  install -d -m 0700 "$KEY_DIR" "$SNAP_DIR"
  install -d -m 0750 "$ENV_DIR" "$UNIT_DIR"
fi

if [ ! -f "$ENV_FILE" ]; then
  say "  installing $ENV_FILE from deploy/systemd/backup.env.example"
  if [ "$STAGED" = "0" ]; then
    install -m 0600 -o root -g "$RUN_USER" "$APP_DIR/deploy/systemd/backup.env.example" "$ENV_FILE"
  else
    install -m 0600 "$APP_DIR/deploy/systemd/backup.env.example" "$ENV_FILE"
  fi
  say "  REVIEW IT: paths and the alert command must be real before the first run"
else
  say "  keeping existing $ENV_FILE"
fi

# The runtime directory must exist and be readable by the job user; the runtime
# itself is owned by the service, so only the traversal permissions are adjusted.
if [ -d "$RUNTIME_DIR" ]; then
  say "  runtime directory present"
else
  fail "$RUNTIME_DIR does not exist — install the application first, not the backup of it"
fi

install -d -m 0755 "$UNIT_DIR"
for unit in "$APP_DIR"/deploy/systemd/*.service "$APP_DIR"/deploy/systemd/*.timer; do
  name="$(basename "$unit")"
  say "  installing $name"
  if [ "$STAGED" = "0" ]; then
    install -m 0644 -o root -g root "$unit" "$UNIT_DIR/$name"
  else
    install -m 0644 "$unit" "$UNIT_DIR/$name"
  fi
done

# systemd does not expand variables in ReadWritePaths/ReadOnlyPaths (see the note
# in each unit), so when the operator's snapshot directory differs from the
# documented default, the literal path has to be written into a drop-in.
say "  deriving sandbox paths from $ENV_FILE"
RAW_SNAP_DIR="$(sed -n 's|^GRANTS_SNAPSHOT_DIR=||p' "$ENV_FILE" | tail -1)"
SNAP_DIR_ACTUAL="$(strip_env_val "$RAW_SNAP_DIR")"
SNAP_DIR_ACTUAL="${SNAP_DIR_ACTUAL:-/secure/grants-snapshots}"
if [ "$SNAP_DIR_ACTUAL" != "/secure/grants-snapshots" ]; then
  say "  GRANTS_SNAPSHOT_DIR=$SNAP_DIR_ACTUAL differs from the unit default; writing drop-ins"
  if [ "$STAGED" = "0" ]; then
    install -d -m 0700 -o "$RUN_USER" -g "$RUN_USER" "$SNAP_DIR_ACTUAL"
  else
    install -d -m 0700 "${INSTALL_ROOT}${SNAP_DIR_ACTUAL}"
  fi
  install -d -m 0755 "$UNIT_DIR/grants-backup.service.d" "$UNIT_DIR/grants-retention.service.d" \
    "$UNIT_DIR/grants-freshness.service.d"
  for unit in grants-backup grants-retention; do
    printf '[Service]\nReadWritePaths=%s\n' "$SNAP_DIR_ACTUAL" \
      > "$UNIT_DIR/$unit.service.d/10-paths.conf"
    chmod 0644 "$UNIT_DIR/$unit.service.d/10-paths.conf"
  done
  printf '[Service]\nReadOnlyPaths=%s\n' "$SNAP_DIR_ACTUAL" \
    > "$UNIT_DIR/grants-freshness.service.d/10-paths.conf"
  chmod 0644 "$UNIT_DIR/grants-freshness.service.d/10-paths.conf"
else
  say "  snapshot directory matches the unit default; removing any stale path drop-ins"
  for unit in grants-backup grants-retention grants-freshness; do
    rm -f "$UNIT_DIR/$unit.service.d/10-paths.conf"
  done
fi

# Retention applies only if the operator opted in, and the opt-in is an explicit
# drop-in rather than a shell expansion: systemd does not implement ${VAR:+word}, and
# that syntax was previously deciding whether a destructive flag reached the command.
RAW_RETENTION_APPLY="$(sed -n 's|^GRANTS_RETENTION_APPLY=||p' "$ENV_FILE" | tail -1)"
RETENTION_APPLY="$(strip_env_val "$RAW_RETENTION_APPLY")"
if [ -n "$RETENTION_APPLY" ] && [ "$RETENTION_APPLY" != "0" ] && [ "$RETENTION_APPLY" != "false" ]; then
  say "  GRANTS_RETENTION_APPLY=$RETENTION_APPLY — retention will APPLY deletions"
  install -d -m 0755 "$UNIT_DIR/grants-retention.service.d"
  cat > "$UNIT_DIR/grants-retention.service.d/20-apply.conf" <<APPLYEOF
[Service]
ExecStart=
ExecStart=/usr/bin/node scripts/ops/backup-retention.cjs --out-dir \$GRANTS_SNAPSHOT_DIR --keep \$GRANTS_RETENTION_KEEP --keep-days \$GRANTS_RETENTION_KEEP_DAYS --alert-command \$GRANTS_ALERT_COMMAND --apply
APPLYEOF
  chmod 0644 "$UNIT_DIR/grants-retention.service.d/20-apply.conf"
else
  say "  retention stays a DRY RUN (set GRANTS_RETENTION_APPLY=1 to opt in)"
  rm -f "$UNIT_DIR/grants-retention.service.d/20-apply.conf"
fi

if [ "$STAGED" = "0" ]; then
  say "  reloading systemd"
  systemctl daemon-reload
else
  say "  staged install under $INSTALL_ROOT (skipping systemctl daemon-reload)"
fi

# Re-run the preflight now that the units and drop-ins exist: P-11/P-15 can only be
# answered after installation, and enabling timers after a failing post-install
# preflight would activate broken sandboxing.
say ""
say "== post-install preflight =="
if ! run_preflight; then
  fail "post-install preflight failed; refusing to declare install complete or enable timers"
fi

if [ "$ENABLE" = "1" ]; then
  if [ "$STAGED" = "0" ]; then
    for timer in grants-backup.timer grants-freshness.timer grants-retention.timer; do
      say "  enabling $timer"
      systemctl enable --now "$timer"
    done
    systemctl list-timers 'grants-*' --no-pager || true
  else
    say "  staged install: timers verified ready for enablement (systemctl skipped)"
  fi
else
  say ""
  say "Units installed but NOT enabled. Enable them only after:"
  say "  1. $ENV_FILE is reviewed,"
  say "  2. the key exists at \$GRANTS_KEY_FILE (0600, 32 bytes) and is escrowed,"
  say "  3. one manual run succeeds: systemctl start grants-backup.service"
  say "  4. node scripts/ops/escrow-verify.cjs --custodian <name> ... passes for both custodians."
  say "Then: systemctl enable --now grants-backup.timer grants-freshness.timer grants-retention.timer"
fi

say "INSTALL_OK"
