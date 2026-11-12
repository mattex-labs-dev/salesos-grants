# Solving the remaining blockers

> **Status:** Reconciled 2026-11-12. Four blockers are open: `BL-003`, `BL-014`
> (narrowed — ZBOOK container hardening + repo evidence artifact pending), `BL-019`,
> `BL-020`. This file records what was attempted, the exact error each attempt
> produced, and the precise action that closes each one under the permanent
> `MATTEX → ZBOOK → HEL1` node-role contract (`docs/governance/INFRA-ROLES-20261102-001.md`).
> Run `npm run blockers` to re-evaluate at any time — it reads the same evidence this
> file describes.

## The first finding: `BL-003` was mis-diagnosed, and the fix is cheaper than recorded

`BL-003` said branch protection "is not part of this plan". That was inferred from a
403 without reading the message. There are two endpoints, and they fail differently:

```text
$ gh api repos/{owner}/{repo}/branches/main/protection
{"message":"Resource not accessible by integration", ... "status":"403"}

$ gh api repos/{owner}/{repo}/rulesets
{"message":"Upgrade to GitHub Pro or make this repository public to enable this feature.",
 "documentation_url":"https://docs.github.com/rest/repos/rules#get-all-repository-rulesets",
 "status":"403"}
```

Same status code, opposite remedies:

| Endpoint | Meaning | Who can fix it |
|---|---|---|
| *classic* `branches/main/protection` | the **credential** lacks the Administration permission | a repository admin, today, with no purchase |
| *rulesets* | a **plan** limit on private repositories | purchase, or make the repository public |

So `BL-003` is not waiting on a subscription. It is waiting on a credential with
`Administration: write` — which is why the row has said "OPEN" for weeks without
anyone being able to act on it: the stated cause pointed at a purchase nobody was
going to make.

**Correction to the record:** the local merge gate (`BL-003` mitigation) remains the
compensating control either way, but its justification changes. It is not "the plan
will not allow it"; it is "the automation credential is deliberately read-only for
repository administration, which is correct, so the check lives at the point of
merge instead of at the server."

## BL-003 — required checks on `main`

**Action (a repo admin, with an admin-capable token):**

```bash
gh api -X PUT repos/{owner}/{repo}/branches/main/protection \
    -F required_status_checks.strict=true \
    -F 'required_status_checks.contexts[]=build-test (20, UTC)' \
    -F 'required_status_checks.contexts[]=build-test (20, Europe/Stockholm)' \
    -F 'required_status_checks.contexts[]=build-test (20, Pacific/Auckland)' \
    -F 'required_status_checks.contexts[]=build-test (22, UTC)' \
    -F 'required_status_checks.contexts[]=build-test (22, Europe/Stockholm)' \
    -F 'required_status_checks.contexts[]=build-test (22, Pacific/Auckland)' \
    -F enforce_admins=true \
    -F required_pull_request_reviews.required_approving_review_count=0 \
    -F restrictions=
```

`enforce_admins=true` matters: without it the protection is advisory for admins, and
the incident this blocker exists for (PR #11 merged 91 s after red CI) was an admin
action.

**Verify:** `npm run blockers -- --only BL-003` → `SOLVED`, and
`npm run release:readiness` flips **R3** to `VERIFIED`. No code change is needed;
both tools already read the live setting.

## BL-014 — runner isolation unverified (narrowed)

The availability half is satisfied (six-job runs on `grants-zbook-isolated-02`). What
is unverified is whether that runner is actually isolated: separate identity, no
operator keys readable from the job user, and no route into the developer LAN.

The API cannot answer this — `gh api .../actions/runners` returns
`Resource not accessible by integration`, and even with access it reports labels and
status, not filesystem reachability.

**Action (on ZBOOK, inside container `grants-zbook-isolated-02` after applying `deploy/zbook-ci-runner.compose.example.yml`):**

```bash
docker exec grants-zbook-isolated-02 \
  node /home/runner/_work/salesos-grants/salesos-grants/scripts/ops/runner-isolation-check.cjs \
  --expect-user runner --forbid-port 5432 --forbid-port 6379 \
  --require-memory-limit --require-pids-limit --require-no-new-privs --require-dropped-caps \
  > docs/evidence/host-runner-isolation.txt
```

The operator declares what "isolated" means for this runner; the tool verifies it and
prints `RUNNER_ISOLATION_PASS` with the facts only when the expectations hold:

| Check | Kind |
|---|---|
| not root (`R-01`) | hard fail |
| is the declared user (`R-02`) | hard fail |
| no operator private keys in the runner's home (`R-03`) | hard fail |
| no forbidden port listening (`R-04`) | hard fail |
| docker-group membership (`R-05`) | **warning** |
| cgroup memory ceiling (`R-06`, `--require-memory-limit`) | hard fail when requested |
| cgroup PID ceiling (`R-07`, `--require-pids-limit`) | hard fail when requested |
| `NoNewPrivs=1` (`R-08`, `--require-no-new-privs`) | hard fail when requested |
| dropped Linux capabilities `CapEff=0` (`R-09`, `--require-dropped-caps`) | hard fail when requested |

The last one is deliberate. `docker` group membership is root-equivalent, so it is a
real isolation finding — but it is also the documented fix for `BL-019`, and failing on
it would put the two blockers in direct conflict. It is surfaced loudly and left to a
human, rather than the tool quietly choosing which blocker to keep.

`npm run blockers -- --only BL-014` flips to `SOLVED` the moment that file exists with a
parseable pass marker, and stays `OPEN` with the producing command until then
(`T-BS-13`/`T-BS-14`/`T-BS-15`).

## BL-019 — docker daemon unreachable for the runner user

Evidence: `image.yml` run `40859652175` failed in preflight with *"docker CLI present
but the daemon is unreachable for this runner user"*. There is still exactly one
`image.yml` run in the repository, and it is a failure.

Attempted from here and **refused**:

```text
$ gh workflow run image.yml --ref main
could not create workflow dispatch event: HTTP 403: Resource not accessible by integration
```

So this environment cannot even re-probe the daemon: the credential has no
`Actions: write`. Nothing about the blocker is a code defect.

**Action (operator, on ZBOOK):**

```bash
sudo usermod -aG docker <runner-user>   # or, preferred: rootless docker / podman
# re-login the runner service so group membership takes effect
sudo systemctl restart actions.runner.*.service
```

Then dispatch `Image` from the Actions UI and **re-enable the commented `push` and
`pull_request` triggers** at the bottom of `.github/workflows/image.yml` — they are
commented out precisely so a host problem cannot masquerade as a red check on every
container-touching PR.

**Verify:** `npm run blockers -- --only BL-019` → `SOLVED` once a successful run
exists, and `release:readiness` flips **R4**.

## One command, where the route exists

From a machine that can reach the host (MATTEX — that is where the runbook's
`grants-hel1-offhost-backup.timer` already lives), the whole ceremony is:

```bash
npm run blockers:close -- \
  --host deploy@hel1-01 \
  --staging-url http://127.0.0.1:8080 \
  --api-key-env SALESOS_GRANTS_API_KEY \
  --custodian alice=/secure/escrow/alice.txt \
  --custodian bob=/secure/escrow/bob.txt \
  --install --execute
```

Dry run is the default: without `--execute` it prints the exact commands and writes
nothing. With `--execute` it runs, in this order, and **stops at the first failure**:

| Step | What it proves |
|---|---|
| `preflight` | the host is configured before anything is enabled |
| `install` | units installed (`--install`; still not enabled until the rest passes) |
| `backup` | one real run through `grants-backup.service` |
| `archive-verify` | the newest **real** archive authenticates and holds records — `verify-remote`, not a fixture |
| `drill` | `restore-drill.cjs` on that host |
| `induced-failure` | a backup with an **absent** key produces `backup_failed` on the real sink |
| `staging-smoke` | nine HTTP checks against staging, including *fail-closed* `/v1/*` |

Three deliberate design choices:

1. **The induced failure never touches the real key.** It points `--key-file` at
   `/nonexistent/...`. Deleting the real key to prove alerting works would trade a
   recovery capability for a test result.
2. **A zero exit without its marker is a failure.** "The command ran" must not become
   "the drill passed" — `T-CL-7` pins that.
3. **Evidence is written only from output the run actually captured.** There is no code
   path in the tool that writes a placeholder, and a failed step writes nothing
   (`T-CL-10`). Escrow is *consumed*, not automated: the ceremony is the point, so the
   tool reads each custodian's transcript and refuses one that names a different person
   (`T-CL-11`) or reuses a single transcript for two custodians (`T-CL-12`).

`npm run smoke:staging -- --base-url URL` runs the smoke alone and is the producer of
the `STAGING_SMOKE_PASS` marker — which, until now, the evidence contract required but
nothing could generate.

### Why this is not done yet

The tooling is finished and tested; the **route is not provisioned to this sandbox**.
Verified from here:

```text
$ ls ~/.ssh                      → does not exist (no key, no agent, no mounted secret)
$ getent hosts hel1-01           → no resolution  (general DNS works; github.com resolves)
$ getent hosts hel1-01.mattex    → no resolution
```

`ssh` is installed and outbound TCP is reachable, so the missing pieces are exactly two:
a resolvable address (Tailscale auth, or a public IP/port) and a private key present in
the environment. Neither is something to paste into a chat message — run the HEL1
ceremony from MATTEX to close `BL-020` (and `BL-014` once `host-runner-isolation.txt`
is collected from ZBOOK); `BL-019` closes separately once `image.yml` succeeds on ZBOOK.

## BL-020 — operated recovery proof

The code and installation artifacts are complete and tested; what is missing is a
host producing evidence. `npm run blockers` now checks for five files under
[`docs/evidence/`](evidence/README.md) and will not close this blocker without all of
them. That is deliberate: "attach the transcript" is an instruction that gets
skipped, and a skipped instruction is indistinguishable from a completed one.

| Artifact | Command / procedure | Marker |
|---|---|---|
| `host-restore-drill.txt` | `node scripts/ops/restore-drill.cjs` on the host with the real key | `RESTORE_DRILL_PASS` |
| `host-alert-proof.txt` | run `backup-run.cjs` with an **absent** `--key-file` path and `--alert-command` wired to the sink (`never` delete the real snapshot key) | `"delivered":true` (`ALERT_DELIVERED`) |
| `host-staging-smoke.txt` | HEL1 smoke against synthetic data | `STAGING_SMOKE_PASS` |
| `escrow-<custodian>.txt` | `node scripts/ops/escrow-verify.cjs --custodian <name> ...` | `ESCROW_VERIFY_PASS custodian=<name>` |
| `host-rollback.txt` *(for release gate `R9`)* | `bash scripts/ops/rehearse-hel1-rollback.sh <prev-tag> <curr-tag>` on HEL1 | `ROLLBACK_REHEARSAL_PASS` |

Two escrow files are required because one file cannot demonstrate "two custodians",
so the names are discovered rather than fixed: any two custodian names satisfy the
contract, but the filename must match the name inside the file
(`escrow-alice.txt` must contain `custodian=alice`). A transcript copied to a second
filename is reported by name and counts once.

**Sequence:** `sudo deploy/install-host.sh --apply` → one manual
`systemctl start grants-backup.service` → the drill → the induced failure → both
escrow ceremonies → `docs/evidence/` populated → `sudo deploy/install-host.sh --apply
--enable`.

`runtimeWrites` stays `0` until these exist. That ordering is the safety rule this
repository has held all cycle and it does not change because the remaining work is
tedious.

## What is *not* claimed

None of these four was closed in this round, and none can be from a sandbox with a
read-only-administration credential and no host. What changed is that each one now
has:

1. a **verified cause** rather than a remembered one (`BL-003` was wrong),
2. a **single command** that closes it, and
3. a **check** that flips to `SOLVED` on its own once the evidence exists.

A blocker nobody can re-check is a rumour with a table cell. These are checkable now.
