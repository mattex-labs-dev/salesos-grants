# 16 — Observability audit

## Befintligt

| Signal | Implementering | Status |
|---|---|---|
| Health | `/health` inkluderar runtime/catalog state, counts, capabilities och policy | IMPLEMENTED |
| Readiness | Samma `/health` returnerar 503 för corrupt runtime/catalog reload error | PARTIAL — liveness/readiness ej separerade |
| Request correlation | `x-request-id`, caller token valideras eller UUID genereras | IMPLEMENTED |
| Structured log | JSON row på 5xx; valfri request log med `SALESOS_GRANTS_REQUEST_LOG=1` | IMPLEMENTED |
| Metrics | route count/error/avg/max/p50/p95 in-memory `/v1/metrics` | PARTIAL — reset vid restart |
| Tracing | Ingen OpenTelemetry/spans | MISSING |
| Alerting | Ingen | MISSING |
| Audit log | Ingen actor-/mutation-/dispatchhistorik | MISSING |
| Log shipping/retention | Ingen config | MISSING |

## OBS-001 — MEDIUM — Observability räcker för lokal felsökning, inte drift/compliance

- **Files:** `src/api/server.ts:97-141`, `655-659`, `692-737`; `src/api/metrics.ts`.
- **Observed behavior:** metrics och state är processlokala; 5xx loggas men 4xx och writes saknar persistent actor/audit trail. Ingen alert eller trace binder samman webhook/host calls.
- **Impact:** incidenter, latencyregression, webhook-fel och otillåtna mutationer blir svåra att upptäcka/utreda efter restart. Detta blir särskilt viktigt när AUTH-001 åtgärdas och personuppgifter används.
- **Risk / effort:** MEDIUM / MEDIUM.
- **Confidence:** HIGH.
- **Action:** skicka strukturerade logs till central sink, lägg metrics/traces/alerts i host infra och skapa immutable audit events för writes, deletes, authz decisions och external dispatch.

## Logg-/dataskydd

Koden försöker undvika ID i metrics route labels och loggar bara method/path/status/message för 5xx. Detta är bra. Men error messages kan innehålla client-supplied validerings-/URL-information och en framtida central loggpolicy måste klassificera/redigera PII/secrets. Nuvarande runtime har inga verkliga kundprofiler i tracked data, men produkttypen behandlar namn, ekonomiska uppgifter, region och ansökningsmaterial.

## Rekommenderade SLO-/alertsignaler efter infrafas

- Availability/readiness, catalog freshness/reload errors och runtime recovery errors.
- API 401/403/429/5xx rates, p95 per route, event-loop lag och state size.
- Queue depth/oldest job/retry/dead-letter när dispatch flyttas från HTTP.
- Webhook policy blocks, sends/failures och SSRF attempts.
- Authz denied/cross-tenant attempts och destructive actions per principal.
