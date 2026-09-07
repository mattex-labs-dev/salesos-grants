# Dokumentationsindex — `salesos-grants`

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
| Aktiv sessionscheckpoint | [`../.cursor/EXECUTION_STATUS.md`](../.cursor/EXECUTION_STATUS.md) |
| Produktens användning och publika yta | [`../README.md`](../README.md) |
| Arkitektur | [`ARCHITECTURE.md`](ARCHITECTURE.md) |
| Datakontrakt | [`DATA-MODEL.md`](DATA-MODEL.md) |
| Multi-agent-process | [`ai-development/MULTI_AGENT_WORKFLOW.md`](ai-development/MULTI_AGENT_WORKFLOW.md) |

Dessa filer ersätter behovet av parallella `CURRENT_STATE.md`,
`IMPLEMENTATION_STATUS.md`, `TECHNICAL_DEBT.md`, `OPTIMIZATION_BACKLOG.md`,
`DECISIONS_REQUIRED.md` och `ARENA_CHECKPOINT.md`:

- current state + implementation status: `docs/STATUS.md` och senaste Arena-audit;
- technical debt + prioriterad backlog: `TASKS.md` och senaste Arena-audit;
- decisions: `HUMAN-DECISIONS.md`;
- checkpoint: `.cursor/EXECUTION_STATUS.md`.

Skapa inte dubbla statusregister utan ett uttryckligt processbeslut.

## Current decision/design inputs

| Dokument | Status |
|---|---|
| [`design/salesos-host-contract.v1.md`](design/salesos-host-contract.v1.md) | **CURRENT PROPOSAL** — underlag till öppna HD-014, ingen live integration |
| [`design/t021-nordic-model-prereqs.v1.md`](design/t021-nordic-model-prereqs.v1.md) | **CURRENT INTENT, REMAPPED** — filnamnet är historiskt; canonical task-id är T-029 |

## Historical evidence — do not use as current status

| Område | Status / användning |
|---|---|
| [`ai-development/audits/`](ai-development/audits/) | **HISTORICAL, IMMUTABLE EVIDENCE** per audited SHA; senaste audit väljs efter datum |
| [`ai-development/archives/`](ai-development/archives/) | **HISTORICAL** taskregister; får inte användas för task selection |
| [`design/d11-nordic-catalog-investigation.v1.md`](design/d11-nordic-catalog-investigation.v1.md) | **HISTORICAL PLAN / PARTIALLY OUTDATED**; utfallet finns i HD-012 och T-029/T-024 |
| [`design/d11-hd012-decision-pack.md`](design/d11-hd012-decision-pack.md) | **SUPERSEDED IN PART**; note-only-rekommendationen avvisades av HD-012 |
| `design/d11-sources-{dk,no,fi}.md` | **SOURCE EVIDENCE SNAPSHOTS**; inte runtime eller fortsatt godkännande av ändrade fakta |
| [`design/catalog-freshness-2026-09.md`](design/catalog-freshness-2026-09.md) | **POINT-IN-TIME REPORT** från 2026-09-07 |
| [`design/september-watchlist-2026-09.md`](design/september-watchlist-2026-09.md) | **POINT-IN-TIME RESEARCH**; posterna är inte aktiva grants |
| [`background/bidragskartlaggning-formkok.md`](background/bidragskartlaggning-formkok.md) | **SENSITIVE INTERNAL HISTORICAL BACKGROUND**; package-exkluderad, inte current authority |

## Ändringsregel

Efter varje verifierad implementation-slice:

1. uppdatera `TASKS.md` med state och evidens;
2. prepend en kort snapshot i `docs/STATUS.md`;
3. uppdatera beteendedokument (`README`, `ARCHITECTURE`, `DATA-MODEL`) endast där
   implementationen faktiskt ändrats;
4. lämna daterade audits och archives orörda.
