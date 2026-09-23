# 11 — Integration audit

| Integration | Syfte | Auth/secrets | Retry/failure | Test/status |
|---|---|---|---|---|
| Webhook subscriber | Skicka deadline-payload till registrerad URL | Ingen signering; API-route skyddas endast av optional shared API key | 3 attempts på 429/5xx, 5s/försök; failure returneras i response | PARTIAL — dispatch/policy tests |
| DNS resolver | Kontrollera webhook-IP när policy är på | ingen secret | 3s resolver timeout, fail closed när policy aktiverad | PARTIAL — injected resolver tests |
| OpenCode Go | Caller-driven LLM completion | caller-provided Bearer API key, ej env i repo | no timeout/retry/budget | PARTIAL — mocked transport test |
| Grant source URLs | Evidenslänkar i katalog | ingen runtime auth/fetch | ingen runtime sync/retry | IMPLEMENTED som datafält; content ej externt revaliderat |
| Google Fonts | Browser font CSS/CSP | publik | browser network | IMPLEMENTED, minskar offline/self-host kontroll |
| SalesOS/CRM | Avsett host-system | ingen faktisk transport/credential | N/A | MISSING — bara adapter contract |

## Webhooks

**Flöde:** POST `/v1/webhooks` → JSON-state → GET/POST `/v1/reminders/dispatch` → `fireDispatch()` → `fetch()` → dedup keys i state.

Styrkor:

- HTTP(S)-scheme, threshold bounds, optional hostname allowlist.
- `block-private` policy täcker loopback, RFC1918, link-local, metadata, CGNAT, ULA, multicast/reserved när den aktiveras.
- Idempotens per hook/grant/closesOn efter lyckad post.
- Försök, timeout och resultobjekt.

Luckor:

- Policy är `off` som default (**SEC-002**).
- Ingen webhook-signatur/HMAC, mTLS, event schema/version eller recipient authentication.
- Ingen scheduler/queue; dispatch är synkron HTTP work (**PROD-001**, **PERF-001**).
- DNS-rebinding är uttryckligen ej löst (**SEC-003**).
- Ingen per-subscription owner/tenant/approval (**AUTH-001**).

## OpenCode

`OpenCodeGoClient` är inte en organisationens gemensamma AI-router i denna checkout och inga andra repositories fanns tillgängliga för jämförelse. Innan den används som standard bör organisationens eventuella centrala provider gateway, audit/budget/redaction-policy återanvändas i stället för att skapa parallell billing/secrets/routing här.

## Integrationer som är halvimplementerade

1. **Host/CRM:** adapterkontrakt finns; data mapping, auth, persistence, notification and deployment saknas.
2. **Webhooks:** teknisk POST finns; säker delivery policy och scheduler saknas.
3. **AI:** transport finns; inget användarflöde eller guardrails.

## Rekommendation

Välj en integration path (in-process host adapter är minst risk) innan nya CRM/webhook/AI features byggs. Dokumentera provider, auth method, secret owner, data classification, retry/idempotency, rate limit, webhook verification och failure/runbook i samma PR som den faktiska integrationen.
