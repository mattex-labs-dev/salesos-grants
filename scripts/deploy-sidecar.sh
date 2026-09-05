#!/usr/bin/env bash
# Driftsätter grants-sidovagnen på en värd (checklista §1 i salesos:
# docs/design/grants-fas1-implementation-checklist.v1.md).
#
# Usage (systemd --user; kör med sudo för system-unit istället):
#   ./deploy-sidecar.sh                       # klona/pinna, bygga, testa, installera unit + hälsokontroll
#   ./deploy-sidecar.sh --uninstall           # stoppa + ta bort unit och installationskatalog
#
# Sidovagnen binder ENDAST 127.0.0.1 (design D1: localhost-only, fail-closed).
set -euo pipefail

PINNED_SHA="75ea1c2"                 # verifierad 2026-09-05 · CI grön (Node 18/20)
REPO="https://github.com/GuyverX2/salesos-grants.git"
INSTALL_DIR="${HOME}/.local/share/salesos-grants"
PORT="${GRANTS_SIDECAR_PORT:-3100}"
UNIT_MODE="${1:-install}"

if [ "$UNIT_MODE" = "--uninstall" ]; then
  systemctl --user stop salesos-grants.service || true
  systemctl --user disable salesos-grants.service || true
  rm -f "${HOME}/.config/systemd/user/salesos-grants.service"
  systemctl --user daemon-reload || true
  rm -rf "$INSTALL_DIR"
  echo "✅ Sidovagnen avinstallerad (stoppad + borttagen)."
  exit 0
fi

echo "== 1/5 Kloner $REPO @ $PINNED_SHA =="
rm -rf "$INSTALL_DIR"
git clone -q "$REPO" "$INSTALL_DIR"
git -C "$INSTALL_DIR" checkout -q "$PINNED_SHA"
ACTUAL_SHA="$(git -C "$INSTALL_DIR" rev-parse --short HEAD)"
[ "$ACTUAL_SHA" = "$PINNED_SHA" ] || { echo "FEL: pinnad SHA $PINNED_SHA != klonad $ACTUAL_SHA"; exit 1; }
echo "   Pinning verifierad: $ACTUAL_SHA (anteckna datum+SHA i checklistan §1)"

echo "== 2/5 Bygger =="
cd "$INSTALL_DIR"
npm ci --no-audit --no-fund >/dev/null
npm run build >/dev/null

echo "== 3/5 Röksvar =="
node test/smoke.test.mjs

echo "== 4/5 Installerar systemd user unit (127.0.0.1:$PORT) =="
mkdir -p "${HOME}/.config/systemd/user"
NODE_BIN="$(command -v node)"
cat > "${HOME}/.config/systemd/user/salesos-grants.service" <<UNIT
[Unit]
Description=SalesOS Grants sidecar (@salesos/grants, pinned ${PINNED_SHA})
After=network.target

[Service]
WorkingDirectory=${INSTALL_DIR}
ExecStart=${NODE_BIN} lib/cli.js server --port ${PORT}
Restart=on-failure
RestartSec=3
# Fail-closed per design: localhost-only, ingen exponering
Environment=NODE_ENV=production

[Install]
WantedBy=default.target
UNIT
systemctl --user daemon-reload
systemctl --user enable --now salesos-grants.service

echo "== 5/5 Hälsokontroll =="
for _ in $(seq 1 10); do
  if curl -sf "http://127.0.0.1:${PORT}/health" | grep -q '"ok":true'; then
    echo ""
    echo "✅ Sidovagnen körs på http://127.0.0.1:${PORT} (pin $PINNED_SHA)"
    echo "   Nästa steg enligt salesos-checklistan:"
    echo "   - Anteckna pin $PINNED_SHA + dagens datum i checklistan §1"
    echo "   - Aktivera entitlement 'grants' per tenant (SEPARAT operatörsbeslut)"
    exit 0
  fi
  sleep 1
done
echo "FEL: /health svarade inte inom 10 s — kolla: journalctl --user -u salesos-grants.service"
exit 1
