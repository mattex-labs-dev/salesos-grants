# RELEASE PLAN — `salesos-grants`

## 1. Current release state

| Item | Value |
|---|---|
| Version | `0.3.0` (`package.json`) |
| Git tags | **none** (`git tag -l` empty) |
| Changelog | **none** |
| Deployed revision on HEL1 (reported) | `036376e3…` — **not** the current `main` (`5fa6d1f`) |
| Release process | ad hoc PR merges to `main`; no artifact, no digest, no approval record |

**F-REL-1 (P2):** there is no release process. Deployments are not reproducible because no immutable artifact reference is retained. This blocks a real rollback (§`deployment-architecture.md` §6).

## 2. Release gates

A release may be approved only when all of the following hold. Each gate names its evidence artifact.

| Gate | Requirement | Evidence artifact | Status |
|---|---|---|---|
| R1 | Local `npm run verify` green at the exact release SHA | command output pasted into `docs/STATUS.md` | ✅ met for `5fa6d1f` (348/348, 95.27/85.35/93.73, 0 vulns) |
| R2 | CI 6/6 green at the release SHA on the self-hosted runner | run id + job list | ✅ met (run 40798658162 pattern) |
| R3 | Required checks enforced on `main` | branch-protection settings screenshot/API output | ❌ **BLOCKED 403** |
| R4 | Image built and smoke-tested; digest recorded | `docker build` log, digest, smoke output | ❌ **not done** |
| R5 | Populated-state restore drill passed | drill log with record counts before/after | ❌ **not done** |
| R6 | Backup alerting proven by a deliberate failure test | alert transcript | ❌ **not done** |
| R7 | Snapshot key escrow + restore-from-escrow proven | custodian record, restore log | ❌ **not done** |
| R8 | Staging validation on HEL1 with synthetic data | staging smoke output | ❌ not done |
| R9 | Rollback rehearsed | previous digest redeployed + health check | ❌ not done |
| R10 | Changelog + semver tag + version match | tag, `CHANGELOG.md` | ❌ not done |

## 3. Release candidate procedure (once R1–R9 are green)

```bash
# 1. Freeze
git checkout main && git pull --ff-only
test "$(git rev-parse HEAD)" = "<approved release SHA>"

# 2. Reproducible build
npm ci
npm run verify
npm run coverage
npm run openapi:check

# 3. Image + digest
docker build -t salesos-grants:<version> .
DIGEST=$(docker inspect --format='{{index .RepoDigests 0}}' salesos-grants:<version>)
echo "$DIGEST"          # record in docs/STATUS.md — never deploy 'latest'

# 4. Compose validation (no start)
docker compose -f compose.production.yml config

# 5. Staging with SYNTHETIC data only
#    runtimeWrites=0, liveDispatch=0, hostAdapter=0

# 6. Smoke
curl -fsS http://127.0.0.1:3111/health/live
curl -fsS http://127.0.0.1:3111/health/ready
curl -fsS -o /dev/null -w '%{http_code}' http://127.0.0.1:3111/v1/grants          # expect 401
curl -fsS -o /dev/null -w '%{http_code}' -H "x-api-key: $KEY" .../v1/grants       # expect 200
curl -fsS -H "x-api-key: $KEY" .../v1/contract

# 7. Rollback rehearsal — redeploy previous digest, verify health, redeploy candidate
```

## 4. Production rollout sequence

1. Deploy pinned digest with `runtimeWrites=0`, `liveDispatch=0`, `hostAdapter=0`.
2. Execute the smoke matrix; record every response.
3. Observe 24 h: logs clean, metrics stable, **backup ran and alerted correctly on the deliberate test**.
4. Only then: obtain scoped human approval → set `SALESOS_GRANTS_RUNTIME_WRITES_ENABLED=1`.
5. After the first real write, take a snapshot immediately and restore it to a scratch directory as the first **real** recovery proof.

Step 5 is deliberately redundant with R5: a synthetic drill proves the mechanism, the first real snapshot proves the operating procedure.

## 5. Rollback policy

| Condition | Action |
|---|---|
| Health/readiness fails post-deploy | Redeploy previous digest; runtime volume untouched |
| Elevated 5xx or auth anomalies | Redeploy previous digest; preserve logs and `x-request-id` samples |
| Runtime state unreadable (`RUNTIME_STATE_CORRUPT/UNSUPPORTED`) | **Stop**; do not proceed. Restore from last verified snapshot into a new directory, then cut over manually with human approval |
| Backup fails post-deploy | Roll back if the change touched backup paths; otherwise fix forward with an open incident |
| Schema version bump discovered in rollback target | Expected fail-closed (`RUNTIME_STATE_UNSUPPORTED`); require pre-upgrade snapshot instead of forcing |

## 6. Versioning policy (recommendation)

- `0.x` while recovery and deployment gates are unmet — reflects honest immaturity.
- `1.0.0` **only** when R1–R10 are all green with artifacts.
- Every release: bump version, write changelog entry, tag `v<version>`, record image digest and CI run id in `docs/STATUS.md`.
