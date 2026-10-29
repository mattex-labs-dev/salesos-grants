# Grants runtime recovery — authenticated encrypted offline snapshots

The `runtime-snapshot.cjs` utility captures Grants' JSON customer/application state. It runs **offline** and never enables service runtime writes, dispatch, or the optional SalesOS host adapter.

## Security properties

- Snapshot payloads use **AES-256-GCM** with a unique 96-bit nonce, authenticated encryption tag and a 32-byte random binary key supplied through a **separate key file**. The snapshot envelope contains no plaintext customer/application/webhook contents or record counts. No keys or customer data are printed to stdout.
- The key must be a regular file, exactly **32 binary bytes**, mode **0600**, located in an existing **0700 directory**. A symlink, missing, truncated, readable-by-group/others or wrong key is rejected. Do not put the key beside exported backups or in Git; secure offsite key escrow with separate access controls is mandatory before production adoption.
- Runtime state and backup files must be regular 0600 files in a private 0700 directory. The command refuses an active runtime lock, invalid source data, missing primary with a backup, unexpected symlinks and source changes detected during snapshot acquisition. A missing/empty runtime requires explicit `--allow-empty` for create, verify and restore.
- Output creates a new **0600** encrypted file only, never overwriting a pre-existing snapshot. Restore occurs only into a **new** 0700 directory, with 0600 recovered state files; live state is never replaced in place.
- Snapshot integrity checks include authenticated decryption, the product schema loader, saved checksums and all four record counts. These protect against accidental corruption or unauthorized ciphertext modification with an uncompromised key.

## Offline example

On the authorized machine, after `npm ci && npm run build`, create a dedicated protected key and snapshot location. **Do not** generate or store these secrets in this repository.

```bash
umask 077
install -d -m 0700 /secure/grants-keyring /secure/grants-snapshots
openssl rand -out /secure/grants-keyring/snapshot.key 32
chmod 0600 /secure/grants-keyring/snapshot.key

node scripts/runtime-snapshot.cjs create \
  --runtime-dir /var/lib/salesos-grants/runtime \
  --key-file /secure/grants-keyring/snapshot.key \
  --file /secure/grants-snapshots/runtime-20261022.enc.json

node scripts/runtime-snapshot.cjs verify \
  --file /secure/grants-snapshots/runtime-20261022.enc.json \
  --key-file /secure/grants-keyring/snapshot.key

node scripts/runtime-snapshot.cjs restore \
  --file /secure/grants-snapshots/runtime-20261022.enc.json \
  --key-file /secure/grants-keyring/snapshot.key \
  --destination /secure/grants-restore-test
```

For the **currently empty** runtime only, add `--allow-empty` to every command. This flag must not be used to silently substitute an empty runtime when populated customer data is expected.

## Limitations and release gates

The tool is a **local encrypt/verify/restore primitive, not an operational backup service**. Even though it detects the product lock and performs read-after-validation, it does **not** atomically quiesce all concurrent writers, encrypt data in existing live `state.json` or guarantee a durable external backup. It also does not schedule retention, send backups offsite, protect against key loss, provide key rotation or automatically restart the service. Do not use it as a live, transactional snapshot under active writes without an approved write barrier.

Run `node --test test/runtime-snapshot.test.mjs` and `bash scripts/ci-local.sh --strict-skip` before a source merge. The synthetic tests verify populated company/application/webhook/dispatch recovery, AES authentication against tampering/wrong keys, permissions and fail-closed behavior.

**Production approval still required:** configure a restricted key management system and off-host encrypted retention, a consistent snapshot/write-quiesce boundary, restore/retention monitoring, populated-state drill and scoped operational authorization before enabling `runtimeWrites`, `hostAdapter` or `liveDispatch`. No production credentials, data, secrets or services are affected by this source change.


## Operated backup path (2026-10-29)

The scheduled procedure built on this primitive — the repaired enumeration, the
manifest, the freshness check, the alert events and the restore drill — is
documented in [`RUNTIME-BACKUP-OPERATIONS.md`](RUNTIME-BACKUP-OPERATIONS.md).
That runbook is the operational entry point; this file remains the authority on
the encryption format and its limits.

## Atomic durable publication of the backup file

Snapshot creation now writes a private 0600 temporary file in the destination directory, flushes the full ciphertext with fsync, publishes the completed snapshot using a no-clobber hardlink and synchronizes the parent directory. The final filename is never written incrementally, and an existing filename or symlink is never replaced. The local test checks parseable/valid ciphertext, repeat-write rejection and cleanup of temporary files.

If a machine crashes before the hardlink step, an incomplete private .grants-snapshot-partial-* file may remain; never restore from it. Remove leftovers only after verifying no active writer is running. The final named snapshot still requires operator-managed off-host encrypted retention, separately recoverable key escrow, rotation, retention alerts and a consistent application write barrier before Grants customer data is enabled. This update does not schedule, copy, delete or restore any live data.

## Legacy off-host archive incident and conservative audit (2026-10-23)

The pre-existing MATTEX user timer for Grants runtime archives failed on
2026-10-23. Its legacy SSH find argument handling concatenated adjacent
filenames; the resulting SHA-256 verification command had no valid file.
Earlier timer output claimed success for a 118-byte archive containing
only the empty runtime directory. That is not evidence of populated
application state recovery. The current runtime may be intentionally
empty, and this finding does not establish data loss.

A **source-only read-only** audit helper is now provided:
scripts/ops/audit-grants-runtime-archive.py. It examines archive metadata
without extracting files, reading customer state contents or touching the
live runtime. It rejects path traversal, links, unsafe entry types,
duplicate entries and unreasonable sizes. Even if a tar contains an
expected state.json file, it returns an explicitly insufficient result,
because metadata alone does not prove an authenticated, successful restore.

The helper's parse_archive_listing() accepts **only exact NUL-separated,
NUL-terminated, strictly allowlisted archive filenames**. Remote
enumeration tools should use binary NUL records, not shell-separated
filenames or SSH argument fragments. Unit tests reproduce the previously
concatenated filename failure and ensure it is rejected.

For a read-only audit of an already copied legacy archive on MATTEX:

    python3 scripts/ops/audit-grants-runtime-archive.py PATH_TO_LEGACY_ARCHIVE

Expected results are
EMPTY_OR_NONSTATE_ARCHIVE_NOT_RESTORABLE_AS_POPULATED_STATE
or STATE_FILE_PRESENT_CONTENT_UNVERIFIED. Both intentionally return a
non-zero exit code. An unsafe/unreadable file is BLOCKED. Neither result
authorizes a backup GO decision. Run regression tests via:

    python3 -B -m unittest discover -s test -p test_grants_offhost_archive_audit.py

Existing automated timer code has NOT been modified or restarted by this
source change. Before operator-approved timer changes, migrate to the
authenticated encrypted snapshot mechanism documented above; prove
consistent live write-quiesce, separate key recovery, off-host retention
and a scratch restore with populated synthetic data. Track operator
actions in the existing Grants off-host backup incident.
