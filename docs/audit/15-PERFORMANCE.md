# 15 — Performance audit

## Mätning

Ingen load-/profilingbenchmark fanns i repositoryt. Följande är därför **potentiella risker från verifierade kodvägar**, inte uppmätta flaskhalsar. Den enda runtime-mätningen var funktionell lokal smoke och in-memory route metrics.

## Observationer

| ID | Observation | Evidens | Risk | Bedömning |
|---|---|---|---|---|
| PERF-001 | Sync file I/O för state | `fs.readFileSync` och `listCompanies/listApplications` i request paths | Event loop blockering när state/värde växer | MEDIUM potential |
| PERF-002 | Dispatch är sekventiell och request-bound | `for (const p of previews)` + upp till 3×5s timeout | många dåliga hooks kan ge lång HTTP latency | MEDIUM potential |
| PERF-003 | Matchning är full catalog per request | `matchGrants` map/sort av alla grants | idag 22 rows låg risk; skalar med catalog/profile | LOW potential |
| PERF-004 | Katalogreload pollar signature i request path | mtime/size scan enligt intervall | låg idag, kan ge extra IO vid många filer | LOW potential |
| PERF-005 | API har inga list bounds/pagination för companies/applications | whole arrays returneras | stora payloads/minne i framtiden | MEDIUM potential |

## Evidens och rekommendation

### PERF-001 / PERF-002 — MEDIUM

- **Files:** `src/persist.ts:595-604`, `src/api/server.ts:840-1109`, `src/engine/dispatch.ts:101-176`.
- **Confidence:** HIGH att dessa kodvägar finns; MEDIUM att de redan är problem vid nuvarande 22 grants/0 runtime apps i audit.
- **Action:** instrumentera state size, event-loop lag, endpoint p95 och dispatch queue time. Flytta slow external work till queue och state till host/DB innan kapacitet höjs.

## Befintliga skydd

- Metrics behåller högst 200 samples per route och max 100 ruttetiketter (`src/api/metrics.ts`), vilket begränsar metrics-minne.
- Body limit är 1 MiB som default.
- Webhook per-attempt timeout är 5 sekunder och retry count är 3.
- Katalogreload kan stängas av med `SALESOS_GRANTS_CATALOG_REFRESH_MS=0`.

## Inte rekommenderat ännu

Inför inte cache, workerpool eller batchningsarkitektur utan baslinjemått och vald production state/host. Den nuvarande katalogen är liten; säkerhet och data boundary är högre prioritet än mikrooptimering.
