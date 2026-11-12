# Grants encrypted off-host replication – staged remediation (2026-11-06)

Status: **CODE CANDIDATE ONLY / NOT INSTALLED / PRODUCTION RECOVERY NO-GO**. Relates to [Grants #6](https://github.com/mattex-labs-dev/salesos-grants/issues/6).

## Verified discrepancy

- MATTEX `grants-hel1-offhost-backup.timer` is active, but the service failed on 2026-11-06 05:31:58 CET with exit 1 (`GRANTS_OFFHOST_BACKUP_FAIL reason=ValueError`).
- Its deployed helper pulls legacy `/opt/salesos/backups/grants-runtime/grants-runtime-*.tar.gz`. The latest legacy tar is **118 bytes**, contains exactly one directory member and no `runtime/state.json`. The fail-closed populated-state check is working and must not be disabled.
- The active HEL1 Grants service uses `WorkingDirectory=/opt/grants/current` with a dedicated writable `/var/lib/salesos-grants` (contains `runtime/state.json` and `runtime/state.json.bak`, contents never read in this investigation).
- HEL1 `salesos-grants-backup.service` completed successfully at 2026-11-06 04:31:14 UTC. Its current backup program archives **/var/lib/salesos-grants/runtime** to the separate encrypted `/opt/salesos/backups/grants-encrypted/grants-runtime-YYYYMMDDTHHMMSSZ.tar.gz.age`, using age encryption and an adjacent SHA-256 sidecar.
- Latest encrypted file `grants-runtime-20261106T043114Z.tar.gz.age` is approximately 1.3 KiB. The HEL1 read-only `sha256sum --check` verified the matching sidecar as **OK**. This proves source-side byte integrity, **not** independent decryption, presence of meaningful application records or off-host recovery.
- The old MATTEX timer is not connected to the source of actual encrypted archives. The failure should not be repaired by accepting empty plaintext tarballs.

## Staged source-controlled replacement

`scripts/ops/pull-grants-age-offhost.py` is a **candidate** replacement for the old off-host transport. It is not wired into any cron, systemd timer, CI deployment or HEL1 runtime. It intentionally does not decrypt or hold private keys. It uses the existing approved `salesos-hel1` SSH alias, `sudo -n` **read-only** remote operations and the existing age sidecar; strict timestamp-named filenames and freshness, source SHA-256, destination size/hash and age-file header checks, exclusive no-overwrite publication, `0700` destination directory and `0600` archive mode.

Codex review found a P2 source-race disk-exhaustion risk in the initial code: a growing source could be streamed to the temporary destination before the post-transfer size check. The revised implementation reads through a bounded SSH stdout pipe, accepts at most the already verified remote size, aborts and reaps the transfer process on byte overflow or deadline, and removes any partial file. Two additional subprocess-based tests verify rejection of a 1,220,000-byte stream advertised as 122 bytes and acceptance of an exact-sized 122-byte stream.

It reports `encrypted=yes restore=unproven` even on successful transfer. A locally verified digest **must never** be described as proven recovery. It refuses stale/malformed names, mismatched sidecars, an existing corrupted copy, symlink destinations and unencrypted payloads.

## Offline populated age restore drill (test fixture only)

Run `python3 -B -m unittest discover -s test -p test_grants_age_restore_integration.py -v` on Linux with `age` and `ssh-keygen`. The test generates a disposable SSH identity under a private temporary directory, constructs a populated Grants version-1 state fixture, encrypts a real `.tar.gz.age` archive, exercises the existing bounded off-host transfer through a mocked read-only remote, decrypts the copy, and compares state bytes and all four record counts. Separate negative controls reject a wrong identity and ciphertext tampering. Test identity and fixture are destroyed on exit and are never checked into Git.

If a host lacks either tool, the tests are **skipped**, not proven; confirm two executed PASS results in release evidence. This tests the `age` backup transport and archive restore structure, **not** the actual HEL1 archive, independently escrowed production identity, or live data consistency. The Grants AES-256-GCM `runtime-snapshot.cjs` format is a separate format and is not interchangeable with the HEL1 `age` tarball.

## Verification and rollout gates

1. Run synthetic isolated tests on MATTEX and ZBOOK. Tests cannot use HEL1 or actual customer data. Validate malformed filename/concatenation, freshness, mismatch, symlink, no-overwrite, non-age payload and successful synthetic copy.
2. Independently review the script for shell argument handling, untrusted archives, strict source restrictions, output redaction, TOCTOU, existing-file safety and dependency-free deployment.
3. Confirm **documented, separately escrowed age identity** by proving a **populated** archive can be decrypted and restored on an isolated machine; verify the actual Grants application state schema, hash, database references and credentials remain protected. Do **not** copy the age private key into the running timer or its logs.
4. Decide a separately approved off-host destination, key management, retention, evidence freshness and on-failure alerting. Only after the above tests pass, prepare an explicit rollbackable update of MATTEX's user timer from the legacy helper to the reviewed source-controlled replacement. Do not run both writers into the same final filename.
5. Post-migration, verify two real scheduled successful encrypted copies and an independently checked restore before closing #6. Until then, mark recovery **NO-GO**.

## No changes to production

No HEL1 service, filesystem content, Vault, production key, Grants state, MATTEX timer, SSH alias or active deployment was modified. Source evidence was obtained through read-only systemd metadata, archive listing and SHA-256 verification only.

Independent Codex read-only re-review (2026-11-06) found an additional P2: a pre-existing age ciphertext file with matching size/hash could be accepted despite a world-readable mode. The transfer now rejects archives if any group/other permission bit is set, including the existing-copy verification path. The negative test uses a matching authentic expected ciphertext digest and mode 0644, checks explicit refusal, and verifies that the file was not overwritten or silently chmod-ed.

Independent Arena security review & hardening (2026-11-12, fulfilling gate #2 above) addressed two remaining defence-in-depth gaps and staged the rollbackable MATTEX timer templates:
- Control-command SSH reads (`ls`, sidecar `cat`, `sha256sum`, `stat`) now run through the same bounded selector reader (`MAX_CONTROL_BYTES = 1 MiB`) rather than unbounded `subprocess.run(..., stdout=PIPE)`, and `remote()` passes `--` after `sudo -n`.
- `pull()` checks every ancestor component of `destination` for symlinks before `mkdir`, opens `destination` with `O_RDONLY | O_DIRECTORY | O_NOFOLLOW`, and verifies `0700` mode via `os.fstat(dir_fd)` on the opened descriptor.
- Staged MATTEX user-unit templates live in `deploy/mattex-offhost-age-pull/` (`grants-hel1-age-offhost.{service,timer}`, `grants-hel1-age-offhost-freshness.{service,timer}`, `grants-hel1-age-offhost-alert@.service`, `offhost.env.example`, and rollbackable cutover `README.md`), writing exclusively to `/home/guyverx/backups/hel1/grants-encrypted` so legacy and encrypted writers never share a path. Not enabled until gates #3–#5 pass.
- Code support for gate #4 (alerting, local freshness check, and fail-closed retention) is built into `scripts/ops/pull-grants-age-offhost.py`: `--alert-command` / `GRANTS_OFFHOST_ALERT_COMMAND` delivers redacted `offhost_backup_failed` / `offhost_backup_stale` JSON events via `shlex.split` (`shell=False`) to `scripts/ops/alert-sink.cjs` (backed up by `OnFailure=grants-hel1-age-offhost-alert@%n.service`), `--check-local-freshness --max-age-hours 30` verifies `0700`/`0600` local `age` archives (`restore=unproven`), and `--retain-keep N` (`N >= 7`, dry-run unless `--apply-retention`) safely prunes old verified archives.
