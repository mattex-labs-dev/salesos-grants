> **Permanent machine roles:** Read [`docs/governance/INFRA-ROLES-20261102-001.md`](docs/governance/INFRA-ROLES-20261102-001.md) before acting. MATTEX=development; ZBOOK=verification/production-like; HEL1=live. Stricter safety controls remain.

# AGENTS.md — operating rules for agents working in `salesos-grants`

> **Documentation status:** UP TO DATE
> **Reviewed:** 2026-09-17 (T-051 host adapter contract + capability flags; registers under `docs/status/`)

This file is read by every agent (and human) before touching the repository.
Repository evidence beats any instruction that contradicts it. If this file and the code
disagree, stop and file a blocker.

## 1. Roles (one implementation owner per task, always)

| Role | Owns | Must not |
|---|---|---|
| **Arena** | architecture & product audit, planning, task decomposition, acceptance criteria, identifying stale/duplicate work, independent review of major changes | implement tasks it reviews; compete with an implementation owner |
| **OpenClaw** | orchestration: task selection from `TASKS.md`, dependency/blocker verification, worktree & session management, routing to OpenCode/Codex, status roll-up into `docs/STATUS.md` | write product code; change acceptance criteria |
| **OpenCode** | default implementation worker: routine coding, tests, fixes, docs | start a task not in `READY`; take a task owned by someone else; merge to `main` |
| **Codex** | escalation worker: difficult engineering, architecture-touching changes, security, migrations, regressions, tasks that failed under OpenCode twice | skip Arena review on `review: arena` tasks |
| **Human** | final gate for merges to `main`, production deployment, destructive operations, database migrations, secrets, billing, commercial/legal decisions, verification of external facts (funding-body rules, amounts, dates) | — |

## 2. Authoritative files

| File | Purpose | Written by |
|---|---|---|
| `AGENTS.md` | these rules | Arena (Human approves) |
| `TASKS.md` | the only task registry; task IDs `T-NNN` | Arena creates/edits definitions; OpenClaw flips state; owner appends progress notes |
| `BLOCKERS.md` | active blockers `BL-NNN` and what unblocks them | anyone may add; OpenClaw verifies; only the resolver closes |
| `HUMAN-DECISIONS.md` | decisions `HD-NNN` reserved for Human, with status and outcome | Arena/OpenClaw ask; Human answers |
| `docs/STATUS.md` | current state snapshot (branch, build, open tasks) | OpenClaw at each session end; Arena at each audit |
| `docs/ai-development/MULTI_AGENT_WORKFLOW.md` | the process, step by step | Arena |
| `docs/archive/completed/audits/` | dated Arena audits (evidence; never edited after commit; stubs at `docs/ai-development/audits/`) | Arena |
| `.cursor/EXECUTION_STATUS.md` | per-session scratch status for the active worker | active implementation owner |

Finding IDs (`B-`, `R-`, `D-`, `P-`) refer to archived audits under `docs/archive/completed/audits/` (stubs remain at `docs/ai-development/audits/`).

## 3. Hard rules

1. **One task → one implementation owner.** The owner is recorded in `TASKS.md` before the first
   line of code. Two agents never work on files listed under the same task concurrently.
2. **Claim before work.** State transitions `READY → IN_PROGRESS` are performed by OpenClaw (or
   the Human) and recorded in `TASKS.md` with owner + branch/worktree.
3. **Never push to `main`.** All work goes on a task branch and enters `main` only through a PR
   approved by the Human. The Arena session branch is `arena/<id>-salesos-grants`; other
   agents use `task/T-NNN-short-name`.
4. **Do not invent domain facts.** Grant amounts, thresholds, deadlines, eligibility rules and
   source URLs come from the funding body and are confirmed by the Human (`HD-` entry) before
   they change in `data/`. An agent may flag a discrepancy; it may not "correct" it unilaterally.
5. **No customer PII in fixtures or docs** until HD-001 is resolved. New fixtures must be
   synthetic.
6. **No secrets in the repo.** Tokens, `.env`, credentials — never. `scripts/publish-github.sh` was removed per HD-006 (2026-09-06); GitHub access uses `gh auth`, never tokens in files.
7. **Destructive operations are Human-only**: deleting files with history value, force-pushes,
   rewriting history, removing data entries, changing repository settings.
8. **Pre-flight before claiming DONE** (see workflow §5): build passes, tests pass under
   `TZ=UTC` **and** `TZ=Pacific/Auckland`, acceptance criteria in `TASKS.md` are each ticked with
   evidence, docs touched by the change are updated in the same PR.
9. **Escalate, don't loop.** After two failed attempts at the same task by OpenCode, OpenClaw
   re-routes to Codex and notes the failure mode in `TASKS.md`.
10. **Read-only audits stay read-only.** Arena audits never modify tracked files; any build
    artefacts are removed before the audit ends.

## 4. Repository facts every agent should know

- Language/tooling: TypeScript 5.9 (strict, CommonJS, `ES2022`), zero runtime dependencies, output in `lib/` (git-ignored).
- Commands: `npm ci`, `npm run build`, `node test/smoke.test.mjs` (or `npm test`, which builds first), `npm start` (HTTP API on `PORT`/3000, binds `127.0.0.1` by default; `--host`/`SALESOS_GRANTS_HOST` overrides).
- Data: `data/grants/*.json` (catalog), `data/companies/*.json` (profiles). Override dir with `SALESOS_GRANTS_DATA_DIR`.
- Layers: `src/types.ts` → `src/catalog.ts` → `src/engine/{match,deadlines}.ts` → `src/application/draft.ts` → `src/api/server.ts` / `src/cli.ts` / `src/index.ts`.
- Host integration (T-051): `src/host/contract.ts` (typed contract v1 + SHA-256 digest + compatibility rule) and `src/host/adapter.ts` (stateless `SalesOSGrantEnginePort`). Capability flags live in `src/capabilities.ts` and are the **only** flag mechanism: `SALESOS_GRANTS_HOST_ADAPTER_ENABLED`, `SALESOS_GRANTS_RUNTIME_WRITES_ENABLED`, `SALESOS_GRANTS_LIVE_DISPATCH_ENABLED` — all **OFF** by default, strict values (`1/true/yes`), fail-closed, reported by `/health`. Contract: `docs/design/salesos-host-adapter.v1.md`; verification: `node lib/cli.js host-contract --verify`. Add a new flag only by extending `src/capabilities.ts` and documenting it there.
- The console carries **no** inline styling: no `style` attribute, no inline style block and no inline event handler anywhere under `web/` (T-054). Styling goes in `web/styles.css`; a dynamic width becomes a bucket class via `widthClass()`. `test/console-style-policy.test.mjs` fails if inline styling returns, so the strict `style-src` in the response policy and the markup cannot drift apart. Bump the shared `?v=` on `app.js` **and** `styles.css` together when either changes.
- The console (`web/app.js`) must be usable on a deployment that requires an access key: every `/v1` request goes through `api()` or `download()` (both attach the key via `authHeaders()`), a `401` opens the unlock view rather than the "no data" empty state, the key is never placed in a URL and never written to `localStorage` without explicit consent, and no `/v1` download may be a plain navigational link. `test/console-auth.test.mjs` asserts all of that, including "every `fetch(` call site can carry the key".
- The HTTP response policy is set once per request (`securityHeaders()` in `src/api/server.ts`), together with the correlation id, so every route and every error path inherits it. Never add a second CSP or a per-route header set; configure it with `SALESOS_GRANTS_PUBLIC_HOST`/`_PUBLIC_ORIGIN`/`_FRAME_ANCESTORS`/`_HSTS`.
- **Public-exposure guard (T-056):** `createServer()` and `startServer()` refuse a non-loopback bind or declared non-loopback public origin unless a non-empty API key, an HTTPS public origin, exact same-origin CORS and `SALESOS_GRANTS_WEBHOOK_IP_POLICY=block-private` are present. Do not add a bypass or a second profile mechanism; preserve the loopback local-demo path and extend `assertPublicExposureConfiguration()` tests when changing the contract. `SALESOS_GRANTS_LIVE_DISPATCH_ENABLED=1` is required for a real dispatch in **every** mode; dry runs and GET previews stay available.
- Deployment switches are more than booleans: `SALESOS_GRANTS_WEBHOOK_IP_POLICY` (`off` default | `block-private`, T-032b/T-057) lives in the same `src/capabilities.ts` mechanism and is reported alongside the flags. `checkWebhookTarget()` returns the checked public addresses; dispatch must carry them into its pinned `http(s).request` lookup and refuse redirects, never re-resolve through a second transport. Allowlisted internal hosts remain an explicit operator exception. Never add a second switch system or a second classifier.
- Known-bad at baseline `7141a6e` (do not "discover" these again — they are tracked): R-1 … R-10, B-1 … B-4, D-1 … D-7 in `docs/archive/completed/audits/2026-09-05-arena-audit-01.md`.

## 5. Definition of done (applies to every task)

- [ ] All acceptance criteria in the task entry ticked, each with a command/output or file path as evidence.
- [ ] `npm run build` clean; tests green under `TZ=UTC` and `TZ=Pacific/Auckland`.
- [ ] No new dead code, no `any` casts at boundaries without a validation step.
- [ ] `README.md` / `docs/*.md` updated if behaviour, commands or data contract changed.
- [ ] `TASKS.md` entry moved to `REVIEW` with PR link; `docs/STATUS.md` updated by OpenClaw.
- [ ] If `review: arena` is set, Arena has posted a review verdict before Human merge.
