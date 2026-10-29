# Official sources — production release gates

Status: **NO-GO** for automated catalog publication. This document is a release checklist, not an authorization to deploy.

## Verified local evidence
- Branch: `feat/official-grants-sources`; PR #12 is draft.
- Local six-job Node 20/22 × UTC/Europe-Stockholm/Pacific-Auckland matrix: 349 tests per job, all passed.
- Vinnova read-only snapshot and staging normalization exist. No production catalog write path is implemented.

## Required before merge and deployment
1. Register the official-source integration in `TASKS.md` with a single implementation owner, acceptance criteria and independent review.
2. Verify the Vinnova per-round public URL, date semantics, payload provenance and source terms. Do not assume a constructed API URL is a valid public landing page.
3. Confirm EU Funding & Tenders official API endpoint, authentication, pagination, schema, limits and terms against its official documentation; add a fixture-backed adapter.
4. Implement strict source schema validation, deduplication, pagination, time-zone and deadline tests, retry/backoff and stale-source detection.
5. Keep unverified eligibility out of recommendations and public 'open now' listings. A missing rule is not proof of eligibility.
6. Stage into a separate versioned directory. Validate the complete candidate catalog before atomic promotion; never overwrite curated entries. Failure must leave active catalog unchanged.
7. Run staging API and console smoke tests with an explicit unprivileged API request returning 401, and check all capability flags remain disabled.
8. Record production backup, an isolated restore, a reversible rollout and a tested rollback. Preserve previous release and data snapshots.
9. Verify GitHub hosted CI and required review; obtain final release GO under `AGENTS.md` before merging.
10. After deployment, check HTTPS certificate, `/health/ready`, catalog counts and both unauthorized endpoints. Roll back on any regression.

## Safety
- No live dispatch, runtime writes, host adapter, credential changes, or production data writes are authorized by this checklist.
- Current deployment must not be described as containing a live official-source integration until the promoted release and public API are independently verified.
