# EXECUTION_STATUS — active session checkpoint

> **Updated:** 2026-09-18 (post-merge) · **Branch:** `arena/01a0acb2-salesos-grants` · **PR:** #17 **MERGED**
> **Base:** `main` / `origin/main` = `8378017` (merge of PR #17, 2026-09-18T03:42:51Z). The branch tip
> `d4cb10a` is an ancestor of `main`, so this branch is not squash-orphaned (BL-018) and stays usable.
> Registers (`TASKS.md`, `BLOCKERS.md`, `HUMAN-DECISIONS.md`, `docs/STATUS.md`) are the source of
> truth; this file is a short pointer.

## Where the work stands

| Slice | State | Evidence |
|---|---|---|
| T-051 host adapter boundary + capability flags | DONE (merged `8378017`) | `docs/integration/T-051.md`, 27 tests |
| T-032b outbound webhook IP/metadata policy (inert, default OFF) | DONE (merged `8378017`) | `docs/integration/T-032b.md`, 13 tests + 4 mutation checks |
| T-052 public host serving (`grants.salesos.se`) | DONE (merged `8378017`) | `docs/integration/T-052.md`, `docs/deployment/public-host-grants-salesos-se.v1.md` |
| T-053 console access key on a key-protected deployment | DONE (merged `8378017`) | `docs/integration/T-053.md`, 10 tests + 6 mutation checks + real end-to-end console probe |
| T-054 style policy without `unsafe-inline` (T-052/T-053 debt) | DONE (merged `8378017`) | `docs/integration/T-054.md`, 6 tests + 7 mutation checks + live header/asset probe |

Latest full check: `tsc` clean, **281 pass / 0 fail / 0 todo** under UTC, Europe/Stockholm,
Pacific/Auckland and America/New_York, `scripts/ci-local.sh --allow-skip` 6/6 PASS,
7 mutation checks each for T-052, T-053 and T-054, plus a real end-to-end probe that runs
`web/app.js` against a live key-protected server.

## Next

- **Human:** everything awaiting an answer is collected in
  `docs/status/answers-needed-2026-09-18.md`. **PR #17 is merged** — that item is closed; the fastest
  remaining answers are the HD-014 register contradiction (`HUMAN-DECISIONS.md` says OPEN,
  `docs/HD-014-*.md` say DECIDED (B)) and the webhook IP-policy choice for the public host.
- **Next code step (needs a decision):** HD-014 Q2–Q5 — persistence/channel behind the existing
  default-OFF flags, or live dispatch against allow-listed internal hosts.
- **Ops:** deploy `8378017` to `grants.salesos.se` per
  `docs/deployment/public-host-grants-salesos-se.v1.md` (DNS/TLS/proxy is agent-infra's lane) and run
  its §5 checklist.
- **Infra lane:** `INFRA-TARGET-HOST-VERIFY-001` is **partly answered** — the Human named the host
  (`grants.salesos.se`, HD-017, 2026-09-18). DNS record, certificate, reverse proxy and firewall
  are still agent-infra's; the code-side checklist is `docs/deployment/…` §5.
- **Human decisions still open:** HD-014 (persistence/CRM/credentials, live-dispatch permission) —
  and its register contradiction. **HD-016 DECIDED 2026-09-11** (all four sub-questions, verified
  2026-09-18); HD-015/HD-017 are DECIDED. Only the per-row source re-verification on those rows is
  outstanding, and it is Human work by design.
- **Registers:** `T-050` is DONE (PR #15 merged, `f8f81c3`); its branch
  `task/T-050-opencode-go-client` (`8521eb6`) is squash-orphaned — see **BL-018** (do not merge).
  Local branch state only: the sandbox re-clones between sessions left the working tree intact but
  the index empty (twice, 2026-09-18); `git fetch` + `git reset --mixed origin/arena/01a0acb2-salesos-grants`
  restored the mapping each time. `npm ci` must be re-run after such a reset (node_modules is not restored).
  Nothing was lost — the branch is a linear descendant of `main`.
