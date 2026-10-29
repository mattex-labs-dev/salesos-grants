# EVIDENCE INDEX

Every factual claim in this audit maps to an entry here. Environment: sandbox `/home/user/salesos-grants`, Node **v22.22.3**, npm **10.9.8**, audit date **2026-10-29**, baseline `main` @ `5fa6d1f5f33c94a592608388ec24aeff417a9052`.

Legend: `E-xx` executable command · `G-xx` GitHub API/CLI observation · `R-xx` runtime observation · `F-xx` file inspection · `I-xx` prior-session statement quoted from an issue (lower confidence — `REPORTED`).

## A. Access and scope

| ID | Command / observation | Result |
|---|---|---|
| `G-01` | `gh auth status` | Logged in as `Mattex-lab` (installation token) |
| `G-02` | `gh repo list mattex-labs-dev --limit 200` | **1** repository: `salesos-grants` |
| `G-03` | `gh api 'orgs/mattex-labs-dev/repos?per_page=100'` | `["mattex-labs-dev/salesos-grants"]` |
| `G-04` | `gh api orgs/mattex-labs-dev` | `{"public_repos":0,"total_private_repos":null}` — no org-admin scope |
| `G-05` | `gh repo list Mattex-lab` | `[]` |
| `G-06` | `gh api user/repos?affiliation=owner,collaborator,organization_member` | `["mattex-labs-dev/salesos-grants"]` |
| `G-07` | `gh api repos/mattex-labs-dev/{salesos,nova-prospecting,marketing-ai,salesos-media-studio,salesos-rights,PropertyX,LegalOS,agent-infra,agent-console,mattex-dev-broker,synkrisis-core,synkrisis-web}` | **403** `Resource not accessible by integration` (all 12) |
| `G-08` | `gh api repos/{mattex-labs-dev,Mattex-lab}/{MATTEX-SUITE,nova-release-v1.5}` | **404** (all 4) |
| `E-01` | `ls -la /repos` | `No such file or directory` |
| `E-02` | `env \| grep -iE 'mattex\|hel1\|zbook\|repos\|claw'` | no matches — no node credentials in sandbox |

## B. Baseline and build

| ID | Command | Result |
|---|---|---|
| `E-03` | `git log --oneline -5` · `git rev-parse HEAD` | HEAD `5fa6d1f` "feat(grants): common-platform return from standalone agent console (#9)" |
| `E-04` | `node -v` · `npm -v` | `v22.22.3` · `10.9.8` |
| `E-05` | `npm ci` | 3 packages added, **0 vulnerabilities** |
| `E-06` | `npm run lint` | PASS — "2 web files, 4 catalog files, 252 tracked files scanned for credentials" |
| `E-07` | `npm run typecheck` | PASS, no diagnostics |
| `E-08` | `npm run audit` | `found 0 vulnerabilities` |
| `E-09` | `npm run openapi:check` | "docs/openapi.json is in sync (30 paths)" |
| `E-10` | `npm pack --dry-run` | 83 files, 155.1 kB; no `src/`/`test/`/`docs/`/`web/` |
| `E-11` | `git diff --check` | clean |
| `F-01` | `package.json` | `@salesos/grants@0.3.0`, `UNLICENSED`, devDeps only: `@types/node`, `typescript` |
| `F-02` | `tsconfig.json` | `strict: true`, target ES2022, module/resolution Node16 |
| `F-03` | `find src -name '*.ts' \| wc -l` · `wc -l src/**` | 38 files, 8 085 LOC |

## C. Test execution (independent, not copied from CI)

| ID | Command | Result |
|---|---|---|
| `E-12` | `TZ=Europe/Stockholm npm test` | `# tests 348  # pass 348  # fail 0  # skipped 0` |
| `E-13` | `TZ=UTC npm test` | `# tests 348  # pass 348  # fail 0` |
| `E-14` | `TZ=Pacific/Auckland npm test` | `# tests 348  # pass 348  # fail 0` |
| `E-15` | `npm run coverage` | all files **95.27 / 85.35 / 93.73** (gates 90/80/90) — PASS |
| `E-16` | `node --test test/runtime-snapshot.test.mjs` | 7 tests, 7 pass, 0 fail |
| `E-17` | `node --test test/persist.test.mjs` | 18 tests, 18 pass, 0 fail (incl. T-037 stale-lock steal) |
| `E-18` | `node --test test/public-serving.test.mjs test/production-hardening.test.mjs` | 18 tests, 18 pass, 0 fail |
| `E-19` | `ls test/*.test.mjs \| wc -l` | 34 test files |

## D. Runtime observation (live server)

| ID | Command | Result |
|---|---|---|
| `R-01` | `node lib/cli.js server --host 127.0.0.1 --port 3131` (with 32-byte key) | started |
| `R-02` | `curl /health/live` | **200** |
| `R-03` | `curl /health` | `{"ok":true,"service":"salesos-grants","runtimeState":"ok","catalogState":"ok","grants":22,"companies":3,"applications":0,"hostMode":false,"capabilities":{"hostAdapter":false,"runtimeWrites":false,"liveDispatch":false}}` |
| `R-04` | `curl /health/ready` | **200** |
| `R-05` | `curl /v1/grants` (no key) | **401** |
| `R-06` | `curl -H "x-api-key: …" /v1/grants` | **200** |
| `R-07` | `curl -I /v1/grants` headers | `Content-Security-Policy` (no `unsafe-inline` in `style-src`), `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `x-request-id`; **HSTS absent over http (correct)** |
| `R-08` | `env -u SALESOS_GRANTS_API_KEY node lib/cli.js server --host 0.0.0.0` | **refused to start**: "Public exposure configuration is unsafe: SALESOS_GRANTS_API_KEY (or apiKey) is required." |
| `E-20` | `node lib/cli.js list` / `match data/companies/example-sme.json --lang sv` | both exit 0 |

## E. GitHub CI / PR / issue evidence

| ID | Command | Result |
|---|---|---|
| `G-09` | `gh api '.../actions/runs?per_page=1' --jq .total_count` | **54** runs lifetime |
| `G-10` | `gh run list --limit 30` | latest `40798658162` **success** (PR, `feat/official-grants-sources`, 2026-10-29T01:09:21Z); `main` run `40611442634` success 2026-10-28T00:51:37Z; failures `40560540456`/`40560237286`/`40560206393` on 2026-10-27; many `cancelled` 2026-10-23/25 |
| `G-11` | `gh api .../runs/40798658162/jobs` | **6 jobs, all success**, `runner_name: grants-zbook-isolated-02`, `labels:[self-hosted,linux,x64]`, completed 2026-10-29T01:10:57Z → 01:22:20Z |
| `G-12` | `gh api .../actions/runners` | **403** |
| `G-13` | `gh api .../branches/main/protection` | **403** |
| `G-14` | `gh pr list --state all` | 9 PRs: **#12 OPEN draft**; #1,2,4,5,7,9,10,11 MERGED |
| `G-15` | `gh pr view 12` | 7 files, +139/−0, `MERGEABLE`, **12/12 checks SUCCESS**, body: "NOT READY FOR PRODUCTION: no live sync, no EU adapter, no independently verified eligibility/source URLs, no deployment/rollback verification." |
| `G-16` | `gh issue list --state all` | **#3**, **#6**, **#8** OPEN |
| `G-17` | `gh issue view 3` | HEL1 read-only 2026-10-22: revision `036376e3…`, `/health` = 22 grants / 0 companies / 0 applications, all capabilities false, runtime dir **0 files**, catalog hashes match repo |
| `G-18` | `gh issue view 6` | timer `grants-hel1-offhost-backup.timer` **failed** `ExecMainStatus=1` at 05:32 CEST 2026-10-23; concatenated filenames; three 118-byte archives (2026-10-21/-22/-23) |
| `G-19` | `gh issue view 8` | 2026-10-23: `runners.total_count=0`, 6 jobs queued — **superseded by `G-11`** |
| `G-20` | PR #11 timing: failure 18:28:03Z → merged 18:29:58Z → `main` failure 18:30:01Z → re-dispatch success 18:54:35Z | **merged 91 s after red CI** |
| `G-21` | `git ls-remote --heads origin` | 16 refs (15 non-main) |
| `G-22` | per-branch `git diff --name-status origin/main origin/<b> --diff-filter=A` | **0 unique files** for 13 branches; **1** for `arena/01a0f67b` (`docs/PRODUCTION-TODO.md`); **6** for `feat/official-grants-sources` |
| `G-23` | `git tag -l` | empty — no releases |

## F. Repository file evidence

| ID | File | Used for |
|---|---|---|
| `F-04` | `.github/workflows/ci.yml` | `runs-on: [self-hosted, linux, x64]`, matrix Node{20,22}×TZ{UTC,Stockholm,Auckland}, `on: push:` (no branch filter), SHA-pinned actions, `permissions: contents: read`, **no docker step** |
| `F-05` | `Dockerfile` | multi-stage, `npm ci --ignore-scripts`, `USER node`, healthcheck on `/health/live`, no secrets in layers |
| `F-06` | `compose.production.yml` | `127.0.0.1:3111:3000`, named volume `grants-runtime`, `env_file .env.production` |
| `F-07` | `.env.production.example` | placeholders only; `replace-me` key; three capability flags `0` |
| `F-08` | `src/api/config.ts` | `MIN_PUBLIC_API_KEY_BYTES = 32`; `assertSafePublicConfig` (CORS must equal origin, https required, `block-private` required); header-injection-resistant normalisers |
| `F-09` | `src/api/http.ts` | CSP/HSTS/nosniff logic; `timingSafeEqual`; `x-request-id` pattern `^[A-Za-z0-9._-]{1,64}$`; JSON structured logging |
| `F-10` | `src/persist.ts` | `RUNTIME_STATE_VERSION = 1`; lock `LOCK_TIMEOUT_MS 5000`/`LOCK_STALE_MS 120000`; steal only if owner pid provably dead; `MAX_DISPATCH_LOG_ENTRIES 2000` |
| `F-11` | `src/capabilities.ts` | `hostAdapter`/`runtimeWrites`/`liveDispatch` default OFF; invalid values resolved OFF with diagnostic |
| `F-12` | `src/api/routes.ts` | declarative route table; all `/v1/*` `apiKey: true`; probes `apiKey: false` |
| `F-13` | `scripts/runtime-snapshot.cjs` | AES-256-GCM, 12-byte nonce, AAD-bound, 0600 key/0700 dir enforcement, atomic no-clobber publish |
| `F-14` | `docs/RUNTIME-RECOVERY.md` | "local encrypt/verify/restore primitive, **not** an operational backup service"; escrow "mandatory before production adoption"; lists required approvals |
| `F-15` | `BLOCKERS.md` | BL-003/BL-014 text claiming "no run has verified availability yet" — **contradicted by `G-11`** |
| `F-16` | `TASKS.md` | 53 DONE / 4 BLOCKED / 2 DEFERRED of 59 task rows; header repeats the stale CI claim |
| `F-17` | `docs/STATUS.md` | 2026-10-10 entry: 336/336 tests, "No hosted run has yet verified runner availability" — stale |
| `F-18` | `docs/HD-014-status-v1.md` | decided scope: single shared key, no per-user identity/RBAC/tenancy, loopback behind TLS proxy, dispatch OFF |
| `F-19` | `scripts/ci-local.sh` | reads matrix from `ci.yml`; TAP parity check; header repeats the stale "first hosted run pending" claim |
| `F-20` | `LICENSE` / `LICENSE-HISTORY.md` | proprietary MatteX / Mattias Liljenmalm |
| `F-21` | `AGENTS.md` | existing multi-agent governance (Arena/OpenClaw/OpenCode/Codex/Human) — reused, not replaced |
| `F-22` | `docs/audit/*` (21 files), `docs/archive/completed/audits/*`, `docs/ai-development/audits/2026-09-09*` | duplicate audit copies (17 files duplicated) — `G-T17` |

## G. Prior-session statements (quoted, `REPORTED`, not re-observed)

| ID | Source | Claim | Confidence |
|---|---|---|---|
| `I-01` | issue #3 | HEL1 runs `salesos-grants` at `036376e3…`; runtime empty; catalog hash-matches repo | reported, internally consistent |
| `I-02` | issue #6 | off-host timer failing; 118-byte archives | reported + corroborated by `F-14` incident section |
| `I-03` | issue #8 | no Grants runner registered on 2026-10-23; SalesOS/Nova/LegalOS have separate runners | **superseded** by `G-11` for availability; isolation part unverified |
| `I-04` | issue #3 | HEL1 release audit consolidated in `mattex-labs-dev/salesos` PR #61 | not inspectable (403) |

## H. Negative evidence (things that do NOT exist — verified absences)

| ID | Check | Result |
|---|---|---|
| `N-01` | `which docker docker-compose podman` | none present |
| `N-02` | `git tag -l` | empty |
| `N-03` | grep for alerting/monitoring config in repo | none |
| `N-04` | `docker build` step in `.github/workflows/ci.yml` | absent |
| `N-05` | `npm pack`/installed-package step in `ci.yml` | absent (only in `scripts/ci-local.sh`) |
| `N-06` | tenant/org/user scoping in `src/types.ts`, `src/persist.ts` | absent (by HD-014 decision) |
| `N-07` | any database client dependency | absent — zero runtime dependencies |
| `N-08` | `CHANGELOG.md` | absent |
