# 18 — Cross-repository reuse

## Scope limitation

**NOT VERIFIED across organisation repositories.** Auditmiljön innehöll endast checkouten `GuyverX2/salesos-grants`; inga sibling repos eller shared-package registry kunde inspekteras. Påståenden om befintlig org-funktionalitet vore därför spekulation.

## Kandidater att återanvända från detta repo

| Capability | Källa | Rekommenderad användning |
|---|---|---|
| Deterministisk grants-engine | `src/engine/*`, `src/catalog.ts`, `src/profile.ts` | Återanvänd via stateless host adapter, inte copy/paste. |
| Host contract | `src/host/adapter.ts`, `src/host/contract.ts` | SalesOS host importerar/versionspinnar adapter. |
| Bilingual/localized types | `src/types.ts`, `src/i18n.ts` | Återanvänd endast om organisationen saknar en bredare standard. |
| Capability parsing | `src/capabilities.ts` | Kan vara mall, men inventera central feature-flag standard först. |
| Runtime state/locks | `src/persist.ts` | **Inte** som shared prod persistence; behåll endast för demo/local. |
| Webhook IP classifier | `src/engine/webhook-policy.ts` | Möjlig lågnivååteranvändning, men central egress gateway är bättre. |

## Funktioner som bör sökas i ekosystemet innan ny kod

| Funktion | Rekommendation |
|---|---|
| Auth/RBAC/tenant context | MÅSTE återanvändas från SalesOS identity/auth service om den finns. Bygg inte en ny shared-key usermodell här. |
| Audit logging/metrics/tracing | MÅSTE använda organisationens observability baseline om den finns. |
| Secret management/provider routing | Återanvänd central secret manager och eventuell LLM gateway innan OpenCode används brett. |
| Notifications/job queue | Återanvänd central queue/email/webhook dispatcher; ersätt HTTP-bound dispatch. |
| CRM persistence | SalesOS ska vara system of record enligt adapterdesign; skapa ingen parallell grants-CRM. |
| Shared UI shell/components | Vänta på host-shell beslut; konsolens branding skiljer sig från package tokens. |

## Reuse beslut

| Område | Klassning | Motivering |
|---|---|---|
| Engine + adapter | KEEP / REUSE | Smal, testad, deterministisk domain boundary. |
| JSON runtime som prod-data | DEPRECATE för production | Riskerar drift och data-drift. |
| Webhook transport | MERGE med central notification/egress service | Behöver governance, queue, signing och audit. |
| OpenCode wrapper | MERGE/REPLACE om central AI-router finns | Undvik parallella provider/secrets/cost controls. |
| SPA styling | KEEP temporärt | Restyle inte före host UI-beslut. |

## Nästa verifieringssteg

När portföljaccess finns: skapa en matris mot SalesOS auth, CRM, notifications, AI gateway, observability och UI packages. Jämför owner, contract version, security posture, integration cost och data classification innan implementation. Detta auditresultat är utformat för att kunna ingå i den matrisen.
