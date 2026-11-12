# Staged MATTEX encrypted off-host timer cutover (Issue #6)

Status: **STAGE ONLY — DO NOT ENABLE BEFORE GATES PASS**.

## Purpose

Provides the source-controlled systemd `--user` unit pair on MATTEX to replace the
failing legacy `grants-hel1-offhost-backup.{service,timer}` once the operator gates in
[`../../docs/ops/GRANTS-ENCRYPTED-OFFHOST-20261106.md`](../../docs/ops/GRANTS-ENCRYPTED-OFFHOST-20261106.md)
are satisfied.

Key safety properties:
- Separate unit name (`grants-hel1-age-offhost`) and separate destination directory
  (`/home/guyverx/backups/hel1/grants-encrypted`), so legacy and encrypted writers
  never touch the same directory or filename.
- Executes `/usr/bin/python3 -B .../scripts/ops/pull-grants-age-offhost.py` directly
  with zero shell interpolation (`UMask=0077`, `NoNewPrivileges=yes`, `PrivateTmp=yes`).
- Ciphertext-only: holds no `age` private key and logs `restore=unproven` on transfer.

## Rollbackable cutover sequence (operator on MATTEX, after gates 1–3)

```bash
# 1. Verify unit syntax before touching the active timer
systemd-analyze --user verify \
  deploy/mattex-offhost-age-pull/grants-hel1-age-offhost.service \
  deploy/mattex-offhost-age-pull/grants-hel1-age-offhost.timer

# 2. Install without enabling, and run one supervised pull
install -m 0644 deploy/mattex-offhost-age-pull/grants-hel1-age-offhost.{service,timer} \
  ~/.config/systemd/user/
systemctl --user daemon-reload
systemctl --user start --wait grants-hel1-age-offhost.service
journalctl --user -u grants-hel1-age-offhost.service -n 5 --no-pager

# 3. Cut over from legacy timer only after step 2 reports GRANTS_ENCRYPTED_OFFHOST_TRANSFER_VERIFIED
systemctl --user disable --now grants-hel1-offhost-backup.timer
systemctl --user enable --now grants-hel1-age-offhost.timer
```

## Rollback

```bash
systemctl --user disable --now grants-hel1-age-offhost.timer
# Re-enable previous timer only if deliberately rolling back:
systemctl --user enable --now grants-hel1-offhost-backup.timer
```
