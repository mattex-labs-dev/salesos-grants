# Standalone Grants runtime recovery (offline only)

This workflow captures the **JSON runtime** without enabling Grants runtime writes, a SalesOS host adapter, tenant permissions, or dispatch.

## Scope and safety

- This snapshot is **plaintext customer data** (companies, applications, webhooks and dispatch deduplication records). It is **not encrypted** by this utility. Use an operator-controlled encrypted volume/offsite backup mechanism; do not place snapshots in Git, CI artifacts or untrusted cloud shares.
- Backup output and runtime/source directories must be pre-existing, owned by the operator and mode **0700**. Snapshot files are created as **0600** and never overwrite existing files.
- A snapshot validates schema and SHA-256; it also checks the local state lock and repeats file reads before writing. This is a consistency check, **not an atomic global service freeze**. For active writers, use an approved application write-quiesce/snapshot boundary or filesystem snapshot. Do **not** assume this command alone provides a transactional backup during concurrent updates.
- A missing primary with existing `state.json.bak`, invalid/corrupt runtime, lock, symlink or insecure permissions is a hard failure. Empty runtime requires `--allow-empty` at every step. Never silently treat missing customer state as empty.
- Restore is deliberately restricted to a **new destination**, not an existing runtime directory. No automated production restore, no service restart, no permission broadening.

## Local examples

After `npm ci && npm run build`:

```bash
install -d -m 0700 "$HOME/grants-snapshots"
node scripts/runtime-snapshot.cjs create \
  --runtime-dir /var/lib/salesos-grants/runtime \
  --file "$HOME/grants-snapshots/runtime-20261022.json"
node scripts/runtime-snapshot.cjs verify \
  --file "$HOME/grants-snapshots/runtime-20261022.json"
node scripts/runtime-snapshot.cjs restore \
  --file "$HOME/grants-snapshots/runtime-20261022.json" \
  --destination "$HOME/grants-snapshots/restore-test"
```

When the runtime is genuinely empty, add `--allow-empty` explicitly to all operations. The script prints only record counts and a snapshot checksum, never private customer fields or API keys. Delete a scratch restore with normal operator controls after verifying it, and retain the real snapshot per approved backup policy.

## Test & operating gate

```bash
npm run build
node --test test/runtime-snapshot.test.mjs
npm run ci:local -- --strict-skip
```

Synthetic populated-state coverage includes company, application, webhook and dispatch-log records, and verifies byte-identical restore and restrictive modes. This does not replace tests of a running service, offsite encryption/key recovery, scheduled retention, full product images/static catalog, or cross-service disaster recovery.

**Production activation gate:** Do not enable `runtimeWrites`, `hostAdapter`, `liveDispatch` or SalesOS tenant Grants entitlements until a separate approved retained and encrypted backup with audited offsite recovery is demonstrated, including external keys and an explicit rollback plan.
