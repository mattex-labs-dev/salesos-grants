# DECISION BACKLOG

Recorded decisions and open questions. **None of these blocked the audit** — each has a recommended default so work continues either way.

---

## Already decided (this audit did not re-open them)

| ID | Decision | Authority | Effect respected here |
|---|---|---|---|
| `HD-014` | Restricted standalone sidecar; local JSON runtime; **shared API key**; **no per-user identity, RBAC or tenancy**; live dispatch OFF; loopback behind TLS proxy | Human, 2026-10-10 (clarified 2026-10-21 to allow an optional, default-off SalesOS module) | Single-tenant is **not** reported as a defect; it is reported as a scope limit that blocks multi-customer use |
| `HD-002` | `web/` stays out of the npm package | Human, 2026-09-06 | `npm pack` boundary verified, not criticised |
| `HD-003`/`HD-009` | Node ≥20.11, `.nvmrc` 22, CI matrix {20, 22} | Human | Matrix verified as-is |
| `HD-012` | Nordic first shortlist | Human | Second batch gated behind a fresh sourced sheet (`G-T14`) |

---

## Open decisions

### `DEC-001` — Repository access for the remaining 14 repositories · **HIGH**
- **Context:** only 1 of 15 repositories is readable; the audit cannot address 14 products, PR #72 or infrastructure dependencies.
- **Alternatives:** (a) extend the installation token scope to all `mattex-labs-dev` repositories; (b) run one audit session per repository; (c) human-provided exports.
- **Recommended:** (a) — one scoped, read-only installation covering all org repos. Cheapest, and preserves the single-source-of-truth requirement.
- **Risk:** broader token increases blast radius if the sandbox is compromised → mitigate with read-only scopes and short expiry.
- **If deferred:** every ecosystem question stays unanswerable; the roadmap can only cover one product.
- **Work can continue independently:** yes — `salesos-grants` work is unblocked.

### `DEC-002` — Identity, SSO and tenancy for Grants · **HIGH (only if multi-customer is intended)**
- **Context:** HD-014 chose a shared key and no tenancy. If Grants is ever offered to more than one customer or via SalesOS SSO, this is insufficient.
- **Alternatives:** (a) keep HD-014 (trusted-operator single deployment); (b) add tenant keying + per-user identity (data model migration + auth integration); (c) keep the sidecar single-tenant but run one instance per customer with per-instance keys.
- **Recommended:** (a) now, and **explicitly (c)** as the multi-customer path, because it needs no schema migration and preserves the decided isolation story. (b) only if SalesOS SSO is mandated.
- **Risk of (b):** large migration on an unproven recovery path — should not be attempted before `G-T06`/`G-T10`.
- **If deferred:** the product cannot be marketed as multi-tenant. That is acceptable and should be stated explicitly.
- **Work can continue independently:** yes.

### `DEC-003` — Backup destination and retention policy · **MEDIUM**
- **Context:** `docs/RUNTIME-RECOVERY.md` requires off-host encrypted retention but specifies no destination, retention period or RPO/RTO.
- **Alternatives:** (a) HEL1-local snapshot + push to separate storage; (b) S3-compatible bucket with object lock; (c) second host via SSH.
- **Recommended:** (a)+(b): local snapshot for fast restore, object-lock bucket for durability. Note the 2026-10-23 root cause was **remote enumeration over SSH** — avoid making the primary path depend on remote `find` output.
- **Risk:** unencrypted or unapproved offsite copies would violate the documented security posture.
- **Work can continue independently:** yes (`G-T04`–`G-T06` are destination-agnostic).

### `DEC-004` — Log retention and PII policy · **MEDIUM**
- **Context:** `SALESOS_GRANTS_REQUEST_LOG=1` is enabled in `.env.production.example`; logs carry method/path/status/duration/`x-request-id` — no bodies or keys (verified). Company IDs may appear in paths.
- **Alternatives:** (a) keep as-is, no retention policy; (b) define retention + access control; (c) disable request logging in production.
- **Recommended:** (b) — 30-day retention, restricted access. Path-borne identifiers are low sensitivity but not zero.
- **Work can continue independently:** yes.

### `DEC-005` — Runner trigger policy · **MEDIUM**
- **Context:** `ci.yml` runs on `push` to **any** branch on a self-hosted runner with unverified isolation.
- **Alternatives:** (a) keep (maximum feedback, maximum exposure); (b) restrict to `main` + tags + PRs; (c) restrict to `main` + tags only.
- **Recommended:** (b) — preserves PR feedback while removing the "push any branch" path.
- **Risk:** contributors lose push-time CI signal on branches → they should open PRs (which is the governance model anyway per `AGENTS.md`).
- **Work can continue independently:** yes (Batch 1 item 4).

### `DEC-006` — PR #12 disposition · **MEDIUM**
- **Context:** importer is functionally complete but its source URLs and eligibility rules are unverified; merging would risk wrong funding advice.
- **Alternatives:** (a) keep draft until facts verified; (b) merge behind a default-off flag; (c) close and re-open later.
- **Recommended:** (a). (b) is tempting but catalog facts are the product's authority — a flag does not make wrong advice safe once it is in `main`.
- **Work can continue independently:** yes (it is off the GO path).

### `DEC-007` — Branch retirement approval · **LOW**
- **Context:** 14 branches carry zero unique files; one carries an orphaned doc.
- **Alternatives:** (a) archive-tag + delete; (b) keep indefinitely.
- **Recommended:** (a) after harvesting the one doc, with human approval.
- **Risk:** irreversible if an archive tag is skipped → the plan requires the tag first.
- **Work can continue independently:** yes.

### `DEC-008` — `MATTEX-SUITE` and `nova-release-v1.5` identity · **LOW**
- **Context:** both return 404 under both owners.
- **Alternatives:** renamed repository / deleted / never existed as repos (the latter may be a branch or release label).
- **Recommended:** human clarification; do not invent a row.
- **Work can continue independently:** yes.

### `DEC-009` — Version numbering · **LOW**
- **Context:** no tags exist; `package.json` says `0.3.0`.
- **Alternatives:** (a) tag `v0.4.0` at RC, `1.0.0` only when all gates pass (recommended); (b) jump to `1.0.0` at RC.
- **Recommended:** (a) — honest signalling that recovery/deployment gates are still open.
- **Work can continue independently:** yes.

## DEC-006 — `BL-003` is mitigated locally rather than left open (2026-10-29)

**Context.** Required checks on `main` need branch protection, which this plan does not
include (`/branches/main/protection` → 403). The Human's instruction was to resolve it
locally rather than wait for a subscription.

**Decision.** Build a merge gate that verifies evidence at the point of merge, and state
its limits instead of overstating it. Rejected alternatives: (a) leaving `BL-003` open
with no local control — the PR #11 accident would simply recur; (b) a git hook alone —
hooks are per-clone and trivially bypassed; (c) hard-coding the six context names —
they would silently go stale the next time the matrix changed.

**Consequences.** Every merge performed by an agent on this repo must go through
`npm run gate -- --pr N --merge` and paste the verdict. The gate is not a security
control against a determined actor; it is a check that makes the known accident hard.
`BL-003` stays open in its server-side form so the debt remains visible.
