# 09 — Frontend and UX audit

## Faktisk frontend

| Del | Observation | Status |
|---|---|---|
| Teknologi | Vanilla JS i en fil (`web/app.js`, ~51 kB), HTML/CSS utan build-step. | IMPLEMENTED |
| Routes | Hash routes för home/catalog/grant/match/draft/strategy/watch/pipeline/company. | IMPLEMENTED |
| State | Ett globalt `state`-objekt, fetch-driven refresh; ingen router/store-lib. | IMPLEMENTED / enkel |
| API | Relativa URLs, API-key i header, key-aware downloads. | IMPLEMENTED |
| Forms | Onboarding, profil, pipeline status/belopp/checklist, unlock. | IMPLEMENTED |
| Loading/errors | Global toast och unlock handling; flera fetches fångas generiskt. | PARTIAL |
| Empty state | Packaged install utan companies visar onboarding. | IMPLEMENTED / testad |
| Responsivitet | CSS breakpoints vid 980/640 px. | IMPLEMENTED, ej manuellt browserverifierad i denna audit |
| Tillgänglighet | Labels, buttons och viss alt/aria finns. | PARTIAL |

## UI som ser färdig ut men har begränsningar

| Yta | Faktiskt backendbeteende | Bedömning |
|---|---|---|
| ”Sju agentroller” | Samma synkrona katalog/regelmotor; ingen agentloop, minne, tools eller autonomi. | Label/produktcopy bör förtydligas. |
| Pipeline | Sparar i lokal JSON-fil, inte SalesOS/CRM och utan audit/roles. | Demo-ready, inte customer workflow-ready. |
| Watcher | Visar deadline/freshness på fetch. | Ingen automation/push/cron. |
| Unlock | Hanterar en shared API key. | Inte user login eller tenant security. |
| Draft | Deterministisk markdown, inte AI-genererat. | Positivt för spårbarhet; copy ska inte antyda LLM. |

## Säker rendering

- All render bygger på `innerHTML`, men dynamiska strängar passar normalt genom `esc()` (`web/app.js:242`, exempel `504-700`, root render `752-755`).
- Katalog-URL:er valideras server-side och HTML-attribut escap:as; länkar använder `rel="noopener"`.
- CSP har `script-src 'self'` och ingen `unsafe-inline` (`src/api/server.ts:272-298`).
- Detta är **STATICALLY VERIFIED**, inte ett fullständigt browser-fuzz-test.

## UX-findingar

### UX-001 — LOW — Tillgänglighet och error-state är endast basnivå

- **File:** `web/app.js`, `web/styles.css`.
- **Evidence:** labels och `alt` finns, men ingen ARIA-live-region för async errors/toasts, ingen dokumenterad keyboard/focus-management vid hash-route/render och inga automatiserade accessibility-tester hittades. `root.innerHTML` ersätter hela vyn vid varje render (`752-755`).
- **Impact:** screen reader-/tangentbordsanvändare kan tappa fokus eller missa statusmeddelanden.
- **Confidence:** MEDIUM (statisk granskning; ingen assistive-tech-manualtest).
- **Action:** lägg fokus till sidrubrik efter routebyte, `aria-live` för toast/loading/error och kör axe/Playwright accessibility-smoke efter att säkerhetsgrunden är klar.

### UX-002 — LOW — Brand drift är dokumenterad men olöst

- **File:** `web/styles.css` kontra `branding/tokens/brand-tokens.json`; `docs/status/decisions-required.md` D-04.
- **Observed behavior:** shipped console använder pine/guldpalett medan branding-dokumentet anger annan SalesOS palette.
- **Impact:** inkonsekvent produktidentitet, ingen funktionsrisk.
- **Confidence:** HIGH.
- **Action:** vänta på host-shell beslut; undvik churn innan dess.

## Verifierade UI-tester

`console-auth.test.mjs`, `console-empty-state.test.mjs` och `console-style-policy.test.mjs` passerade i alla sex lokala CI-matrisjobb. De täcker key prompt/storage, empty state och CSP/style-policy, men ersätter inte en riktig headless-browser E2E med nätverk/layout/a11y.
