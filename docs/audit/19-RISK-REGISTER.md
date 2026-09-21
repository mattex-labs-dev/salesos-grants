# 19 — Risk register

Severity är produktionsrisk, inte implementation effort. Evidence syftar på granskad commit `558fb971...` och audit 2026-09-21.

| ID | Severity | Area | Finding | Evidence | Impact | Effort | Confidence |
|---|---|---|---|---|---|---|---|
| SEC-001 | HIGH | Security/config | API-auth är optional; standalone kan skriva state och dispatcha; CORS default `*`. | `src/api/server.ts:192-212,661-669,1185-1199`; runtime behavior | Publik felkonfiguration exponerar eller modifierar data/side effects. | M | HIGH |
| SEC-002 | HIGH | SSRF/egress | Webhook IP-policy är default `off`; HTTP(S)-URL kan registreras och dispatchas. | `src/capabilities.ts:145-173`; `src/api/server.ts:1017-1051`; `dispatch.ts:101-176` | Intern/metadata request via server vid fel/komprometterad auth. | L | HIGH |
| AUTH-001 | HIGH | Auth/RBAC | Ingen users/roles/tenant/ownership; en optional shared key skyddar allt. | `src/api/server.ts:661-669,788-830,916-1133` | Ingen least privilege, revocation eller cross-tenant isolation. | H | HIGH |
| PRIV-001 | HIGH | Privacy/data | Customer-profile/pipeline kan lagras i lokal JSON utan encryption, retention, export/deletion policy eller access audit. | `src/persist.ts`; `docs/deployment/...:60-66` beskriver local demo store | Olämpligt för kund-/person-/ekonomidata och compliance. | H | HIGH |
| INFRA-001 | HIGH | Infrastructure | Ingen versionerad deployment/proxy/TLS/IaC/backup/monitoring implementation. | Artifact scan; endast prose runbook | Reproducerbar/säker production rollout saknas. | H | HIGH |
| CI-001 | HIGH | CI/CD | GitHub Actions matrix failar före varje step. | Run `35523505676`, 6 failed jobs med `steps: []` | Ingen trusted hosted release/merge gate. | External | HIGH |
| SEC-003 | MEDIUM | SSRF | DNS-rebinding fönster kvarstår när IP-policy är på. | `src/engine/webhook-policy.ts:28-30` | Private target kan nås efter policy check. | M-H | HIGH |
| SEC-004 | MEDIUM | Abuse | Ingen rate limiting/quota/lockout i app eller infra config. | `src/api/server.ts`; infra scan | DoS, key guessing, dyr dispatch/orchestration. | M | HIGH |
| AUTH-002 | MEDIUM | Data isolation | Matchscore lär globalt av alla application rows. | `server.ts:842,854,1101`; `agents.ts:192-199`; `outcomes.ts` | Cross-company influence och felaktig rankning. | M | HIGH |
| DATA-001 | MEDIUM | Persistence | JSON-runtime är single-host utan DB/migrations/off-host backup/tenant audit. | `src/persist.ts:281-285,500-525,595-635` | Drift/data loss/data drift vid prod scaling. | H | HIGH |
| API-001 | MEDIUM | API | Resource routes saknar principal/owner checks och formal contract/rate bounds. | `src/api/server.ts:788-1133` | Otrygg external integration och svårt att utveckla kompatibelt. | H | HIGH |
| AI-001 | MEDIUM | AI | OpenCode transport saknar timeout/retry/budget/schema/redaction. | `src/ai/opencode-go.ts:30-55` | Risk när kunddata/AI-funktion aktiveras. | M | HIGH |
| PERF-001 | MEDIUM | Performance | Sync state I/O och sekventiell request-bound webhook dispatch. | `persist.ts:595-604`; `dispatch.ts:101-176` | Latency/timeout risk vid tillväxt. | M-H | MEDIUM |
| OBS-001 | MEDIUM | Observability | Ingen persistent metrics/traces/alerts/audit events. | `src/api/metrics.ts`; `server.ts:97-141` | Svag incident- och complianceförmåga. | M | HIGH |
| TEST-001 | MEDIUM | Testing | Ingen coverage eller verklig browser/proxy/CRM/webhook/AI integration test. | `package.json:18-24`; test scan | Gröna unit tests bevisar inte prod boundaries. | M | HIGH |
| PROD-001 | MEDIUM | Product/runtime | Deadline-watch saknar scheduler, worker och queue. | `src/api/server.ts:1106-1133`; no cron artifacts | Inga garanterade påminnelser/delivery. | M-H | HIGH |
| API-002 | LOW | Documentation/API | README endpointtable är ofullständig. | `README.md:99-127` vs `server.ts:740-1144` | Integratörsförvirring/docs drift. | L | HIGH |
| CODE-001 | LOW | Maintainability | `server.ts` kombinerar många ansvar. | `src/api/server.ts` 50 kB | Högre ändringsrisk vid kommande säkerhetsarbete. | M | HIGH |
| UX-001 | LOW | Accessibility | Inget focus management/ARIA live/a11y test hittades. | `web/app.js:752-755`; test scan | Sämre keyboard/screen-reader UX. | L-M | MEDIUM |
| UX-002 | LOW | Product/design | Branding package och shipped console skiljer sig. | `web/styles.css` vs `branding/tokens/*`; D-04 | Visuell inkonsekvens, ingen data/security risk. | M | HIGH |
| DOC-001 | LOW | Documentation | BL-018 beskriver två origin branches som `ls-remote` inte längre visar. | `BLOCKERS.md:3-12,21`; `git ls-remote --heads origin` | Felaktig status/prioritering. | L | HIGH |
| CI-002 | LOW | Supply chain | Actions tags är inte SHA-pinnade; CI saknar SCA/SAST/secret gates. | `.github/workflows/ci.yml:23-25` | Försvar-in-depth gap. | L-M | HIGH |
| DATA-002 | INFO | Catalog | 3 closed / 1 dead row vid audit, avsiktlig policy; engine rankar closed sist. | Runtime freshness smoke; HD-016 docs | Inget direkt fel, kräver katalogvård. | L | HIGH |
| DOC-002 | INFO | API docs | Ingen OpenAPI/maskinläsbar route spec. | artifact scan | Driftbenägen dokumentation. | M | HIGH |

## Production blockers

Följande blockerar en publik fleranvändarproduktion: **SEC-001, SEC-002, AUTH-001, PRIV-001, INFRA-001, CI-001**. DATA-001/PROD-001 blockerar också ett pålitligt kundworkflow med persistent pipeline/påminnelser.
