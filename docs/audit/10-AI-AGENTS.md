# 10 — AI/agents audit

## Slutsats

Den produktiva kärnan är **deterministisk och regelbaserad**, inte LLM-driven. De sju ”agenterna” i `src/agents.ts` är descriptor-/orchestreringsvyer som anropar matchning, utkast, deadlines och strategi. Detta är positivt för grant-fakta och eligibility eftersom osäkra LLM-svar inte styr beslut.

## Inventering

| Del | Implementering | Status |
|---|---|---|
| Agent descriptors | `AGENTS` med command/catalog/match/draft/strategy/watch/pipeline | IMPLEMENTED |
| Agent orchestration | `orchestrate()` aggregerar synkront resultat | IMPLEMENTED |
| Provider | OpenCode Go | PARTIAL |
| Model routing/fallback | Ingen | MISSING |
| Prompt templates/tools | Caller skickar fria messages; inga inrepo prompts/tools | MISSING |
| Memory/RAG/embeddings/vector DB | Ingen | NOT APPLICABLE |
| Structured output | Lös parsing av OpenAI-liknande completion shape | PARTIAL |
| Retry/timeout | Ingen i OpenCode client | MISSING |
| Token/cost budget | Ingen | MISSING |
| Evidence/citations | Katalog har sources/checkedOn, men LLM-output saknar citations-policy | PARTIAL |
| Approval gate | Ingen AI action är exponerad i server/UI | NOT APPLICABLE idag |

## OpenCode Go transport

- **File:** `src/ai/opencode-go.ts:1-57`.
- **Behavior:** constructor kräver apiKey/model, default base `https://opencode.ai/zen/go/v1`; `complete()` POST:ar `{model,messages}` med Bearer token och returnerar första `choices[].message.content`.
- **Scope:** exporteras som biblioteksyta; konsolen, matchning, katalog och persistence anropar den inte.
- **Tester:** `test/opencode-go.test.mjs` finns och passerade lokalt. Ingen verklig provider kördes i audit.

## AI-001 — MEDIUM — Valfri LLM-transport saknar production guardrails

- **Evidence:** `src/ai/opencode-go.ts:30-55` saknar `AbortSignal`/timeout, retry/backoff, rate/cost/tokenbudget, schema validation, telemetry/redaction och citation enforcement.
- **Impact:** när en host börjar skicka kundprofiler/utkast kan requests hänga, kosta obegränsat, läcka mer context än nödvändigt eller returnera ostrukturerad text som en consumer felaktigt behandlar som fakta.
- **Risk / effort:** MEDIUM / MEDIUM.
- **Confidence:** HIGH.
- **Action:** håll klienten opt-in. Innan UI/server-exponering: provider policy, purpose/data-minimization, timeout/retry/circuit breaker, structured schema, model allowlist, per-tenant budget och human approval för extern kommunikation.

## Agent/tool security matrix

| Capability | Existerar? | Kontroll | Risk |
|---|---:|---|---|
| READ local catalog/runtime | Ja | Local filesystem paths, runtime validation | scoped till processens filrättigheter |
| WRITE local state | Ja | file lock/atomic write, men ingen per-user authorization | HIGH i publik/multi-tenant drift |
| EXECUTE shell | Nej i produktkod | ingen subprocess/eval hittad | låg |
| DELETE | Ja | DELETE applications/webhooks via API | saknar role/approval/audit |
| EXTERNAL SIDE EFFECT | Ja | webhook `fetch`; OpenCode client | SSRF/config/approval risk |

## Prompt injection

Det finns ingen agent som läser webbsidor/dokument och sedan utför tools, och ingen RAG. Grant-URL:er lagras men fetchas inte av produktkoden. Därmed finns ingen påvisad prompt-injection-kedja i aktuell implementation. Om extern kataloginhämtning, RAG eller LLM-draft kopplas på ska obetrott innehåll hållas som data, tools vara allowlistade och externa actions kräva explicit approval.
