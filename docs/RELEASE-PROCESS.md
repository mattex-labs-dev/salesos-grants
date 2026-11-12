# Release process

> **Documentation status:** UP TO DATE — reconciled 2026-11-12.
> **Why:** before this file there was no release process at all — no tags, no changelog,
> no recorded artifact identity — which made a real rollback impossible and made "which
> code is deployed?" unanswerable. Both were audit findings (`G-T12`, `F-REL-1`).

> **Merge gate (reconciled 2026-11-12):** classic branch protection returns `403 Resource not accessible by integration` to non-admin tokens (`BL-003` — missing `Administration` permission, not a plan limit), so merges remain gated locally by `npm run gate -- --pr N --merge`, which refuses unless every `build-test (node, tz)` context is green on the pull request's current head commit. See [`MERGE-GATE.md`](MERGE-GATE.md) for the rules, the verdicts, and — importantly — what it cannot enforce.

## 1. Gates

A release may be approved only when **every** gate below has an artifact. A gate without
evidence is open, regardless of how the product feels.

| Gate | Requirement | Evidence artifact | Where it is produced |
|---|---|---|---|
| R1 | `npm run verify` green at the release SHA | `--with-verify` execution or recorded output in `docs/STATUS.md` | local or CI |
| R2 | CI 6/6 green at the release SHA | run id + job list | `ci.yml` |
| R3 | Six `build-test (node, tz)` contexts **required** on `main` | `/branches/main/protection` (`required_status_checks.contexts`) | GitHub admin (open: `BL-003`) |
| R4 | Image built, smoke-tested, digest recorded | `image.yml` run + digest | `image.yml` (open: `BL-019`) |
| R5 | Populated restore drill passed | `RESTORE_DRILL_PASS {...}` (`--with-drill` or `docs/evidence/host-restore-drill.txt`) | `ci.yml` (Node 22/UTC) or host run |
| R6 | Alerting proven by an induced failure | `docs/evidence/host-alert-proof.txt` (`ALERT_DELIVERED {...,"delivered":true}`) | host (open: `BL-020`) |
| R7 | Key escrow + restore-from-escrow proven | two `docs/evidence/escrow-<custodian>.txt` transcripts | host (open: `BL-020`) |
| R8 | Staging validated on HEL1 with synthetic data | `docs/evidence/host-staging-smoke.txt` (`STAGING_SMOKE_PASS`) | host (open: `BL-020`) |
| R9 | Rollback rehearsed | `docs/evidence/host-rollback.txt` (`ROLLBACK_REHEARSAL_PASS`) | host (`scripts/ops/rehearse-hel1-rollback.sh`) |
| R10 | Changelog + SemVer tag + version agreement | `CHANGELOG.md`, tag, `package.json` | this repo |

### The table above is executable

A status line that says "R1, R2, R5 met" is a claim, and this project's recurring defect is
claims that outlive their evidence. So the gate table is now evaluated rather than asserted:

```bash
npm run release:readiness                 # current HEAD, live CI check-runs
npm run release:readiness -- --with-drill # also run the restore drill
npm run release:readiness -- --with-verify --with-drill   # everything local, plus verify
```

`scripts/ops/release-readiness.mjs` reads each gate's artifact and prints one of three
verdicts. Exit code `0` means every gate is met; `1` means **NO-GO**; `2` is a usage error.

| Verdict | Meaning |
|---|---|
| `VERIFIED` | the artifact exists and the script read it |
| `UNVERIFIED` | the artifact should exist and does not (or is red, partial, or premature) |
| `BLOCKED` | this environment cannot see the artifact — host access, plan limits |

`BLOCKED` is never counted as a pass, and never silently merged into `UNVERIFIED`: "we could
not check" and "we checked and it failed" are different facts, and collapsing them is how a
report starts lying. An evaluator that throws is `BLOCKED` too (`T-RR-10`).

Last run at the time of writing, on `main`:

```text
$ npm run release:readiness
RELEASE_NO_GO — 2 verified, 2 unverified, 6 blocked of 10

$ npm run release:readiness -- --with-drill
VERIFIED   R5  populated restore drill passed
RELEASE_NO_GO — 3 verified, 1 unverified, 6 blocked of 10
```

R2, R5 and R10 verified (R5 only when the drill is actually run); R1 needs `--with-verify`;
R3, R4, R6, R7, R8, R9 blocked on branch protection (plan), the image build (`BL-019`), and
the host (`BL-020`).

**Therefore no release is approvable, and `1.0.0` must not be tagged.** That is the intended
behaviour of the gates, not a defect in them.

## 2. Version policy

| Version | Meaning |
|---|---|
| `0.x` | Current. Recovery and deployment gates are not all satisfied. |
| `1.0.0` | All of R1–R10 satisfied with artifacts. Tag only in that state. |
| `patch` | Fix on top of a released version; gates R1, R2, R5, R9 still required. |
| `minor` | New capability; same gates as a release, plus changelog entry. |

## 3. Candidate procedure

```bash
# 1. Freeze on main
git checkout main && git pull --ff-only
test "$(git rev-parse HEAD)" = "<approved release SHA>"

# 2. Reproducible build and full verification
npm ci
npm run verify          # lint + typecheck + audit + test
npm run coverage        # thresholds 90 / 80 / 90
npm run openapi:check   # generated spec must not drift

# 3. Release evidence the suite produces for free
node scripts/ops/restore-drill.cjs     # → RESTORE_DRILL_PASS {...}

# 4. Container (requires daemon access; currently BL-019)
docker build -t salesos-grants:<version> .
docker image inspect salesos-grants:<version> --format '{{.Id}}'
docker compose -f compose.production.yml config >/dev/null

# 5. Record identity, then tag
#    Put the SHA, the CI run id and the image digest in docs/STATUS.md FIRST —
#    a digest that exists only in a terminal is not a rollback anchor.
git tag -a v<version> -m "salesos-grants <version>"
git push origin v<version>
```

## 4. Rollback

Rollback is by **immutable image digest**, never by a moving tag.

| Situation | Action |
|---|---|
| Health/readiness fails after deploy | Redeploy the previous digest; the runtime volume is untouched |
| Elevated 5xx or auth anomalies | Redeploy previous digest; preserve logs and `x-request-id` samples |
| `RUNTIME_STATE_CORRUPT` / `RUNTIME_STATE_UNSUPPORTED` | **Stop.** Restore the last verified snapshot into a **new** directory and cut over manually with approval — never force a schema downgrade |
| Backup fails after a deploy | Roll back if the change touched backup paths, otherwise fix forward with an open incident |

Because the runtime schema is explicitly versioned (`RUNTIME_STATE_VERSION = 1`), a rollback
across a future schema bump **fails closed** rather than corrupting data. That is the desired
behaviour, but it means an upgrade must always be preceded by a snapshot.

## 5. What a release must never claim

- That the image was tested when `image.yml` was skipped (`BL-019`).
- That recovery is proven when only the primitive's unit tests ran — the drill line is the
  evidence, and it must be `RESTORE_DRILL_PASS`.
- That a green PR was merge-gated when required checks are unconfigured (`BL-003`).
- That customer data is backed up when the newest manifest entry is older than the
  freshness window (`freshness-check.cjs` is the arbiter).
