# Harvested: `docs/PRODUCTION-TODO.md`

> **Provenance:** recovered 2026-10-29 from branch `arena/01a0f67b-salesos-grants`
> (last commit 2026-10-02, GuyverX2) during branch retirement (audit task `G-T13`).
> That branch was the **only** one of 15 with unique content; everything else was
> already on `main`.
>
> **Status: HISTORICAL — partly superseded.** Kept because it records what the
> project believed "done" meant on 2026-10-02, which is useful history. Do **not**
> follow it as current instruction:
>
> | Its section | Current authority |
> |---|---|
> | "Åtgärda BL-014 / kör workflowen på nytt" | Done — six-job runs are green on `grants-zbook-isolated-02`. See `BLOCKERS.md` BL-014. |
> | "Bygg och kör produktionscontainern" | Still open, and now blocked on host permission (`BL-019`), not on CI. Use `.github/workflows/image.yml`. |
> | "DNS, TLS och reverse proxy" | Still open (`BL-005`/`G-T09`); runbook `docs/deployment/public-host-grants-salesos-se.v1.md`. |
> | "Verifiera produktionsprofilen med riktiga secrets" | Still open; see `.env.production.example` and `docs/RUNTIME-BACKUP-OPERATIONS.md`. |
> | Backup/recovery expectations | Superseded by `docs/RUNTIME-BACKUP-OPERATIONS.md`, which is narrower and evidence-based. |
>
> Original content follows verbatim.

---

# Produktions-TODO — SalesOS Grants

> Senast uppdaterad: 2026-10-02
>
> Detta är en genomförandechecklista, inte ett alternativt task-register. Uppgiftstillstånd och ägarskap ska registreras i [`TASKS.md`](../TASKS.md). Human-/infra-beslut ska registreras i [`HUMAN-DECISIONS.md`](../HUMAN-DECISIONS.md) och [`BLOCKERS.md`](../BLOCKERS.md).

## Definition of done

Systemet kan betraktas som färdigställt när alla punkter nedan är verifierade med faktisk drift- eller CI-evidens. Kodbasen är redan lokalt verifierad; återstående arbete är huvudsakligen deployment, externa beslut och integration mot värdsystemet.

## P0 — blockerande före publik produktion

- [ ] **Åtgärda GitHub Actions-blockeringen BL-014.**
  - Human/admin höjer eller korrigerar repository-/konto-billing och runner-konfiguration.
  - Kör workflowen på nytt och verifiera alla sex matrix-jobb.
  - Konfigurera branch protection/required checks först efter en grön hosted körning.
  - Stäng BL-014 och därefter BL-003 med run-id och check-namn som evidens.

- [ ] **Bygg och kör produktionscontainern.**
  - Kör `docker build -t salesos-grants .`.
  - Kör `docker compose -f compose.production.yml config`.
  - Starta med `docker compose -f compose.production.yml up -d --build`.
  - Verifiera `/health/live`, `/health/ready`, `/health`, `/v1/contract` och graceful shutdown.
  - Kontrollera att processen kör som `node`, att runtime-volymen är skrivbar och att image-lagret inte innehåller secrets.

- [ ] **Konfigurera DNS, TLS och reverse proxy för `grants.salesos.se`.**
  - DNS pekar på rätt ingress.
  - TLS-certifikat är aktivt och förnyelse är verifierad.
  - Reverse proxy vidarebefordrar endast avsedda headers och använder HTTPS externt.
  - Backend exponeras inte direkt mot internet; Compose-porten ska fortsatt vara loopback-bunden.
  - Följ runbooken [`docs/deployment/public-host-grants-salesos-se.v1.md`](deployment/public-host-grants-salesos-se.v1.md).

- [ ] **Verifiera produktionsprofilen med riktiga secrets via secret manager.**
  - Sätt `SALESOS_GRANTS_API_KEY` från secret manager, aldrig i `.env` i Git.
  - Sätt exakt samma `SALESOS_GRANTS_PUBLIC_ORIGIN` och `SALESOS_GRANTS_CORS_ORIGIN`.
  - Sätt `SALESOS_GRANTS_WEBHOOK_IP_POLICY=block-private`.
  - Kontrollera att `SALESOS_GRANTS_LIVE_DISPATCH_ENABLED=0` tills dispatch är godkänd.
  - Kontrollera att host adapter och runtime writes är av tills värdintegrationen är klar.

## P1 — färdigställ produktionsdrift

- [ ] **Bestäm och dokumentera auktoritativ persistence.**
  - Human beslutar enligt HD-014 om lokal runtime-state får användas i produktion eller ska ersättas av SalesOS/CRM-persistence.
  - Dokumentera databas, migrationsstrategi, backup, restore, retention och åtkomstmodell.
  - Om extern persistence väljs: skapa ett task i `TASKS.md`, implementera adapter via befintlig host boundary och lägg till integrationstester.

- [ ] **Verifiera host adapter mot verkligt värdsystem.**
  - Kör `node lib/cli.js host-contract --verify` i targetmiljön.
  - Matcha contract digest och kompatibilitetsregel mot värden.
  - Verifiera tenant-/organisationskontext, object-level permissions och felhantering end-to-end.
  - Aktivera `SALESOS_GRANTS_HOST_ADAPTER_ENABLED=1` först efter verifierad kontraktsmatchning.

- [ ] **Färdigställ webhook-/dispatchkanalen.**
  - Namnge och verifiera tillåtna webhook-hosts i `SALESOS_GRANTS_WEBHOOK_HOSTS`.
  - Testa dry-run, lyckat utskick, timeout, 429/5xx-retry, permanent 4xx, DNS-fel och idempotent omkörning.
  - Lägg till dead-letter/operatörsrutin för upprepade misslyckanden.
  - Slå på `SALESOS_GRANTS_LIVE_DISPATCH_ENABLED=1` först efter Human-godkännande och driftstest.

- [ ] **Säkerställ driftobservability.**
  - Samla stderr JSON-loggar centralt.
  - Larma på readiness-fel, 5xx, rate limiting, katalogfel och dispatch-fel.
  - Bestäm retention och åtkomst till loggar; kontrollera att API-nycklar och tokens aldrig loggas.
  - Lägg till extern uptime-/readiness-monitorering.

- [ ] **Verifiera backup och recovery.**
  - Testa backup av runtime-volymen.
  - Testa återställning från `state.json.bak` och från full volymbackup.
  - Dokumentera RPO/RTO och vem som får genomföra recovery.

## P2 — produkt- och kvalitetsarbete

- [ ] **Kalibrera scoring med verkliga utfall.**
  - Blockeras av T-014 och verkliga, godkända utfallsdata.
  - Definiera datakvalitet, tenant-scope och rollback innan modellvikter ändras.

- [ ] **Ta beslut om ytterligare produktomfattning.**
  - T-016/T-017: språkstöd och eventuell AI-autofyllning kräver explicit produktbeslut.
  - Regional Finland-katalog kräver ny källverifiering, regionvokabulär och Human facts review.
  - Lägg inte in nya grant-fakta utan verifierade primärkällor och HD-beslut.

- [ ] **Kör extern säkerhets- och dependency-review.**
  - `npm audit` är grönt lokalt, men gör separat SCA-/container scanning i deploymentplattformen.
  - Kör secret scanning på GitHub och image scanning på den byggda containern.
  - Gör penetrationstest av public host, webhook-endpoints och API-key-flödet före extern exponering.

- [ ] **Lägg till browser-/E2E-test i targetmiljön.**
  - Verifiera unlock-flow, key-protected API, downloads, accessibility, mobil layout och auth-expiration bakom reverse proxy.
  - Testa samma-origin CORS och CSP från den riktiga publika origin.

## P3 — efter första stabila release

- [ ] Mät verklig query-/request-prestanda innan ytterligare optimeringar görs.
- [ ] Utvärdera extern metrics/tracing-integration om in-memory metrics inte räcker.
- [ ] Planera dependencyuppdateringar selektivt och med separat regressionstest.
- [ ] Ta bort eller arkivera gamla blocker-/statusnoteringar först när respektive ägare har verifierat dem.
- [ ] Gör en ny full audit efter första produktionsexponeringen och uppdatera `docs/STATUS.md` med faktisk drift-evidens.

## Redan verifierat lokalt

```text
npm ci                         PASS
npm run lint                   PASS
npm run typecheck              PASS
npm run audit                 PASS — 0 vulnerabilities
npm test                       335 passed / 0 failed
npm run coverage               PASS — 95.29 / 86.03 / 93.47
npm run openapi:check          PASS — 30 paths
ci-local                      6/6 PASS
```
