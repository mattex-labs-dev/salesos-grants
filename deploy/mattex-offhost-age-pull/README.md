# Staged MATTEX encrypted off-host timer cutover (Issue #6)

Status: **STAGE ONLY — DO NOT ENABLE BEFORE GATES PASS**.

## Purpose

Provides the source-controlled systemd `--user` units on MATTEX to replace the
failing legacy `grants-hel1-offhost-backup.{service,timer}` once the operator gates in
[`../../docs/ops/GRANTS-ENCRYPTED-OFFHOST-20261106.md`](../../docs/ops/GRANTS-ENCRYPTED-OFFHOST-20261106.md)
are satisfied.

Key safety properties (covering Issue `#6` gates 1–4):
- **Separate destination & unit names:** `grants-hel1-age-offhost.{service,timer}` writes
  exclusively to `/home/guyverx/backups/hel1/grants-encrypted`, so legacy and encrypted
  writers never touch the same directory or filename.
- **Zero shell interpolation:** executes `/usr/bin/python3 -B .../scripts/ops/pull-grants-age-offhost.py`
  directly (`UMask=0077`, `NoNewPrivileges=yes`, `PrivateTmp=yes`).
- **On-failure alerting:** both `pull-grants-age-offhost.py` (`GRANTS_OFFHOST_ALERT_COMMAND`,
  shell-free `shlex.split` → `alert-sink.cjs`) and systemd `OnFailure=grants-hel1-age-offhost-alert@%n.service`
  deliver structured alert events (`offhost_backup_failed`, `offhost_backup_stale`, `unit_failed`).
- **Local freshness & fail-closed retention:** `grants-hel1-age-offhost-freshness.{service,timer}`
  verifies a fresh `0600` `age` archive within 30 hours; `--retain-keep N` (minimum `7`,
  dry-run unless `--apply-retention`) prunes old verified copies safely.
- **Ciphertext-only:** holds no `age` private key and logs `restore=unproven` on transfer.

## Rollbackable cutover sequence (operator on MATTEX, after gates 1–3)

```bash
# 1. Configure alert sink (mode 0600)
install -d -m 0700 ~/.config/salesos-grants
install -m 0600 deploy/mattex-offhost-age-pull/offhost.env.example \
  ~/.config/salesos-grants/offhost.env

# 2. Install without enabling, and run one supervised pull + freshness check
install -m 0644 deploy/mattex-offhost-age-pull/*.service deploy/mattex-offhost-age-pull/*.timer \
  ~/.config/systemd/user/
systemctl --user daemon-reload
systemctl --user start --wait grants-hel1-age-offhost.service
systemctl --user start --wait grants-hel1-age-offhost-freshness.service

# 3. Cut over from legacy timer only after step 2 reports GRANTS_ENCRYPTED_OFFHOST_TRANSFER_VERIFIED
systemctl --user disable --now grants-hel1-offhost-backup.timer
systemctl --user enable --now grants-hel1-age-offhost.timer grants-hel1-age-offhost-freshness.timer
```

## Rollback

```bash
systemctl --user disable --now grants-hel1-age-offhost.timer grants-hel1-age-offhost-freshness.timer
# Re-enable previous timer only if deliberately rolling back:
systemctl --user enable --now grants-hel1-offhost-backup.timer
```
