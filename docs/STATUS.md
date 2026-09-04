# STATUS — `salesos-grants`

_Snapshot maintained by OpenClaw at session end and by Arena at each audit. Newest first._

## 2026-09-05 — Arena, governance bootstrap (T-001)

| Item | Value |
|---|---|
| Branch / HEAD audited | `arena/01a06e74-salesos-grants` @ `7141a6e` (= `main`) |
| Build | `npm ci && npm run build` ✅ (Node 22.22.3) |
| Tests | `node test/smoke.test.mjs` ✅ under `TZ=UTC`, `TZ=Europe/Stockholm` · ❌ under `TZ=Pacific/Auckland`, `TZ=Etc/GMT-14` (BL-002) |
| CI | none |
| Open PRs / issues | none |
| Governance | created this session: `AGENTS.md`, `TASKS.md`, `BLOCKERS.md`, `HUMAN-DECISIONS.md`, `docs/STATUS.md`, `docs/ai-development/MULTI_AGENT_WORKFLOW.md`, `.cursor/EXECUTION_STATUS.md`, audit record |
| Tasks | 12 defined · 0 READY · 1 REVIEW (T-001) · 11 BLOCKED |
| Blockers | 9 open (`BLOCKERS.md`) |
| Human decisions pending | HD-000 … HD-008 (`HUMAN-DECISIONS.md`) |

### What flips to READY once the Human answers

| Decision | Unblocks |
|---|---|
| HD-000 (ack) + HD-003 (Node policy) | **T-002** (TZ-safe deadlines + test harness), **T-003** |
| HD-001 | T-008 |
| HD-006 | T-009 |
| T-002 done | T-005 |
| HD-005 + T-005 done | T-006 (Codex), T-007 |

### Product state in one paragraph

Seeded prototype (v0.1.0): 13-grant bilingual catalog, rule engine, urgency, markdown draft
generator; library + HTTP + CLI over one core; zero runtime deps; smoke-tested. Known
correctness defects that reach customers: boolean rules never evaluate (R-1), geography ignored
(R-2), presence-only `exists` rules (R-3), TZ-dependent deadline math (R-10). Known content
issues: Eurostars deadline text (D-1), deadlines only in prose (D-2), customer PII shipped in
package (D-5). Full evidence: `docs/ai-development/audits/2026-09-05-arena-audit-01.md`.

### Next session (OpenClaw)

1. Check `HUMAN-DECISIONS.md` for outcomes; flip gated tasks per the table above.
2. If T-002 is READY: create worktree `task/T-002-tz-safe-deadlines`, assign OpenCode, copy the
   T-002 acceptance criteria into `.cursor/EXECUTION_STATUS.md`.
3. Do **not** start T-005 and T-006 in parallel (BL-009).
