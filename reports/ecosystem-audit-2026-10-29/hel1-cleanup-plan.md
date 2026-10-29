# HEL1 CLEANUP PLAN — safe, impact-assessed, **NOT EXECUTED**

> **Nothing was deleted, stopped, modified or restarted.** This session has no connection to HEL1 (`BLOCKED`). The plan below is prepared for an agent or human with access, and every step requires human approval because HEL1 hosts production-family services.

## 1. Evidence base

Only two sources describe HEL1, both `REPORTED` by earlier sessions inside issue bodies:

- **Issue #3 (2026-10-22, read-only):** `salesos-grants` deployed standalone at commit `036376e3…`; `/health` = 22 grants, 0 companies, 0 applications; all capabilities false; `/var/lib/salesos-grants/runtime/` exists with **0 files**; all four `data/grants/*.json` match the pinned repo by SHA-256; a 2026-10-21 tar of 118 bytes containing only `runtime/`.
- **Issue #6 (2026-10-23):** timer `grants-hel1-offhost-backup.timer` **failed** (`ExecMainStatus=1`); remote filename enumeration concatenated two paths (`...tar.gzgrants-runtime-...tar.gz`); three archives (2026-10-21/-22/-23) each **118 bytes**.

Anything else about HEL1 (proxy, PostgreSQL, Redis, Keycloak, OpenClaw gateway, other SalesOS deployments) is **UNVERIFIED** from this session.

## 2. Known cleanup candidates (impact-assessed)

| # | Item | Evidence | Impact of removal | Risk | Backup required | Rollback | Approval |
|---|---|---|---|---|---|---|---|
| C1 | Three 118-byte tar archives (2026-10-21/-22/-23) | #6, verified sizes | Frees ~354 bytes — **negligible storage** | **HIGH if deleted carelessly**: they are the only (if useless) record of the 2026-10-21..23 backup window. They are also *evidence* for the open incident. | **Yes** — copy to an incident-evidence directory first | Restore from evidence copy | Human |
| C2 | Broken timer `grants-hel1-offhost-backup.timer` | #6 `ExecMainStatus=1` | Stops a unit that produces false-green output. **Positive impact**: removes the signal that has been masking the missing backup. | MEDIUM — a stopped timer means no backup at all; only acceptable if it is replaced *and* alerting is live first | N/A (config is in Git/source-controlled per #6 item 1) | `systemctl --user enable --now` | Human |
| C3 | Orphaned `.grants-snapshot-partial-*` files | `docs/RUNTIME-RECOVERY.md` (crash before hardlink leaves these) | Frees trivial space; removes restore-footguns | LOW — but must verify no writer is active first | No (never restore from these by definition) | None needed | Human |
| C4 | Empty/duplicate Grants runtime directories | #3 says runtime exists with 0 files | None; do **not** delete — the volume is the mount point | HIGH if removed: the app may fail to initialise or lose its path | Yes (dir skeleton) | Recreate `0700` dir | Human |
| C5 | Stale deployed Grants revision `036376e3…` | #3 | Gates a security/feature delta | LOW (it serves an empty runtime) | Yes (current image digest) | Redeploy previous digest | Human |
| C6 | Unknown: abandoned containers, unused volumes, obsolete proxy vhosts, dormant Keycloak clients, other stale deployments | **NO EVIDENCE** | Cannot be assessed | — | — | — | — |

**C6 is deliberately not planned.** Inventing cleanup targets without evidence is how outages happen. It is recorded as `X-06 BLOCKED` with the exact discovery commands.

## 3. Ordering — why this sequence and not another

1. **Do not start with deletion.** The urgent HEL1 defect is *absent recovery*, not excess files. Cleaning up first would make the system tidier and strictly less safe (C2 without C4).
2. **Repair before remove.** Fix the enumeration bug in a source-controlled, tested helper (#6 item 1) → adopt the encrypted snapshot format → prove a populated synthetic restore → install alerting → *then* retire the broken timer (C2).
3. **Evidence before cleanup.** C1 must be copied to an incident-evidence directory before any pruning, because issues #3/#6 are open and depend on it.
4. **One change per window**, each with an explicit rollback command, on a non-production window, with a human watching.

## 4. Pre-flight discovery (read-only, safe to run — for an authorized agent)

```bash
# Containers / images / volumes (read-only)
docker ps -a --format '{{.Names}}\t{{.Image}}\t{{.Status}}'
docker images --digests
docker volume ls
# Grants runtime (metadata only — never print contents)
ls -la /var/lib/salesos-grants/runtime/
stat -c '%a %U:%G %n' /var/lib/salesos-grants /var/lib/salesos-grants/runtime
# Backup timer state and last run
systemctl --user list-timers --all | grep -i grants
systemctl --user status grants-hel1-offhost-backup.timer
journalctl --user -u grants-hel1-offhost-backup.service --since '30 days ago' --no-pager | tail -100
# Archive sizes only
ls -la <archive-dir>/ | awk '{print $5, $9}'
```

**Prohibited in discovery:** `docker system prune`, `docker volume rm`, deleting any path under `/var/lib/salesos-grants`, reading/printing `state.json` contents, printing key files, restarting anything.

## 5. Explicitly out of scope for this session

- No credential rotation.
- No production configuration change.
- No image upgrade.
- No deletion, no `prune`, no `systemctl stop`.
- No changes to other SalesOS-family deployments on HEL1 (403 — cannot even see them).

## 6. Success criteria for the cleanup programme

- A backup that provably runs, is encrypted, replicated off-host, and **alerts when it does not run**.
- A restore of populated synthetic data demonstrated twice, once from the escrowed key.
- Zero 118-byte archives produced by any future run; a size/freshness assertion that fails loudly.
- No orphaned partial snapshot files older than one backup cycle.
- Every deletion traceable to a decided, approved, reversible step.
