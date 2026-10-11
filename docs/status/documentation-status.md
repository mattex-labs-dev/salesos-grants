# Documentation status index — `salesos-grants`

> **Documentation status:** UP TO DATE
> **Reviewed:** 2026-10-11

Canonical index of every significant Markdown file in the repository. Use it to decide
**which documents may be trusted as current instructions** before acting.

## How to read this

| State | Meaning |
|---|---|
| `UP TO DATE` | accurately describes the current repository; authoritative for its scope |
| `DONE` | was an implementation task/prompt/checklist whose work is completed — not an active instruction |
| `OUTDATED` | contains materially wrong or superseded information — do not follow it |
| `HISTORICAL` | retained for context/evidence only; never a source of truth |
| `REQUIRES VERIFICATION` | not yet re-verified against code in this pass; treat with care |

Precedence rule: **code and passing tests beat documentation.** If a document and
`src/**` or `test/**` disagree, the code wins and the document is a defect.

## 1. Source of truth

| File | Status | Last reviewed | Canonical? | Action |
|---|---|---|---|---|
| [`../../README.md`](../../README.md) | UP TO DATE | 2026-09-11 | Yes (product surface) | none |
| [`../../AGENTS.md`](../../AGENTS.md) | UP TO DATE | 2026-09-11 | Yes (agent rules) | none |
| [`../../TASKS.md`](../../TASKS.md) | UP TO DATE | 2026-09-11 | Yes (task registry) | none |
| [`../../BLOCKERS.md`](../../BLOCKERS.md) | UP TO DATE | 2026-09-11 | Yes (blockers) | none |
| [`../../HUMAN-DECISIONS.md`](../../HUMAN-DECISIONS.md) | UP TO DATE | 2026-09-11 | Yes (decisions `HD-NNN`) | none |
| [`../STATUS.md`](../STATUS.md) | UP TO DATE | 2026-09-11 | Yes (state snapshot) | none |
| [`../README.md`](../README.md) | UP TO DATE | 2026-09-11 | Yes (doc index) | none |
| [`../ARCHITECTURE.md`](../ARCHITECTURE.md) | UP TO DATE | 2026-09-11 | Yes (architecture) | none |
| [`../DATA-MODEL.md`](../DATA-MODEL.md) | UP TO DATE | 2026-09-11 | Yes (data contract) | none |
| [`../ai-development/MULTI_AGENT_WORKFLOW.md`](../ai-development/MULTI_AGENT_WORKFLOW.md) | UP TO DATE | 2026-09-11 | Yes (process) | none |
| [`../../.cursor/EXECUTION_STATUS.md`](../../.cursor/EXECUTION_STATUS.md) | UP TO DATE | 2026-09-11 | Session scratch only | none |

## 2. Status registers created 2026-09-11

These five files are **derived registers**, not competing authorities:

- governance facts stay in `HUMAN-DECISIONS.md` / `BLOCKERS.md` / `TASKS.md`;
- this index only points at them and adds product/technical questions that have not
  been raised as `HD-` items yet.

| File | Status | Canonical? | Scope |
|---|---|---|---|
| [`documentation-status.md`](documentation-status.md) | UP TO DATE | Yes | this index |
| [`decisions-required.md`](decisions-required.md) | UP TO DATE | Derived | open decisions + questions needing a Human call |
| [`production-optimization-backlog.md`](production-optimization-backlog.md) | UP TO DATE | Derived | prioritised candidate work (promoted to `TASKS.md` when scheduled) |
| [`technical-debt.md`](technical-debt.md) | UP TO DATE | Derived | meaningful debt that costs reliability/speed |
| [`optimization-progress.md`](optimization-progress.md) | HISTORICAL SESSION REPORT | 2026-10-11 | archived queue snapshots; current state is in `docs/STATUS.md`/`BLOCKERS.md` |

## 3. Historical evidence — never current instructions

Canonical copies under [`../archive/completed/`](../archive/completed/); pointer stubs remain at the old paths.

| File | Status | Last reviewed | Note |
|---|---|---|---|
| [`../archive/completed/audits/2026-09-05-arena-audit-01.md`](../archive/completed/audits/2026-09-05-arena-audit-01.md) | HISTORICAL | 2026-09-11 | immutable audit of `7141a6e` |
| [`../archive/completed/audits/2026-09-07-arena-audit-02.md`](../archive/completed/audits/2026-09-07-arena-audit-02.md) | HISTORICAL | 2026-09-11 | immutable audit of `a84cd6e` |
| [`../archive/completed/audits/2026-09-07-arena-audit-03.md`](../archive/completed/audits/2026-09-07-arena-audit-03.md) | HISTORICAL | 2026-09-11 | immutable audit of `2dc7f37` |
| [`../archive/completed/archives/TASKS-legacy-2026-09-07.md`](../archive/completed/archives/TASKS-legacy-2026-09-07.md) | HISTORICAL / DONE | 2026-09-11 | pre-reset task register; never used for task selection |
| [`../archive/completed/development-intelligence/`](../archive/completed/development-intelligence/) | HISTORICAL | 2026-09-11 | 2026-09-09 development-source / reuse / competitive pack |
| [`../background/bidragskartlaggning-formkok.md`](../background/bidragskartlaggning-formkok.md) | HISTORICAL (sensitive) | 2026-09-11 | customer background, package-excluded per HD-001; not product authority |

## 4. Design and research documents

| File | Status | Last reviewed | Action |
|---|---|---|---|
| [`../design/salesos-host-contract.v1.md`](../design/salesos-host-contract.v1.md) | HISTORICAL (decision pack) | 2026-10-11 | options retained for history; HD-014 selected standalone and no live integration |
| [`../design/salesos-host-adapter.v1.md`](../design/salesos-host-adapter.v1.md) | UP TO DATE (dormant contract) | 2026-10-11 | T-051 adapter exists behind default-OFF flags; HD-014 keeps it disabled |
| [`../deployment/public-host-grants-salesos-se.v1.md`](../deployment/public-host-grants-salesos-se.v1.md) | UP TO DATE (code-side runbook) | 2026-10-11 | Standalone model; DNS/TLS/proxy, backup/restore and monitoring remain operator work and are not verified here. |
| [`../integration/T-054.md`](../integration/T-054.md) | UP TO DATE (integration artifact) | 2026-09-18 | T-054: the style-policy cleanup — utilities + width buckets, `style-src` without `'unsafe-inline'`, 6 tests + 7 mutation checks, and the two rendering changes it documents. |
| [`../integration/T-053.md`](../integration/T-053.md) | UP TO DATE (integration artifact) | 2026-09-18 | T-053: why the console was unusable on a key-protected deployment, the key/storage model, 10 tests + 6 mutation checks + an end-to-end probe of the real console against a real server. |
| [`../integration/T-052.md`](../integration/T-052.md) | UP TO DATE (integration artifact) | 2026-09-18 | T-052: response policy, public-origin config, the measured malformed-`Host` crash and its fix, 12 tests + 7 mutation checks + live probes. |
| [`../integration/T-051.md`](../integration/T-051.md) | UP TO DATE (integration artifact) | 2026-09-17 | T-051 files/contracts/flags/tests/limitations/merge order |
| [`../HD-014-status-v1.md`](../HD-014-status-v1.md) | UP TO DATE (canonical summary) | 2026-10-11 | HD-014 resolved for restricted standalone sidecar; no live integration or dispatch |
| [`../HD-014-reservations-v1.md`](../HD-014-reservations-v1.md) | UP TO DATE (future integration guard) | 2026-10-11 | T-051 flags/adapter remain dormant; no DB migration or host wiring authorized |
| [`../archive/completed/design/d11-sources-dk.md`](../archive/completed/design/d11-sources-dk.md) | HISTORICAL (source snapshot) | 2026-09-11 | evidence for the encoded DK row; not a runtime source |
| [`../archive/completed/design/d11-sources-no.md`](../archive/completed/design/d11-sources-no.md) | HISTORICAL (source snapshot) | 2026-09-11 | evidence for the encoded NO rows |
| [`../archive/completed/design/d11-sources-fi.md`](../archive/completed/design/d11-sources-fi.md) | HISTORICAL (source snapshot) | 2026-09-11 | evidence for the encoded FI rows |
| [`../archive/completed/design/d11-sources-second-batch.md`](../archive/completed/design/d11-sources-second-batch.md) | DONE | 2026-09-11 | HD-015 decided; batch encoded in T-036 |
| [`../archive/completed/design/d11-nordic-catalog-investigation.v1.md`](../archive/completed/design/d11-nordic-catalog-investigation.v1.md) | HISTORICAL / PARTIALLY OUTDATED | 2026-09-11 | outcome in HD-012 + T-029/T-024/T-036 |
| [`../archive/completed/design/d11-hd012-decision-pack.md`](../archive/completed/design/d11-hd012-decision-pack.md) | SUPERSEDED IN PART | 2026-09-11 | note-only recommendation rejected by HD-012 |
| [`../archive/completed/design/t021-nordic-model-prereqs.v1.md`](../archive/completed/design/t021-nordic-model-prereqs.v1.md) | DONE | 2026-09-11 | remapped to T-029, merged in PR #8 |
| [`../archive/completed/design/catalog-freshness-2026-09.md`](../archive/completed/design/catalog-freshness-2026-09.md) | OUTDATED (point-in-time) | 2026-09-11 | superseded by `node lib/cli.js freshness` / `GET /v1/freshness` (T-039) |
| [`../archive/completed/design/september-watchlist-2026-09.md`](../archive/completed/design/september-watchlist-2026-09.md) | HISTORICAL (point-in-time research) | 2026-09-11 | not active catalog rows; re-check before reuse |

## 5. Branding package

| File | Status | Last reviewed | Note |
|---|---|---|---|
| [`../../branding/README.md`](../../branding/README.md) | UP TO DATE | 2026-09-11 | package inventory |
| [`../../branding/BRAND_GUIDE.md`](../../branding/BRAND_GUIDE.md) | REQUIRES VERIFICATION | 2026-09-11 | design intent for the future host shell; **not applied** to `web/` (console uses its own pine/gold palette). See `decisions-required.md` D-04. |
| [`../../branding/docs/UI_IMPLEMENTATION.md`](../../branding/docs/UI_IMPLEMENTATION.md) | REQUIRES VERIFICATION | 2026-09-11 | component list assumes a SalesOS platform shell that does not exist in this repo (HD-014) |

## 6. Maintenance rule

Every batch of work that changes behaviour must, in the same change:

1. update the affected document(s),
2. update this index (status + reviewed date),
3. update `TASKS.md` and prepend a `docs/STATUS.md` snapshot,
4. refresh `decisions-required.md` and `production-optimization-backlog.md`.
