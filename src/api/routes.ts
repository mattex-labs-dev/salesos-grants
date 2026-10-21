/**
 * Declarative description of the HTTP surface (C-1 / DOC-002).
 *
 * The dispatcher in `server.ts` is a hand-written if-chain — fast, explicit and
 * easy to read, but not something a document can be generated from. Writing an
 * OpenAPI file by hand instead means it drifts the first time a route changes,
 * which is exactly the failure mode this repo already documented for other
 * docs. So the table below is the single description of the surface:
 *
 *   - `scripts/openapi.mjs` generates `docs/openapi.json` from it; nothing in
 *     that file is hand-maintained.
 *   - `test/openapi.test.mjs` checks the table against the routes actually
 *     implemented in `src/api/server.ts` (both directions, so a new route
 *     without a description fails, and a described route that no longer exists
 *     fails too) and against the generated file (so a stale commit fails).
 *
 * The table therefore documents the *contract* — method, path, auth, query
 * parameters, status codes — and deliberately does not restate every response
 * body field. A schema copied by hand from `types.ts` would be the same drift
 * problem one level down; response payload shapes live in the typed library
 * exports and in `/v1/contract`.
 */

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface RouteParam {
  name: string;
  /** `path` parameters are always required; `query` ones say so explicitly. */
  in: 'path' | 'query';
  required?: boolean;
  description: string;
  schema: { type: 'string' | 'integer' | 'boolean'; enum?: string[]; minimum?: number; maximum?: number; default?: unknown };
}

export interface RouteResponse {
  status: number;
  description: string;
  /** Defaults to `application/json`. */
  contentType?: string;
}

export interface RouteDefinition {
  method: HttpMethod;
  /** OpenAPI-style path, e.g. `/v1/grants/{grantId}`. */
  path: string;
  operationId: string;
  tag: string;
  summary: string;
  description?: string;
  /** Whether `x-api-key` is enforced when the deployment configures one. */
  apiKey: boolean;
  params?: RouteParam[];
  requestBody?: { required: boolean; description: string };
  responses: RouteResponse[];
}

/** `lang` is accepted on every `/v1` route; unknown values are a 400 there. */
const LANG: RouteParam = {
  name: 'lang',
  in: 'query',
  description: 'Response language. Unknown values are rejected with 400 on /v1 routes.',
  schema: { type: 'string', enum: ['sv', 'en'], default: 'sv' },
};

/** `now` freezes the clock, which is what makes deadline output testable. */
const NOW: RouteParam = {
  name: 'now',
  in: 'query',
  description: 'ISO-8601 date-time with an explicit timezone (Z or ±HH:MM), used instead of the wall clock for deterministic deadline output.',
  schema: { type: 'string' },
};

const COMPANY_ID: RouteParam = {
  name: 'companyId',
  in: 'query',
  required: true,
  description: 'Company profile to evaluate.',
  schema: { type: 'string' },
};

const DAYS = (def: number): RouteParam => ({
  name: 'days',
  in: 'query',
  description: 'Horizon in days.',
  schema: { type: 'integer', minimum: 1, maximum: 3650, default: def },
});

const JSON_OK = (description: string): RouteResponse => ({ status: 200, description });
const NOT_FOUND = (what: string): RouteResponse => ({ status: 404, description: `${what} not found.` });
const BAD_REQUEST: RouteResponse = { status: 400, description: 'Invalid parameters or payload.' };
const FORBIDDEN: RouteResponse = { status: 403, description: 'Capability disabled for this deployment.' };

export const ROUTES: readonly RouteDefinition[] = [
  {
    method: 'GET', path: '/health/live', operationId: 'getLiveness', tag: 'ops', apiKey: false,
    summary: 'Liveness probe.',
    description: 'Never inspects dependencies: an orchestrator should restart a process that cannot answer, not one waiting for an operator to repair state.',
    responses: [JSON_OK('The process is running.')],
  },
  {
    method: 'GET', path: '/health', operationId: 'getHealth', tag: 'ops', apiKey: false,
    summary: 'Readiness probe and deployment self-description.',
    description: 'Reports runtime-state and catalog health, capability flags, the configured public origin and whether an API key is required. 503 when runtime state or catalog is broken.',
    responses: [JSON_OK('Ready.'), { status: 503, description: 'Runtime state or catalog cannot be read.' }],
  },
  {
    method: 'GET', path: '/health/ready', operationId: 'getReadiness', tag: 'ops', apiKey: false,
    summary: 'Readiness probe (alias of /health).',
    responses: [JSON_OK('Ready.'), { status: 503, description: 'Runtime state or catalog cannot be read.' }],
  },
  {
    method: 'GET', path: '/v1/metrics', operationId: 'getMetrics', tag: 'ops', apiKey: true,
    summary: 'Per-route request counts, error counts and latency percentiles.',
    description: 'Labels use declared route templates, replacing path parameters with `*`; unknown routes and static assets are bucketed without echoing identifiers into logs or metrics.',
    responses: [JSON_OK('Metrics snapshot.')],
  },
  {
    method: 'GET', path: '/v1/contract', operationId: 'getContract', tag: 'ops', apiKey: true,
    summary: 'Host adapter contract descriptor, its digest and the capability flags.',
    responses: [JSON_OK('Contract descriptor.')],
  },
  {
    method: 'GET', path: '/v1/openapi.json', operationId: 'getOpenApiSpec', tag: 'ops', apiKey: true,
    summary: 'The OpenAPI 3.1 document for this deployment.',
    description: 'The same document committed at docs/openapi.json, built from this route table so the live endpoint and the file cannot drift. Served here so a client can discover the surface even from an installed package, where docs/ is not shipped.',
    responses: [JSON_OK('OpenAPI 3.1 document.')],
  },
  {
    method: 'GET', path: '/v1/stats', operationId: 'getStats', tag: 'catalog', apiKey: true,
    summary: 'Catalog totals: grants, open windows, closing soon.',
    params: [LANG, NOW],
    responses: [JSON_OK('Catalog statistics.')],
  },
  {
    method: 'GET', path: '/v1/agents', operationId: 'listAgents', tag: 'catalog', apiKey: true,
    summary: 'The agent roster with localized names and missions.',
    params: [LANG],
    responses: [JSON_OK('Agent list.')],
  },
  {
    method: 'GET', path: '/v1/grants', operationId: 'listGrants', tag: 'catalog', apiKey: true,
    summary: 'List grants with urgency, optionally filtered by type and free text.',
    params: [
      LANG, NOW,
      { name: 'type', in: 'query', description: 'Grant type filter.', schema: { type: 'string' } },
      { name: 'q', in: 'query', description: 'Case-insensitive free-text filter over id, provider, name, summary and fit tags.', schema: { type: 'string' } },
    ],
    responses: [JSON_OK('Matching grants.'), BAD_REQUEST],
  },
  {
    method: 'GET', path: '/v1/grants/{grantId}', operationId: 'getGrant', tag: 'catalog', apiKey: true,
    summary: 'A single grant with computed urgency.',
    params: [{ name: 'grantId', in: 'path', required: true, description: 'Grant identifier.', schema: { type: 'string' } }, LANG, NOW],
    responses: [JSON_OK('The grant.'), NOT_FOUND('Grant')],
  },
  {
    method: 'GET', path: '/v1/companies', operationId: 'listCompanies', tag: 'companies', apiKey: true,
    summary: 'Company profiles with their completeness score.',
    responses: [JSON_OK('Company list.')],
  },
  {
    method: 'POST', path: '/v1/companies', operationId: 'createCompany', tag: 'companies', apiKey: true,
    summary: 'Create a company profile.',
    description: 'The payload is validated before it is persisted: a malformed figure would otherwise be stored and quietly degrade every dependent rule to unknown.',
    requestBody: { required: true, description: 'Company profile. id, name and country are required.' },
    responses: [{ status: 201, description: 'Created.' }, BAD_REQUEST, FORBIDDEN],
  },
  {
    method: 'GET', path: '/v1/companies/{companyId}', operationId: 'getCompany', tag: 'companies', apiKey: true,
    summary: 'A company profile with its completeness breakdown.',
    params: [{ name: 'companyId', in: 'path', required: true, description: 'Company identifier.', schema: { type: 'string' } }],
    responses: [JSON_OK('The profile.'), NOT_FOUND('Company')],
  },
  {
    method: 'PUT', path: '/v1/companies/{companyId}', operationId: 'putCompany', tag: 'companies', apiKey: true,
    summary: 'Create or merge a company profile.',
    params: [{ name: 'companyId', in: 'path', required: true, description: 'Company identifier.', schema: { type: 'string' } }],
    requestBody: { required: true, description: 'Partial profile merged over an existing company. `country` is required when this call creates the profile; omitted fields on an existing profile are preserved.' },
    responses: [JSON_OK('The merged profile.'), BAD_REQUEST, FORBIDDEN],
  },
  {
    method: 'POST', path: '/v1/companies/{companyId}', operationId: 'postCompany', tag: 'companies', apiKey: true,
    summary: 'Create or merge a company profile (alias of PUT).',
    params: [{ name: 'companyId', in: 'path', required: true, description: 'Company identifier.', schema: { type: 'string' } }],
    requestBody: { required: true, description: 'Partial profile merged over an existing company. `country` is required when this call creates the profile; omitted fields on an existing profile are preserved.' },
    responses: [JSON_OK('The merged profile.'), BAD_REQUEST, FORBIDDEN],
  },
  {
    method: 'GET', path: '/v1/companies/{companyId}/completeness', operationId: 'getCompanyCompleteness', tag: 'companies', apiKey: true,
    summary: 'Profile completeness score and the fields that are missing.',
    params: [{ name: 'companyId', in: 'path', required: true, description: 'Company identifier.', schema: { type: 'string' } }],
    responses: [JSON_OK('Completeness report.'), NOT_FOUND('Company')],
  },
  {
    method: 'GET', path: '/v1/match', operationId: 'matchByQuery', tag: 'matching', apiKey: true,
    summary: 'Match a stored company profile against the catalog.',
    params: [COMPANY_ID, LANG, NOW],
    responses: [JSON_OK('Matches and follow-up questions.'), NOT_FOUND('Company')],
  },
  {
    method: 'POST', path: '/v1/match', operationId: 'matchByBody', tag: 'matching', apiKey: true,
    summary: 'Match an inline or stored company profile against the catalog.',
    requestBody: { required: true, description: 'Either `company` (a full profile) or `companyId`, plus optional `lang`.' },
    responses: [JSON_OK('Matches and follow-up questions.'), BAD_REQUEST, NOT_FOUND('Company')],
  },
  {
    method: 'GET', path: '/v1/draft', operationId: 'draftByQuery', tag: 'drafting', apiKey: true,
    summary: 'Generate an application draft in Markdown.',
    params: [COMPANY_ID, { name: 'grantId', in: 'query', required: true, description: 'Grant to draft for.', schema: { type: 'string' } }, LANG, NOW],
    responses: [JSON_OK('Draft markdown.'), NOT_FOUND('Grant or company')],
  },
  {
    method: 'POST', path: '/v1/draft', operationId: 'draftByBody', tag: 'drafting', apiKey: true,
    summary: 'Generate an application draft from an inline or stored profile.',
    requestBody: { required: true, description: '`grantId` plus either `company` or `companyId`, and optional `lang`.' },
    responses: [JSON_OK('Draft markdown.'), BAD_REQUEST, NOT_FOUND('Grant or company')],
  },
  {
    method: 'GET', path: '/v1/orchestrate', operationId: 'orchestrateByQuery', tag: 'matching', apiKey: true,
    summary: 'Full console payload: company, completeness, stats, next actions, agents.',
    params: [COMPANY_ID, LANG, NOW],
    responses: [JSON_OK('Orchestration payload.'), NOT_FOUND('Company')],
  },
  {
    method: 'POST', path: '/v1/orchestrate', operationId: 'orchestrateByBody', tag: 'matching', apiKey: true,
    summary: 'Full console payload for an inline or stored profile.',
    requestBody: { required: true, description: 'Either `company` or `companyId`, plus optional `lang`.' },
    responses: [JSON_OK('Orchestration payload.'), NOT_FOUND('Company')],
  },
  {
    method: 'GET', path: '/v1/briefing', operationId: 'getBriefing', tag: 'matching', apiKey: true,
    summary: 'Narrative briefing built from matches, completeness and deadlines.',
    params: [COMPANY_ID, LANG, NOW],
    responses: [JSON_OK('Briefing.'), NOT_FOUND('Company')],
  },
  {
    method: 'GET', path: '/v1/reminders', operationId: 'listReminders', tag: 'deadlines', apiKey: true,
    summary: 'Upcoming application deadlines.',
    params: [DAYS(45), { name: 'closed', in: 'query', description: 'Set to 1 to include windows that have already closed.', schema: { type: 'string', enum: ['1'] } }, LANG, NOW],
    responses: [JSON_OK('Deadline list.')],
  },
  {
    method: 'GET', path: '/v1/applications', operationId: 'listApplications', tag: 'pipeline', apiKey: true,
    summary: 'Pipeline rows, optionally filtered by company.',
    params: [{ name: 'companyId', in: 'query', description: 'Restrict to one company.', schema: { type: 'string' } }, LANG],
    responses: [JSON_OK('Application list.')],
  },
  {
    method: 'POST', path: '/v1/applications', operationId: 'upsertApplication', tag: 'pipeline', apiKey: true,
    summary: 'Create or update the pipeline row for a company/grant pair.',
    description: 'Idempotent per company/grant: a second call updates the existing row and answers 200 instead of creating a duplicate. When updating, omitted `status` and `lang` preserve their current values; a new row defaults to `identified` and the requested response language.',
    requestBody: { required: true, description: '`companyId` and `grantId` are required; `status`, `notes`, `requestedSEK`, `checklist` and `lang` are optional.' },
    responses: [{ status: 201, description: 'Created.' }, JSON_OK('Updated.'), BAD_REQUEST, NOT_FOUND('Company or grant'), FORBIDDEN],
  },
  {
    method: 'PATCH', path: '/v1/applications/{applicationId}', operationId: 'patchApplication', tag: 'pipeline', apiKey: true,
    summary: 'Update status, notes, requested amount, checklist or language of one pipeline row.',
    params: [{ name: 'applicationId', in: 'path', required: true, description: 'Application identifier.', schema: { type: 'string' } }],
    requestBody: { required: true, description: 'Partial application record. `status`, `lang`, `notes`, `requestedSEK` and `checklist` are validated when supplied.' },
    responses: [JSON_OK('Updated.'), BAD_REQUEST, NOT_FOUND('Application'), FORBIDDEN],
  },
  {
    method: 'DELETE', path: '/v1/applications/{applicationId}', operationId: 'deleteApplication', tag: 'pipeline', apiKey: true,
    summary: 'Remove a pipeline row.',
    params: [{ name: 'applicationId', in: 'path', required: true, description: 'Application identifier.', schema: { type: 'string' } }],
    responses: [JSON_OK('Deleted.'), NOT_FOUND('Application'), FORBIDDEN],
  },
  {
    method: 'GET', path: '/v1/webhooks', operationId: 'listWebhooks', tag: 'webhooks', apiKey: true,
    summary: 'Registered deadline webhooks.',
    responses: [JSON_OK('Webhook list.')],
  },
  {
    method: 'POST', path: '/v1/webhooks', operationId: 'createWebhook', tag: 'webhooks', apiKey: true,
    summary: 'Register a deadline webhook.',
    description: 'The whole URL is validated (scheme, credentials, whitespace, length), the host must be allow-listed, and with the IP policy on the target is resolved and refused before it is stored rather than at dispatch time.',
    requestBody: { required: true, description: '`url` (https) and optional `thresholdDays` (integer 1–365, default 14).' },
    responses: [{ status: 201, description: 'Registered.' }, BAD_REQUEST, FORBIDDEN],
  },
  {
    method: 'DELETE', path: '/v1/webhooks/{webhookId}', operationId: 'deleteWebhook', tag: 'webhooks', apiKey: true,
    summary: 'Remove a webhook.',
    params: [{ name: 'webhookId', in: 'path', required: true, description: 'Webhook identifier.', schema: { type: 'string' } }],
    responses: [JSON_OK('Deleted.'), NOT_FOUND('Webhook'), FORBIDDEN],
  },
  {
    method: 'GET', path: '/v1/strategy', operationId: 'getStrategy', tag: 'reports', apiKey: true,
    summary: 'The strategy section of the orchestration payload.',
    params: [COMPANY_ID, LANG, NOW],
    responses: [JSON_OK('Strategy.'), NOT_FOUND('Company')],
  },
  {
    method: 'GET', path: '/v1/aid', operationId: 'getAidHeadroom', tag: 'reports', apiKey: true,
    summary: 'De minimis headroom derived from the pipeline.',
    params: [COMPANY_ID],
    responses: [JSON_OK('Aid headroom.'), NOT_FOUND('Company')],
  },
  {
    method: 'GET', path: '/v1/freshness', operationId: 'getFreshness', tag: 'catalog', apiKey: true,
    summary: 'Which catalog entries were checked too long ago.',
    params: [DAYS(90), NOW],
    responses: [JSON_OK('Freshness report.')],
  },
  {
    method: 'GET', path: '/v1/calendar.ics', operationId: 'getCalendarIcs', tag: 'deadlines', apiKey: true,
    summary: 'Deadlines as an iCalendar attachment.',
    params: [DAYS(45), LANG, NOW],
    responses: [{ status: 200, description: 'Calendar file.', contentType: 'text/calendar' }],
  },
  {
    method: 'GET', path: '/v1/calendar', operationId: 'getCalendar', tag: 'deadlines', apiKey: true,
    summary: 'Deadlines as an iCalendar attachment (alias of /v1/calendar.ics).',
    params: [DAYS(45), LANG, NOW],
    responses: [{ status: 200, description: 'Calendar file.', contentType: 'text/calendar' }],
  },
  {
    method: 'GET', path: '/v1/report', operationId: 'getReport', tag: 'reports', apiKey: true,
    summary: 'Strategy report as a Markdown attachment.',
    params: [COMPANY_ID, LANG, NOW],
    responses: [{ status: 200, description: 'Markdown report.', contentType: 'text/markdown' }, NOT_FOUND('Company')],
  },
  {
    method: 'GET', path: '/v1/compare', operationId: 'compareGrants', tag: 'matching', apiKey: true,
    summary: 'Side-by-side match results for a selected set of grants.',
    params: [COMPANY_ID, { name: 'ids', in: 'query', required: true, description: 'Comma-separated grant identifiers.', schema: { type: 'string' } }, LANG, NOW],
    responses: [JSON_OK('Selected matches.'), NOT_FOUND('Company')],
  },
  {
    method: 'GET', path: '/v1/reminders/dispatch', operationId: 'previewDispatch', tag: 'webhooks', apiKey: true,
    summary: 'Preview which deadline notifications would be sent now.',
    description: 'Always a dry run; the dedup log decides what would be skipped.',
    params: [LANG, NOW],
    responses: [JSON_OK('Payloads that would be sent.')],
  },
  {
    method: 'POST', path: '/v1/reminders/dispatch', operationId: 'runDispatch', tag: 'webhooks', apiKey: true,
    summary: 'Dispatch deadline notifications, or preview them.',
    description: 'Defaults to a dry run: only `{"dryRun": false}` sends, and only when the live-dispatch capability is enabled. Sends are serialised and deduplicated against the durable log, which is re-read inside the queue; `force` re-sends anyway.',
    requestBody: { required: false, description: 'Optional `dryRun` (default true) and `force` flags.' },
    responses: [JSON_OK('Dispatch result.'), FORBIDDEN],
  },
];

/** Every status code the transport can answer outside a specific route. */
export const COMMON_RESPONSES: readonly RouteResponse[] = [
  { status: 400, description: 'Invalid request target, Host header, `lang` or JSON body.' },
  { status: 401, description: 'Missing or invalid `x-api-key` (only when the deployment configures one).' },
  { status: 413, description: 'Request body exceeds the configured maximum.' },
  { status: 429, description: 'Rate limit exceeded for the source address; see `Retry-After`.' },
  { status: 500, description: 'Unhandled server error.' },
];
