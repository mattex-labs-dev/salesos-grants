# DECISION-20261103-001 — Limit Grants coverage to application source

**Date:** 2026-11-03
**Status:** ACTIVE
**Applies to:** `salesos-grants`, PR #32, `package.json` script `coverage`
**Supersedes:** No earlier architectural decision; documents a correction to the local Node 22 coverage accounting.

## Problem

The Node 22 `build-test` matrix reported 570 passing functional tests yet local coverage failed with 51.70% line, 69.87% branch and 47.00% function coverage. The coverage report unexpectedly included system-packaged npm modules from `/usr/share/nodejs` loaded by subprocesses. Those external files are not part of SalesOS Grants and are not maintained or tested by this repository.

## Decision

Add the precise exclusion `--test-coverage-exclude=**/usr/share/nodejs/**` to the existing Node `--test` coverage invocation. Retain the existing source/test exclusions and thresholds unchanged:

- Lines: 90%
- Branches: 80%
- Functions: 90%

Do not globally disable coverage, skip tests, exclude application directories or reduce thresholds. System npm library code is not a meaningful component of the app's coverage denominator.

## Evidence and verification

ZBOOK, Node 22: direct `node --test --experimental-test-coverage` with the system-library exclusion produced 92.56% line, 81.69% branch and 92.18% function coverage (all requirements satisfied). All 570 functional tests passed. GitHub Actions CI for PR #32 head `b90e12406d5ea64b0a95fe660c272c754f1f13d7`: six `build-test` jobs across Node 20/22 and UTC, Europe/Stockholm and Pacific/Auckland completed successfully (workflow run 41558243677). The independent documentation gate initially failed (workflow run 41558243510) with `Changed=1 material=1 docs=0 exception=0`; this document resolves that evidence gap.

## Operational and release implications

This affects only test-coverage measurement. It does not enable dispatch, change live Grants credentials, weaken authorization, or authorize HEL1 deployment. Release approval still requires all relevant quality and operational gates. Preserve the canonical node roles: MATTEX=development, ZBOOK=verification, HEL1=live.
