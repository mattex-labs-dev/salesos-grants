# 05 — Security audit

## Metod och scope

- Statiskt granskade TypeScript/JS, config, `.gitignore`, API routes, static serving, webhook/LLM egress och testsvit.
- `git grep` efter vanliga API-key/token/private-key-mönster: **inga träffar i tracked aktuell kod**.
- `git log` är **shallow** (`git rev-parse --is-shallow-repository = true`); full historisk secret-scan kan därför inte styrkas. Tillgänglig patch-historik gav inga träffar.
- Runtime-smoke med API-nyckel och `block-private`: unauth `/v1/stats` gav 401, 22 grants returnerades med korrekt nyckel och `http://127.0.0.1` webhook nekades 400 utan request.

## Kontroller

| Kontroll | Resultat | Evidens |
|---|---|---|
| Secrets i tracked tree | Ingen upptäckt | `git grep` 2026-09-21; `.env*` ignoreras i `.gitignore:5-6` |
| Auth compare | Timing-safe hash compare används när nyckel konfigureras | `src/api/server.ts` API-key guard `661-669` |
| Body/JSON validation | 1 MiB default, 400/413 paths | `src/api/server.ts:338-370`, tests |
| XSS/CSP | Escaping, self-only script CSP, inga inline handlers/styles | `web/app.js:242,752-755`; `src/api/server.ts:272-298` |
| Path traversal | Resolved path måste ligga under web root | `src/api/static.ts:37-51` |
| Injection/shell | Ingen produktions-`exec`, `spawn`, `eval` eller `new Function` hittades | repo scan; `new Function` endast test harness |
| CSRF | Ingen cookie/session-auth. API använder custom header. | CSRF inte primär attackyta; CORS/auth risk kvarstår |
| SSRF | HTTP(S)-kontroll, optional allowlist/IP-policy, timeout/retry | `src/api/server.ts:1017-1051`, `src/engine/webhook-policy.ts` |
| HTTP response policy | CSP, nosniff, referrer, permissions, frame ancestors, conditional HSTS | `src/api/server.ts:272-298` |
| Rate limiting | MISSING | Ingen middleware/proxy config/code hittad |
| Audit trail | MISSING | Dispatch dedup-logg är inte ett actor/audit-logg |

## Findings

### SEC-001 — HIGH — Publik exponering blir osäker vid en enkel konfigurationsmiss

- **File:** `src/api/server.ts:192-212`, `661-669`, `1185-1199`; `src/capabilities.ts:103-125`.
- **Observed behavior:** `SALESOS_GRANTS_API_KEY` saknas som default och då autentiseras inga `/v1/*`-rutter. CORS default är `*`. I standalone-läge tillåts company/application/webhook writes och non-dry-run dispatch; host-mode guards är inte aktiva.
- **Evidence:** `resolveServerConfig()` returnerar `apiKey: undefined` när env saknas (`204-205`); guard körs endast `if (cfg.apiKey...)` (`661-669`); server kan bindas till annan adress med env/CLI (`startServer`, `1185-1199`).
- **Impact:** om processen eller porten exponeras publikt utan exakt rekommenderad env-konfiguration kan en anonym klient läsa/ändra runtime-data, registrera hooks och trigga outbounds.
- **Risk / effort:** HIGH / LOW–MEDIUM.
- **Action:** avvisa non-loopback/public host utan explicit auth + restricted CORS + egress policy; separera demo-write routes eller gör destructive/live capabilities default-off i alla lägen.
- **Confidence:** HIGH.

### SEC-002 — HIGH — Webhook-SSRF-skyddet är default `off`

- **File:** `src/capabilities.ts:145-173`, `src/api/server.ts:491-507`, `1017-1051`, `src/engine/dispatch.ts:101-176`.
- **Observed behavior:** URL behöver endast börja med `http(s)`. Med default policy `off` gör target check ingen DNS-upplösning/blockering; standalone POST dispatch kan göra nätanrop.
- **Evidence:** `WEBHOOK_IP_POLICIES = ['off','block-private']`, `resolveWebhookIpPolicy()` faller tillbaka till `off`; `checkWebhookTarget()` returnerar allow vid `off` enligt `src/engine/webhook-policy.ts` dokumentation/implementation. Runbook rekommenderar, men tvingar inte, `block-private`.
- **Impact:** en klient med API-åtkomst — eller anonym klient i SEC-001-scenariot — kan använda tjänsten för requests mot interna/metadata-adresser.
- **Risk / effort:** HIGH / LOW.
- **Action:** production profile ska kräva allowlist + private-block policy och endpointen ska inte kunna live-dispatcha utan explicit per-environment capability.
- **Confidence:** HIGH.

### SEC-003 — MEDIUM — DNS-rebinding kan passera efter IP-kontrollen

- **File:** `src/engine/webhook-policy.ts:28-30`; `src/engine/dispatch.ts:83-89`.
- **Observed behavior:** policy kontrollerar resolver-resultat och kör sedan vanlig `fetch()` mot hostname; den ansluter inte till kontrollerad/pinnad IP.
- **Impact:** en attacker-kontrollerad DNS kan byta svar mellan kontroll och anslutning.
- **Risk / effort:** MEDIUM / MEDIUM–HIGH.
- **Action:** lägg egressproxy/pinned lookup i infra eller använd HTTP-klient/agent som kan ansluta till validerad IP med korrekt TLS-hostname; behåll allowlist som defense-in-depth.
- **Confidence:** HIGH.

### SEC-004 — MEDIUM — Ingen applikationsnivå-rate limiting eller abuse control

- **File:** `src/api/server.ts` (hela routehandlern); `.github`/infra saknar proxykonfig.
- **Observed behavior:** ingen rate limiter, request quota, IP-/token lockout eller dispatch quota hittades.
- **Impact:** obegränsad key guessing, dyr matchning/orchestration och upprepad dispatch kan belasta process eller extern mottagare.
- **Risk / effort:** MEDIUM / MEDIUM.
- **Action:** rate-limit vid edge och per principal; separat quota för write/dispatch, max subscriptions och replay-/force-policy.
- **Confidence:** HIGH.

### SEC-005 — LOW — Assetprovenance är inte dokumenterad

- **File:** `web/assets/*`, `branding/*`.
- **Observed behavior:** binära bilder/audio levereras men det finns ingen asset-license/provenance-manifest.
- **Impact:** juridisk/licensrisk vid extern release, inte en direkt runtime-sårbarhet.
- **Risk / effort:** LOW / LOW.
- **Action:** dokumentera ursprung/licens eller ersätt med organisationens godkända assets.
- **Confidence:** MEDIUM.

## Rekommenderad säkerhetsbaseline innan publik release

1. Riktig per-user auth och server-side tenant/role-check (inte delad browsernyckel).
2. API/process får inte binda publikt utan positiv production profile/config validation.
3. Webhook egress: policy `block-private`, explicit allowlist, DNS-rebinding-mitigering och queue/approval för sändning.
4. Edge rate limits, TLS/proxy/firewall, secret manager samt logg-/audit retention.
5. Kör secretscan/SCA/SAST och full history scan i en non-shallow clone.
