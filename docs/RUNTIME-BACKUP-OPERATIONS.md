# Grants runtime backup operations — runbook

> **Documentation status:** UP TO DATE — created 2026-10-29 (audit `G-T04`–`G-T07`).
> **Scope:** the *operated* backup path for the standalone `salesos-grants` sidecar.
> **Companion:** [`RUNTIME-RECOVERY.md`](RUNTIME-RECOVERY.md) documents the encryption primitive and its limits; this file documents the scheduled procedure built on top of it.

## 1. Why this exists

The 2026-10-23 incident (issue #6) was not a cryptography failure. It was an **operational** one:

| What happened | Why it was invisible |
|---|---|
| The off-host timer built a remote `find -printf` command through a shell layer, so two adjacent filenames were concatenated into one path (`…tar.gzgrants-runtime-…tar.gz`). The following SHA-256 step had no valid file and the unit exited 1. | Nothing alerted. |
| Earlier runs reported `OFF_HOST_BACKUP_PASS` for a **118-byte archive containing only the `runtime/` directory and zero state files**. | "Archive exists" was treated as "backup succeeded". |
| The whole runtime tarred as plaintext, outside the product's authenticated encrypted format. | No manifest, no record counts, no size expectation. |

Three defects, three fixes:

1. **Enumeration** → `scripts/ops/remote-enumeration.cjs` (NUL-delimited, per-name validation, fail closed).
2. **Format** → `scripts/ops/backup-run.cjs` uses `scripts/runtime-snapshot.cjs` (AES-256-GCM), never a plaintext tar.
3. **Silence** → every failure path emits a structured `ALERT` event, and `scripts/ops/freshness-check.cjs` asserts backup *age*, not just existence.

## 2. The four scripts

| Script | Job | Exit codes |
|---|---|---|
| `scripts/ops/backup-run.cjs` | Create **and immediately verify** one encrypted snapshot; append a manifest entry; alert on failure | 0 pass · 1 fail · 2 usage |
| `scripts/ops/verify-remote.cjs` | Prove a remote archive list is authentic, unaltered and populated | 0 pass · 1 fail · 2 usage |
| `scripts/ops/freshness-check.cjs` | Fail when the newest backup is too old, missing, corrupt or future-dated | 0 fresh · 1 stale · 2 usage |
| `scripts/ops/restore-drill.cjs` | Prove populated-state restore end-to-end, locally, with negative controls | 0 pass · 1 fail · 2 usage |
| `scripts/ops/backup-retention.cjs` | Apply a retention policy: keep the newest N (and optionally N days), delete the rest, dry-run by default | 0 satisfied · 1 anomaly reported · 2 usage |
| `scripts/check-package-boundary.mjs` | Assert the published tarball carries no private surface and does carry the entry points | 0 pass · 1 leak · 2 cannot check |
| `scripts/ops/alert-sink.cjs` | The installable sink: validates, **redacts**, appends one JSON line (0600) and optionally forwards at/above a severity | 0 accepted · 1 rejected/undelivered · 2 usage |
| `scripts/ops/host-preflight.cjs` | Assert the host is actually ready (key, dirs, env, units, timers, build) before enabling a timer | 0 no FAIL · 1 FAIL · 2 usage |
| `scripts/ops/escrow-verify.cjs` | Prove one custodian's key copy really opens a real archive, not merely that it exists | 0 opens · 1 does not · 2 usage |
| `scripts/ops/unit-failure-alert.cjs` | Turn a systemd `OnFailure` into one alert event without a shell pipeline | 0 delivered · 1 not delivered · 2 usage |

All four are dependency-free Node CJS files that run against the built `lib/`, so run `npm ci && npm run build` first (or use the Docker image, which already contains `lib/`).

## 3. One-time setup (operator, on the backup host)

```bash
umask 077
install -d -m 0700 /secure/grants-keyring
install -d -m 0700 /secure/grants-snapshots

# 32 binary bytes. Never a passphrase, never in Git, never beside the archives.
openssl rand -out /secure/grants-keyring/snapshot.key 32
chmod 0600 /secure/grants-keyring/snapshot.key
```

The key must be escrowed **separately** (two custodians, offline) — see `G-T10`. The backup runner refuses a key file that looks like the `.env.production.example` placeholder, because that mistake would otherwise produce archives nobody can ever decrypt.

## 3b. Installing it (the part that used to be prose)

The units, the sink and the checks are files in the repository, not snippets to be
retyped:

```text
deploy/systemd/grants-backup.{service,timer}       nightly snapshot
deploy/systemd/grants-freshness.{service,timer}    missing-run detector
deploy/systemd/grants-retention.{service,timer}    weekly prune (dry run by default)
deploy/systemd/grants-alert@.service               OnFailure handler -> sink
deploy/systemd/backup.env.example                  the variables every unit reads
deploy/install-host.sh                             preflight-gated installer
```

```bash
sudo deploy/install-host.sh            # print the plan, change nothing
sudo deploy/install-host.sh --check    # preflight only
sudo deploy/install-host.sh --apply    # create user/dirs, install units (NOT enabled)
sudo deploy/install-host.sh --apply --enable   # only after the key exists and one run passed
```

`--apply` deliberately does **not** enable the timers. On a host with no key, an
enabled timer produces a nightly failure — the appearance of a backup, which is
exactly the condition that hid the 2026-10-23 incident for weeks.

Why the units are written the way they are:

- **No shell.** `ExecStart` execs `node` directly, so the filename-concatenation
  failure cannot recur through a quoting mistake. The single exception (the
  conditional `--apply` in the retention unit) is marked `SHELL-OK` in the file and
  `T-HOST-3` fails if that marker is missing or spreads to other units.
- **No root.** Every job runs as `grants-backup` with `NoNewPrivileges`,
  `ProtectSystem=strict`, an empty `CapabilityBoundingSet` and only the snapshot
  directory writable.
- **The freshness job cannot read the key** — freshness is metadata, and it must
  keep working when the key is the thing that went missing.
- **Every job has `OnFailure=grants-alert@%n.service`**, so a non-zero exit reaches
  the sink instead of sitting in a journal nobody reads.

### What real systemd verification caught

Running `systemd-analyze verify` against the units found a defect that no amount of
careful reading had: **`ReadWritePaths=${GRANTS_SNAPSHOT_DIR}` is silently ignored.**
systemd expands variables in `ExecStart` but *not* in path directives — it logs
`ReadWritePaths= path is not absolute, ignoring:` and carries on. Under
`ProtectSystem=strict` the snapshot directory therefore stays read-only and every
backup would have failed with `EROFS` at 02:30.

The fix is a literal default in each unit plus a generated drop-in when the operator
uses a different directory (`deploy/install-host.sh` writes
`/etc/systemd/system/<unit>.d/10-paths.conf`). Two things now prevent a regression:
`T-HOST-17` runs the real parser over every unit, and `T-HOST-18` fails on any path
directive containing `${`. Preflight `P-15` re-checks the resolved literal on the
installed host, because a unit can be edited after installation.

### The second defect: a destructive flag that depended on undefined behaviour

The retention unit originally wrapped its command in `/bin/sh -c` and made pruning
opt-in with `${GRANTS_RETENTION_APPLY:+--apply}`. That is **POSIX parameter
expansion**; systemd's own parser understands only `$VAR` and `${VAR}`. Whether
`--apply` reached the command therefore depended on behaviour nobody had verified —
on the one command in this repository that deletes customer-recovery material.

There are now **no shells in any unit**. The opt-in is a drop-in that appends the flag
explicitly:

```ini
# /etc/systemd/system/grants-retention.service.d/20-apply.conf
[Service]
ExecStart=
ExecStart=/usr/bin/node scripts/ops/backup-retention.cjs --out-dir $GRANTS_SNAPSHOT_DIR ... --apply
```

`deploy/install-host.sh` writes it only when `GRANTS_RETENTION_APPLY` is set, so the
installed unit is a dry run **by construction**. `T-HOST-3` now permits zero shell
invocations, and `T-HOST-6` fails if `${VAR:` ever reappears in a unit.

### Rehearsing the units, not just reading them

Both defects lived in the gap between "the unit file looks right" and "the unit does
its job". `test/ops-host-install.test.mjs` now closes it:

| Test | What it executes |
|---|---|
| `T-HOST-21` | the backup unit's real `ExecStart` against a staged host → a verified AES-256-GCM archive with populated counts |
| `T-HOST-22` | the freshness unit → `FRESH` on a new snapshot, exit 1 + `backup_missing_or_stale` once the manifest is aged 48 h |
| `T-HOST-23` | the retention unit **as installed** with `--keep 1` → `RETENTION_DRYRUN`, three archives still on disk |
| `T-HOST-24` | an induced failure (key removed) → exit 1 **and** a `backup_failed` record arriving in the real sink |
| `T-HOST-25` | every `$VAR` a unit names is defined in `backup.env.example` |
| `T-HOST-26` | the rehearsal harness itself refuses a POSIX-only expansion |

The expansion follows systemd's rule — word-split first, then expand, so `${VAR}` is
always one argument. What this does **not** prove is the sandbox (`ProtectSystem`,
`NoNewPrivileges`, user separation): there is no systemd bus in CI, so those remain
verified only by the parser and by preflight. That distinction is stated rather than
implied.

`T-HOST-24` is the closest thing to `BL-020`'s "prove one induced failure raises an
alert" that can exist off-host: the wiring is proven, the destination is not.

The units hard-code `/usr/bin/node` for the same reason (no expansion). Preflight
`P-14` fails when that binary is missing, with the fix in the message — otherwise the
first symptom is a timer that starts and immediately fails.

`node scripts/ops/host-preflight.cjs` answers 18 questions, including the ones that
have actually been wrong: is the key 32 raw bytes at mode 0600 (not a placeholder),
does `$GRANTS_ALERT_COMMAND` exist and is it executable, does the unit's node binary
exist, and is the snapshot directory genuinely writable inside the sandbox? `WARN`
does not block installation (`docker` unreachable is a warning here — it blocks the
image build, `BL-019`, not backups); `FAIL` does.

## 3c. Escrow that is proven, not asserted

`G-T10` asks for the key to be escrowed with two custodians. A copy existing is not
escrow; a copy that **opens an archive produced by the primary key** is:

```bash
node scripts/ops/escrow-verify.cjs \
  --custodian alice \
  --key-file /mnt/escrow-alice/snapshot.key \
  --archive  /secure/grants-snapshots/grants-runtime-<stamp>.enc.json \
  --out-dir  /secure/grants-snapshots
# → ESCROW_VERIFY_PASS custodian=alice archive=... records={...}
```

It refuses a key that is not 32 bytes, a key that does not decrypt (a real failure,
not a warning), an archive that is absent from the manifest, and an archive whose
bytes no longer match the manifest's SHA-256. A group-readable custodian copy is
reported as `ESCROW_WARN` and then verified through a private temporary copy: the
mount's umask is a finding, not a recoverability problem, and failing the ceremony
for it would train the operator to skip the ceremony.

Run it once per custodian, before enabling writes, and again after any key rotation.

## 4. Scheduled backup

`/etc/systemd/system/grants-backup.service`:

```ini
[Unit]
Description=salesos-grants encrypted runtime snapshot
After=docker.service

[Service]
Type=oneshot
User=grants-backup
Group=grants-backup
WorkingDirectory=/opt/salesos-grants
# The runtime volume must be readable at its real path, or point --runtime-dir at
# a read-only bind mount. The snapshot script refuses locks and in-flight writes.
ExecStart=/usr/bin/node scripts/ops/backup-run.cjs \
  --runtime-dir /var/lib/salesos-grants/runtime \
  --key-file /secure/grants-keyring/snapshot.key \
  --out-dir /secure/grants-snapshots \
  --label scheduled \
  --alert-command '/usr/local/bin/grants-alert'
```

`/etc/systemd/system/grants-backup.timer`:

```ini
[Unit]
Description=Daily salesos-grants backup

[Timer]
OnCalendar=*-*-* 02:30:00
RandomizedDelaySec=300
Persistent=true

[Install]
WantedBy=timers.target
```

`Persistent=true` matters: a missed run after downtime must still happen.

**Do not** recover the old timer's behaviour by wrapping these commands in an inline SSH/`find` pipeline. If the archive must live on another host, copy the finished archive with a transport that preserves the name exactly (`rsync --protect-args`, or `scp` with a literal path), then run `verify-remote.cjs` there.

## 5. Alerting

The runner emits one JSON object per event to **stderr always** (so `journalctl` shows it even with no sink configured) and additionally to `--alert-command`, which receives the JSON on stdin.

| Event | Severity | Meaning |
|---|---|---|
| `backup_failed` | critical | No usable snapshot was produced tonight. |
| `backup_verification_failed` | critical | An archive exists but did not authenticate or match the manifest. |
| `backup_missing_or_stale` | critical | No run, no manifest, corrupt manifest or age beyond the limit. |
| `backup_record_count_collapsed` | critical | A previously populated runtime backed up as **zero** records. |

The shipped sink is `scripts/ops/alert-sink.cjs`. Install it as
`/usr/local/bin/grants-alert` (that path is what `backup.env` points at):

```bash
install -m 0755 scripts/ops/alert-sink.cjs /usr/local/bin/grants-alert
# ...but it needs node, so in practice wrap it:
cat > /usr/local/bin/grants-alert <<'EOS'
#!/bin/sh
exec /usr/bin/node /opt/salesos-grants/scripts/ops/alert-sink.cjs \
  --jsonl /var/log/grants-alerts.jsonl \
  --forward-command '/usr/bin/logger -t grants-alert -p user.crit' \
  --min-severity critical
EOS
chmod 0755 /usr/local/bin/grants-alert
```

It does four things the two-line version did not:

1. **Validates** the event. A malformed alert is a failure of the alerting path and
   exits `1` — it is never dropped quietly.
2. **Redacts** secret-looking values (passphrase, token, apiKey, …) recursively
   before the event is written or forwarded. Alerts leave the host; a key *path* is
   fine, a key *value* is not.
3. **Appends** to a 0600 JSONL file and never truncates, so a sink restart cannot
   destroy the history that explains an outage.
4. **Forwards** at or above `--min-severity`; a forwarding failure is reported
   (exit 1) but never loses the local record.

An unknown `event` name is recorded with `"known": false` and noted on stderr rather
than rejected: under-alerting is the failure mode this whole section exists to
prevent.

## 5b. Retention

Snapshots accumulate; a full disk stops backups, and a stopped backup is invisible
without §6. Policy is applied, never hand-run with `rm`:

```bash
# Preview first — this is the default and deletes nothing.
node scripts/ops/backup-retention.cjs --out-dir /secure/grants-snapshots --keep 30

# Then apply. --keep-days also protects anything younger than the age floor.
node scripts/ops/backup-retention.cjs \
  --out-dir /secure/grants-snapshots \
  --keep 30 --keep-days 14 --apply \
  --alert-command '/usr/local/bin/grants-alert'
```

What it refuses to delete, in order of precedence:

1. **The newest snapshot, always** — `--keep 0` is rejected outright.
2. **Anything whose bytes no longer match the manifest** (SHA-256 or size). A
   mismatch is evidence of tampering or corruption, and pruning evidence is how an
   incident becomes unexplainable. It is reported as a critical anomaly and the
   command exits `1`.
3. **Anything that is not a regular file**, and any `.grants-snapshot-partial-*`
   leftover (that is an operator decision after confirming no writer is active).
4. **Unmanaged `.enc.json` files**, unless `--prune-orphans` is passed.

It also refuses to run at all against a directory with no `manifest.json`, or with
a corrupt one: retention on unreadable evidence is guessing.

## 6. Freshness check (the missing-run detector)

The backup timer must be paired with a check that fails when it *stops*:

```ini
# grants-freshness.timer — runs 6 h after the backup window
OnCalendar=*-*-* 08:30:00
ExecStart=/usr/bin/node scripts/ops/freshness-check.cjs \
  --out-dir /secure/grants-snapshots \
  --max-age-hours 26 \
  --alert-command '/usr/local/bin/grants-alert'
```

`26` allows a nightly backup plus a delayed/missed window. Tighten it once the schedule is proven stable.

## 7. Verification of copied archives

Wherever the off-host copy lands:

```bash
# Enumerate with -print0. Never newline-split a filename list.
find /backup/grants -maxdepth 1 -name '*.enc.json' -print0 > /tmp/grants-list.nul

node scripts/ops/verify-remote.cjs \
  --list-nul /tmp/grants-list.nul \
  --out-dir /backup/grants \
  --key-file /secure/grants-keyring/snapshot.key \
  --expect-min-records 1 \
  --alert-command '/usr/local/bin/grants-alert'
```

A pass means: every name is a single valid archive name, every archive has a manifest entry, the size and SHA-256 match the bytes on disk, the AES-GCM tag authenticates, and the payload holds at least one record. Any deviation fails the whole run.

## 8. Restore procedure

Restores are always into a **new** directory; live state is never replaced in place.

```bash
# 1. Prove the archive first
node scripts/runtime-snapshot.cjs verify \
  --file /backup/grants/grants-runtime-<stamp>.enc.json \
  --key-file /secure/grants-keyring/snapshot.key

# 2. Restore beside, never over
node scripts/runtime-snapshot.cjs restore \
  --file /backup/grants/grants-runtime-<stamp>.enc.json \
  --key-file /secure/grants-keyring/snapshot.key \
  --destination /var/lib/salesos-grants/runtime-restored-<date>

# 3. Compare counts against the manifest entry for that file, then switch over
#    by pointing the service at the restored directory during a maintenance window.
```

## 9. Drill (run before enabling writes, and quarterly after)

```bash
node scripts/ops/restore-drill.cjs
# → DRILL_PASS lines for 15 checks + RESTORE_DRILL_PASS {...counts...}
```

The drill is self-contained: it builds a populated synthetic runtime, snapshots it, verifies, restores into a new directory, compares all four record counts and the restored bytes, and then **proves the negative controls work** — tampered ciphertext rejected, wrong key rejected, a dropped record *detected*, plaintext absent from the archive, empty runtime refused without `--allow-empty`, and no overwrite of an existing destination.

Keep the `RESTORE_DRILL_PASS` line as release evidence.

## 10. What this still does NOT do

Unchanged from `RUNTIME-RECOVERY.md`, restated so nobody assumes otherwise:

- **No scheduling or rotation** — the operator owns the timer and the key ceremony. (Retention *is* implemented: `scripts/ops/backup-retention.cjs`, §5b.)
- **No off-host replication** — copying is a separate, verified step (§7).
- **No key escrow** — `G-T10`, mandatory before real customer data.
- **No write barrier** — the snapshot refuses an active lock but does not quiesce concurrent writers.
- **No restore automation** — cutover to a restored directory is a manual, approved operation.

Enabling `SALESOS_GRANTS_RUNTIME_WRITES_ENABLED=1` still requires the release gates in [`../reports/ecosystem-audit-2026-10-29/release-readiness-matrix.md`](../reports/ecosystem-audit-2026-10-29/release-readiness-matrix.md) to be satisfied with evidence.
