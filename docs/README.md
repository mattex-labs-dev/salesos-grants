# Dokumentationsindex — `salesos-grants`

> **Documentation status:** UP TO DATE
> **Reviewed:** 2026-09-27

Detta index skiljer **current source of truth** från historiska audits, planer och
källunderlag. Kod och verifierbara tester väger alltid tyngre än dokumentation.

## Canonical current documents

| Fråga | Canonical fil |
|---|---|
| Hur agenter får arbeta | [`../AGENTS.md`](../AGENTS.md) |
| Vad som är nästa uppgift / implementation backlog | [`../TASKS.md`](../TASKS.md) |
| Aktiva blockers | [`../BLOCKERS.md`](../BLOCKERS.md) |
| Human-beslut | [`../HUMAN-DECISIONS.md`](../HUMAN-DECISIONS.md) |
| Nuvarande repository-/teststatus | [`STATUS.md`](STATUS.md) |
| **Aktiv utvecklingsplan (systemkarta + faser)** | [`DEVELOPMENT-PLAN.md`](DEVELOPMENT-PLAN.md) |
| Aktiv sessionscheckpoint | [`../.cursor/EXECUTION_STATUS.md`](../.cursor/EXECUTION_STATUS.md) |
| Produktens användning och publika yta | [`../README.md`](../README.md) |
| Arkitektur | [`ARCHITECTURE.md`](ARCHITECTURE.md) |
| Driftsättning (publik värd `grants.salesos.se`) | [`deployment/public-host-grants-salesos-se.v1.md`](deployment/public-host-grants-salesos-se.v1.md) |
| Datakontrakt | [`DATA-MODEL.md`](DATA-MODEL.md) |
| Multi-agent-process | [`ai-development/MULTI_AGENT_WORKFLOW.md`](ai-development/MULTI_AGENT_WORKFLOW.md) |
| **Status per Markdown-fil** | [`status/documentation-status.md`](status/documentation-status.md) |
| **Öppna beslut** | [`status/decisions-required.md`](status/decisions-required.md) |
| **Vad som väntar på ett Human-svar** | [`status/answers-needed-2026-09-18.md`](status/answers-needed-2026-09-18.md) |
| **Optimeringsbacklog** | [`status/production-optimization-backlog.md`](status/production-optimization-backlog.md) |
| **Teknisk skuld** | [`status/technical-debt.md`](status/technical-debt.md) |
| **Optimeringsrapport** | [`status/optimization-progress.md`](status/optimization-progress.md) |
| **Integrationsgräns (host)** | [`design/salesos-host-adapter.v1.md`](design/salesos-host-adapter.v1.md) |
| **Integrationsartefakter per task** | [`integration/`](integration/) |

### Processbeslut 2026-09-11 (Human): fem register under `docs/status/`

Human begärde uttryckligen centrala register för dokumentationsstatus, beslut, backlog,
skuld och framsteg. De är **härledda register**, inte parallella auktoriteter — ägarskapet
är fastlagt så att inget faktum finns på två ställen:

| Register | Äger | Duplicerar **inte** |
|---|---|---|
| `status/documentation-status.md` | status per Markdown-fil | — |
| `status/decisions-required.md` | index över öppna beslut + frågor som ännu inte blivit `HD-` | beslutstexten (den finns bara i `HUMAN-DECISIONS.md`) |
| `status/production-optimization-backlog.md` | kandidatarbete med värde/insats | `TASKS.md` (uppgifter lyfts dit när de schemaläggs) |
| `status/technical-debt.md` | meningsfull skuld | — |
| `status/optimization-progress.md` | sessionsrapport | `docs/STATUS.md` (löpande snapshot) |

Dessa filer ersätter behovet av parallella `CURRENT_STATE.md`,
`IMPLEMENTATION_STATUS.md`, `TECHNICAL_DEBT.md`, `OPTIMIZATION_BACKLOG.md`,
`DECISIONS_REQUIRED.md` och `ARENA_CHECKPOINT.md`:

- current state + implementation status: `docs/STATUS.md` (historiska Arena-audits: `docs/archive/completed/audits/`);
- technical debt + prioriterad backlog: `TASKS.md` och
  `status/production-optimization-backlog.md`;
- decisions: `HUMAN-DECISIONS.md` (+ index i `status/decisions-required.md`);
- checkpoint: `.cursor/EXECUTION_STATUS.md`.

Skapa inte ytterligare statusregister utan ett nytt uttryckligt processbeslut.

## Current decision/design inputs

| Dokument | Status |
|---|---|
| [`design/salesos-host-contract.v1.md`](design/salesos-host-contract.v1.md) | **DECISION PACK** — underlag till HD-014 (DECIDED 2026-09-16, option B); beskriver lägen A/B/C |
| [`design/salesos-host-adapter.v1.md`](design/salesos-host-adapter.v1.md) | **CURRENT CONTRACT** — implementerat i T-051 bakom flaggor som default är OFF; ingen live-koppling |
| [`integration/T-051.md`](integration/T-051.md) | **INTEGRATION ARTIFACT** — T-051: filer, kontrakt, flaggor, tester, kända begränsningar, merge-ordning |

## Historical evidence — do not use as current status

Completed audits, development-intelligence packs, legacy task registers, and finished design
snapshots live under **[`archive/completed/`](archive/completed/)** (pointer stubs remain at the
old paths). Index: [`archive/completed/README.md`](archive/completed/README.md).

| Område | Status / användning |
|---|---|
| [`archive/completed/audits/`](archive/completed/audits/) | **HISTORICAL, IMMUTABLE EVIDENCE** — Arena audits per audited SHA |
| [`archive/completed/development-intelligence/`](archive/completed/development-intelligence/) | **HISTORICAL** 2026-09-09 reuse / competitive / vendor pack |
| [`archive/completed/archives/`](archive/completed/archives/) | **HISTORICAL** taskregister; får inte användas för task selection |
| [`archive/completed/design/`](archive/completed/design/) | **HISTORICAL / DONE** D11 sheets, freshness/watchlist, superseded packs, T-029 prereqs |
| [`background/bidragskartlaggning-formkok.md`](background/bidragskartlaggning-formkok.md) | **SENSITIVE INTERNAL HISTORICAL BACKGROUND**; package-exkluderad, inte current authority |

## Ändringsregel

Efter varje verifierad implementation-slice:

1. uppdatera `TASKS.md` med state och evidens;
2. prepend en kort snapshot i `docs/STATUS.md`;
3. uppdatera beteendedokument (`README`, `ARCHITECTURE`, `DATA-MODEL`) endast där
   implementationen faktiskt ändrats;
4. lämna daterade audits/archives under `archive/completed/` orörda (stubs på gamla sökvägar får uppdateras).
