# 03 — Feature completeness matrix

**Statusregel:** IMPLEMENTED betyder att kod och minst en verifierbar test-/runtimeindikator finns. PARTIAL betyder att en teknisk del finns men ändamålets hela flöde, produktionsgräns eller dokumentation saknas. MISSING betyder att ingen implementering hittades.

| Feature | Backend | Frontend | DB/state | Tests | Docs | Status |
|---|---|---|---|---|---|---|
| Kuraterad grant-katalog | `loadGrants` + validator | katalog/sök/filter | JSON files | catalog/nordic tests | README/data model | IMPLEMENTED |
| Regelbaserad behörighetsmatchning | engine med hard/soft/unknown | Matcharen | profil input | match/currency tests | architecture/data model | IMPLEMENTED |
| Bilingual output SV/EN | types/i18n/engines | language toggle | N/A | plural/API | README | IMPLEMENTED |
| Ansökningsutkast | deterministic Markdown | draft-view/copy/download | profil | draft/API/smoke | README | IMPLEMENTED |
| Strategi och de minimis | strategy/aid engines | Strategy view | profile + applications | strategy/API | README | IMPLEMENTED |
| Deadline-lista/ICS | reminders/ics | Watch view/download | catalog | deadlines/ics/API | README | IMPLEMENTED |
| Katalogfärskhet | freshness engine/reload | freshness bar | catalog files | freshness/API | README | IMPLEMENTED |
| Företagsprofil | API/profile validation | onboarding/edit form | seeds + runtime JSON | API/console | README | PARTIAL — lokal demo-state, ingen tenant/CRM |
| Ansökningspipeline | CRUD/status/checklist | Kanban | runtime JSON | persistence/API | README | PARTIAL — ingen RBAC/audit/production store |
| Webhook-påminnelser | subscriptions/retry/dedup | ingen administrativ UI hittad | runtime JSON | dispatch/policy | README | PARTIAL — manuell dispatch, security opt-in |
| Aktiv deadlinebevakning | request-time preview/list | watch list | N/A | endpoint tests | README beskriver bevakare | PARTIAL — ingen cron/worker/queue |
| Statless SalesOS adapter | typed host port | N/A | host-owned input | contract/adapter | design docs | PARTIAL — ingen live host/CRM |
| Public console | static files/CSP/API key support | SPA | runtime JSON | public/console tests | deployment runbook | PARTIAL — public infra och user auth saknas |
| OpenCode Go assistans | provider client | ej exponerad | N/A | opencode test | README | PARTIAL — ingen routing/prompt governance/UX |
| Per-user auth/RBAC/tenants | MISSING | MISSING | MISSING | MISSING | deployment säger shared key | MISSING |
| Riktig DB/migration/audittrail | MISSING | N/A | JSON only | persistence tests | data model | MISSING |
| Queue/worker/cron | MISSING | N/A | N/A | MISSING | MISSING | MISSING |
| Production deploy/IaC | MISSING | N/A | N/A | local smoke only | runbook only | MISSING |
| Observability/alerts | request-id/health/metrics | N/A | ephemeral | metrics tests | README | PARTIAL |

## Verifierade centrala UX-flöden

| Flöde | Entry → steps | Backend/state | Error/success | Status |
|---|---|---|---|---|
| Matchning | Konsol/CLI/API → profil → engine → sorterade matches | `/v1/match`, catalog | 400 för invalid profil, UI follow-up | IMPLEMENTED |
| Utkast | Välj grant → `/v1/draft` → markdown → copy/download | draft engine | 404 grant, 400 invalid body | IMPLEMENTED |
| Skapa/redigera profil | onboarding/form → POST/PUT → JSON-state | company CRUD | form och API 400; state backup | PARTIAL — ingen ownership/authz |
| Pipeline | Track → POST → PATCH/DELETE | application state | 404/400; atomiska mutationer | PARTIAL — ingen audit/role guard |
| Kalender | watch → fetch protected download → ICS | `/v1/calendar.ics` | API-key-aware download | IMPLEMENTED |
| Webhook | API POST subscription → GET/POST dispatch | runtime + `fetch` | retries/result object; no scheduler | PARTIAL |
| Inloggning | health säger nyckelkrav → key i session/local storage | global API key | 401 unlock view | PARTIAL — inte identity/login |
| Host integration | host importerar adapter → inline company | stateless engine | capability default-off | PARTIAL — ej runtimeverifierad mot host |

## Produktdefinition som bör skärpas

- **Bygg färdigt:** säker host-integrering, tenancy/auth, real persistence, scheduler/notifiering, production deploy/observability.
- **Bygg inte ännu:** bred CRM-write integration, live AI-autofill och publika webhooks innan Phase 0–2 är accepterade.
- **Behåll:** deterministisk matchning som source of truth; LLM får aldrig avgöra eligibility eller skriva katalogfakta.
