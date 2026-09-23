# 13 — CI/CD audit

## Befintlig pipeline

`.github/workflows/ci.yml` kör vid push, PR mot main och manuell dispatch:

1. `actions/checkout@v4`
2. `actions/setup-node@v4`
3. `npm ci`
4. `npm run build`
5. `npm test`
6. CLI smoke

Matris: Node 20/22 × UTC/Europe-Stockholm/Pacific-Auckland (`.github/workflows/ci.yml:1-37`). `scripts/ci-local.sh` parsar denna YAML och reproducerar matrisen lokalt.

## CI-001 — HIGH — GitHub Actions kör inga steg

- **Evidence:** `gh run view 35523505676` för `main` commit `558fb...` den 2026-09-20 visade 6 failed matrix-jobb, vardera avslutad efter 2–3 sekunder med `steps: []`.
- **Observed behavior:** ingen checkout/install/build/test kördes av GitHub. Detta bekräftar blocker BL-014 snarare än ett projekttestfel.
- **Local counter-evidence:** `scripts/ci-local.sh --keep-logs 1` 2026-09-21 körde samma 6 kombinationer: **6 passed, 0 failed, 0 skipped**, **281 pass/0 fail/0 skip** och identiska TAP-resultat.
- **Impact:** ingen trovärdig hosted merge gate, inget release-signal och ingen verifierad branch protection.
- **Risk / effort:** HIGH / EXTERNAL/ADMIN.
- **Confidence:** HIGH.
- **Action:** repo/org-admin måste åtgärda Actions runner/billing/quota/policy, rerun på main och kräva de sex `build-test`-checkarna före release.

## Saknade CI/CD-steg

| Område | Status | Konsekvens |
|---|---|---|
| Hosted build/test | BROKEN | Se CI-001 |
| Typecheck | Indirekt via `tsc` build | IMPLEMENTED |
| Unit/API tests | IMPLEMENTED i workflow | Ej hostat körbara just nu |
| Integration/E2E browser | MISSING | Ingen riktig browser/proxy/production host-test |
| Migration test | NOT APPLICABLE idag | Krävs om DB införs |
| Dependency/SCA | MISSING i workflow | `npm audit` kördes manuellt i audit och var 0 sårbarheter |
| Secret scan | MISSING i workflow | Manuell current-tree scan clean; full history ej möjlig i shallow clone |
| SAST/license/SBOM | MISSING | Supply-chain/governance gap |
| Artifact/package smoke | PARTIAL | `npm pack --dry-run` kördes manuellt; ingen CI artifact |
| Deployment/rollback | MISSING | Ingen CD |
| Required checks policy | NOT VERIFIED | Dokumenterat admin-403/blocker |

## Supply-chain observation

- Runtime dependencies: **0**. Dev dependency tree: `typescript@5.9.3` (Apache-2.0), `@types/node@26.4.1` och `undici-types@8.3.0` (MIT).
- `npm audit --omit=dev --json` och full `npm audit --json` gav 0 low/moderate/high/critical vid audit.
- GitHub Actions använder mutable major tags `@v4`, inte commit SHA-pins. Detta är **CI-002 LOW** supply-chain hardening, inte en aktuell kompromiss.

## CI-002 — LOW — Actions är inte SHA-pinnade och security gates saknas

- **File:** `.github/workflows/ci.yml:23-25`.
- **Impact:** action-tag supply-chain och dependency/secrets regressions kan passera när Actions väl fungerar.
- **Action:** efter att CI-001 är löst: pin actions to reviewed SHAs, lägg `npm audit`, secret/SAST scan, pack/install smoke och eventuellt SBOM/license step.
- **Confidence:** HIGH.
