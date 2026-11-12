# Host evidence

Files in this directory are how a blocker that needs a host gets **closed by a
artifact instead of by a sentence**. `npm run blockers` reads them; a file that is
missing, empty, or does not contain its marker leaves the blocker open.

The reason for a file path rather than "attach the transcript to the runbook": an
instruction to paste something gets skipped, and a skipped instruction looks
identical to a completed one. A path that a program checks does not.

## The contract

| File | Must contain | Produced by |
|---|---|---|
| `host-restore-drill.txt` | a line starting `RESTORE_DRILL_PASS` | `node scripts/ops/restore-drill.cjs` on the host, with the real key |
| `host-alert-proof.txt` | `{"event":"backup_failed", ... "delivered":true}` (e.g. `ALERT_DELIVERED {...}`) | induced backup failure with `--alert-command` configured so the sink exits `0` and `backup-run.cjs` emits `ALERT_DELIVERED` |
| `host-staging-smoke.txt` | `STAGING_SMOKE_PASS` | `npm run smoke:staging -- --base-url URL` (nine HTTP checks incl. fail-closed `/v1/*`) |
| `escrow-<custodian>.txt` | a line starting `ESCROW_VERIFY_PASS custodian=<custodian>` | `node scripts/ops/escrow-verify.cjs --custodian <name> ...` |
| `escrow-<other-custodian>.txt` | ditto, a **different** custodian | ditto |
| `host-runner-isolation.txt` | a line starting `RUNNER_ISOLATION_PASS` with JSON facts | `node scripts/ops/runner-isolation-check.cjs --expect-user <runner>` (closes `BL-014`; optional `--require-memory-limit --require-pids-limit --require-no-new-privs --require-dropped-caps` for container hardening) |
| `host-rollback.txt` | a line starting `ROLLBACK_REHEARSAL_PASS` | `bash scripts/ops/rehearse-hel1-rollback.sh <prev-tag> <curr-tag>` on HEL1 (read by `npm run release:readiness` for gate `R9`) |

Two escrow files are required on purpose: "escrowed with two custodians" is the
requirement, and one file cannot demonstrate it. The names are yours to choose — they
are discovered, not fixed — but each filename must match the custodian inside it, which
is what makes a copy of one transcript under a second name count once instead of twice.

## What must never be written here

These files are committed. They may contain **paths, counts, timestamps, digests,
exit codes and alert events**. They must never contain:

- the snapshot key, in any encoding, or a passphrase for it;
- API keys, webhook secrets, or `SALESOS_GRANTS_API_KEY`;
- the contents of a restored snapshot beyond record *counts*.

`scripts/lint.mjs` scans every tracked file including this directory for
credential-shaped strings and fails the build, so a mistake here is caught before
it is pushed — but the lint is a backstop, not permission.

## Verifying

```bash
npm run blockers          # every open blocker, its evidence, and the next action
npm run blockers -- --json
```

Most of these files are produced automatically by
`npm run blockers:close -- --host deploy@hel1-01 --install --execute`, which writes a
file only from output it actually captured and writes nothing for a step that failed.
The two escrow files are **consumed** from custodian transcripts, not generated: the
ceremony is the evidence.

The command exits `0` only when every blocker is solved.
