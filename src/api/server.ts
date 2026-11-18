import * as http from 'http';
import { URL } from 'url';
import { createHash, randomUUID, timingSafeEqual } from 'crypto';
import {
  ApplicationRecord,
  CompanyProfile,
  Lang,
  PipelineStatus,
  pick,
} from '../types';
import { catalogSignature, loadGrants, getGrant } from '../catalog';
import { matchGrants } from '../engine/match';
import { computeUrgency } from '../engine/deadlines';
import { generateDraft } from '../application/draft';
import { profileCompleteness } from '../engine/completeness';
import { listDeadlines } from '../engine/reminders';
import { generateBriefing } from '../engine/briefing';
import { aidHeadroom } from '../engine/aid';
import { learnWeightsForCompany } from '../engine/outcomes';
import { toIcs } from '../engine/ics';
import { defaultChecklist } from '../engine/checklist';
import { previewDispatch, fireDispatch } from '../engine/dispatch';
import { DEFAULT_STALE_AFTER_DAYS, catalogFreshness } from '../engine/freshness';
import { AGENTS, PIPELINE_STATUSES, catalogStats, orchestrate } from '../agents';
import {
  deleteApplication,
  deleteWebhook,
  getApplication,
  getCompany,
  listApplications,
  listCompanies,
  listDispatchLog,
  listWebhooks,
  recordDispatch,
  newId,
  updateApplication,
  updateCompany,
  upsertApplicationForGrant,
  upsertCompany,
  upsertWebhook,
} from '../persist';
import { checkWebhookTarget } from '../engine/webhook-policy';
import { validateApplicationPayload, validateWebhookUrl } from './validation';
import { createCatalogSource } from './catalog-source';
import { buildOpenApiSpec } from './openapi';
import { resolveStatic, sendFile } from './static';
import { createMetrics, routeLabel } from './metrics';
import { requireProfileIdentity, validateProfileShape } from '../profile';
import {
  Capabilities,
  assertCapability,
  describeCapabilities,
  describeWebhookIpPolicy,
  invalidCapabilityValues,
  isHostMode,
  resolveCapabilities,
  resolveWebhookIpPolicy,
  WebhookIpPolicy,
} from '../capabilities';
import { buildHostContractDescriptor, contractDigest } from '../host/contract';
// Configuration, the public-exposure safety profile and transport helpers now
// live next to this file (CODE-001). They are re-exported below so the library
// surface and every existing import path stay exactly the same.
import {
  DEFAULT_CATALOG_REFRESH_MS,
  DEFAULT_HSTS,
  DEFAULT_MAX_BODY_BYTES,
  DEFAULT_RATE_LIMIT_PER_MINUTE,
  PublicExposureConfigurationError,
  ResolvedServerConfig,
  ServerOptions,
  assertPublicExposureConfiguration,
  configuredPublicOrigin,
  isLoopbackBindHost,
  normalisePublicHost,
  normalisePublicOrigin,
  resolveCatalogRefreshMs,
  resolveServerConfig,
} from './config';
import {
  LogLine,
  apiKeyMatches,
  asObjectBody,
  bodyLang,
  buildLogLine,
  corsHeaders,
  createRateLimiter,
  firstHeader,
  logLine,
  parseDays,
  parseLang,
  parseLangStrict,
  parseNow,
  readBody,
  requestLoggingEnabled,
  requireProfile,
  resolveRequestId,
  securityHeaders,
  webhookHostAllowed,
} from './http';

export {
  DEFAULT_CATALOG_REFRESH_MS,
  DEFAULT_HSTS,
  DEFAULT_MAX_BODY_BYTES,
  DEFAULT_RATE_LIMIT_PER_MINUTE,
  PublicExposureConfigurationError,
  assertPublicExposureConfiguration,
  configuredPublicOrigin,
  isLoopbackBindHost,
  normalisePublicHost,
  normalisePublicOrigin,
  resolveCatalogRefreshMs,
  resolveServerConfig,
  webhookHostAllowed,
};
export type { ResolvedServerConfig, ServerOptions };
export { apiKeyMatches, buildLogLine, logLine, resolveRequestId, securityHeaders };
export type { LogLine };

function requireCompany(id: string | undefined): CompanyProfile {
  if (!id) throw Object.assign(new Error('companyId required'), { status: 400 });
  const c = getCompany(id);
  if (!c) throw Object.assign(new Error(`company not found: ${id}`), { status: 404 });
  return c;
}

const PIPELINE_SET = new Set<string>(PIPELINE_STATUSES);
/** Create (but do not start) the standalone HTTP API + console server. */
export function createServer(options: ServerOptions = {}): http.Server {
  const cfg = resolveServerConfig(options);
  // Read this before creating any server state: an external bind or declared
  // public origin must never start with the old permissive defaults.
  const webhookIpPolicy = resolveWebhookIpPolicy();
  assertPublicExposureConfiguration(options, cfg, webhookIpPolicy);
  const cors = corsHeaders(cfg);
  const metrics = createMetrics();
  // Small in-process guardrail for accidental loops and basic abuse (see
  // `createRateLimiter`). It is not a substitute for an edge/WAF limiter.
  const rateLimit = createRateLimiter(cfg.rateLimitPerMinute);
  // Capability flags (T-051) are read once, like the rest of the server config.
  const capabilities: Capabilities = { ...resolveCapabilities(), ...(options.capabilities ?? {}) };
  const capabilityReport = describeCapabilities();
  const capabilityProblems = invalidCapabilityValues();
  const hostMode = isHostMode(capabilities);

  /**
   * Target guard shared by subscription (`POST /v1/webhooks`) and dispatch: one
   * implementation, so a host cannot be refused at one point and contacted at
   * the other. An explicitly allow-listed host (`SALESOS_GRANTS_WEBHOOK_HOSTS`)
   * is exempt — the operator named it on purpose.
   */
  async function guardWebhookTarget(url: string): Promise<
    | { allowed: true; addresses?: readonly string[] }
    | { allowed: false; reason: string }
  > {
    const check = await checkWebhookTarget(url, {
      policy: webhookIpPolicy,
      allowlist: cfg.webhookHosts,
      resolver: options.webhookResolver,
    });
    // Forward the same checked addresses to dispatch so `http(s).request` can
    // pin its lookup instead of resolving the hostname again (T-057).
    return check.allowed ? { allowed: true, addresses: check.addresses } : { allowed: false, reason: check.reason };
  }

  /**
   * Host-mode guard for the local demo write surface (host contract §8 row 4).
   *
   * Standalone (the default) is unchanged. Once the module declares itself
   * embedded in a host, the host is the system of record, so `/v1/companies`,
   * `/v1/applications` and `/v1/webhooks` writes are refused unless
   * `SALESOS_GRANTS_RUNTIME_WRITES_ENABLED=1` is set explicitly — the guard
   * against the sidecar becoming a silent second CRM.
   */
  function guardHostRuntimeWrites(): void {
    if (!hostMode) return;
    assertCapability('runtimeWrites', capabilities);
  }

  /**
   * Real webhook dispatch is an external side effect in every mode. A preview
   * stays available by default, but no standalone or embedded process may send
   * until the one canonical capability is explicitly enabled.
   */
  function guardLiveDispatch(): void {
    assertCapability('liveDispatch', capabilities);
  }

  // Keep the read-preview-send-record sequence atomic within one server
  // process. Without this small queue, two cron requests arriving together could
  // both observe an empty dispatch log and deliver the same webhook before either
  // request recorded its success. The durable state lock still protects the
  // record itself across processes; this queue closes the common in-process gap.
  let dispatchQueue: Promise<void> = Promise.resolve();
  function enqueueDispatch<T>(work: () => Promise<T>): Promise<T> {
    const run = dispatchQueue.then(work, work);
    dispatchQueue = run.then(() => undefined, () => undefined);
    return run;
  }

  const catalog = createCatalogSource(resolveCatalogRefreshMs(process.env.SALESOS_GRANTS_CATALOG_REFRESH_MS));
  // The OpenAPI document is static for the life of the process (it is a
  // projection of the compiled route table), so build it once, not per request.
  const openApiSpec = buildOpenApiSpec();

  function json(res: http.ServerResponse, status: number, body: unknown): void {
    const data = JSON.stringify(body, null, 2);
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      ...cors,
    });
    res.end(data);
  }

  async function readJson(req: http.IncomingMessage): Promise<unknown> {
    const raw = await readBody(req, cfg.maxBodyBytes);
    if (!raw) return {};
    try {
      return JSON.parse(raw);
    } catch {
      throw Object.assign(new Error('invalid JSON body'), { status: 400 });
    }
  }

  const server = http.createServer(async (req, res) => {
    const method = req.method ?? 'GET';
    const startedAt = Date.now();
    const verbose = requestLoggingEnabled();
    const requestId = resolveRequestId(req.headers['x-request-id']);
    // Set once so every response — JSON, static file, 404 and 5xx alike —
    // carries the correlation id that also appears in the log line.
    res.setHeader('x-request-id', requestId);
    // Response policy (T-052): also set once, so no route can forget it and a
    // future route inherits it for free.
    for (const [name, value] of Object.entries(securityHeaders(cfg, req))) {
      res.setHeader(name, value);
    }
    catalog.refresh();
    // One snapshot per request: every handler below sees the same catalog even
    // if the files change while the response is being built.
    const grants = catalog.grants();

    // The request target and the `Host` header are attacker-controlled once this
    // is reachable from a public hostname. `new URL()` throws on a malformed
    // authority ("Host: evil.test; x"), and this line sits *outside* the
    // try/catch below — measured 2026-09-18 on Node 22, that throw became an
    // unhandled rejection and terminated the process, so one request could take
    // the whole service down. Parse defensively and answer 400 instead.
    // Latency/volume metrics (T-046). Registered before any early return so a
    // preflight, a rejected request target and a rate-limited call are measured
    // too — previously they finished without ever reaching `metrics.record`,
    // which made the snapshot under-report exactly the traffic an operator
    // investigates. Route labels carry no identifiers.
    let metricRoute = routeLabel((req.url ?? '/').split('?')[0]);
    res.on('finish', () => {
      metrics.record(metricRoute, Date.now() - startedAt, res.statusCode);
    });

    let url: URL;
    try {
      url = new URL(
        req.url ?? '/',
        `http://${normalisePublicHost(firstHeader(req.headers.host)) ?? 'localhost'}`,
      );
    } catch {
      logLine(buildLogLine({
        level: 'error',
        method,
        path: '<invalid>',
        status: 400,
        durationMs: Date.now() - startedAt,
        message: 'invalid request target or Host header',
      }));
      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8', ...cors });
      res.end(JSON.stringify({ error: 'invalid request target or Host header' }));
      return;
    }
    const p = url.pathname;
    metricRoute = routeLabel(p);

    try {
      const now = parseNow(url);
      // Unknown `lang` is a 400 on the versioned API; the console root keeps the sv fallback (page behavior).
      // (Parsed inside try: a strict-lang throw must become a 400 response, never a hung socket.)
      const lang = p.startsWith('/v1') ? parseLangStrict(url) : parseLang(url);
      if (method === 'OPTIONS') {
        res.writeHead(204, cors);
        res.end();
        if (verbose) {
          logLine(buildLogLine({ level: 'info', method, path: metricRoute, status: 204, durationMs: Date.now() - startedAt, message: requestId }));
        }
        return;
      }

      if (p.startsWith('/v1')) {
        const budget = rateLimit(req);
        if (!budget.allowed) {
          res.writeHead(429, {
            'Content-Type': 'application/json; charset=utf-8',
            'Retry-After': String(budget.retryAfterSeconds),
            ...cors,
          });
          res.end(JSON.stringify({ error: 'rate limit exceeded', retryAfterSeconds: budget.retryAfterSeconds }));
          return;
        }
      }

      // Optional shared secret (HD-007): enforced on /v1/* when configured; / and /health stay open.
      if (cfg.apiKey && p.startsWith('/v1')) {
        const presented = req.headers['x-api-key'];
        const provided = Array.isArray(presented) ? presented[0] : presented;
        if (!apiKeyMatches(provided, cfg.apiKey)) {
          json(res, 401, { error: 'missing or invalid x-api-key' });
          return;
        }
      }

      if (method === 'GET' && p === '/v1/metrics') {
        json(res, 200, metrics.snapshot());
        return;
      }

      // Machine-readable transport contract (C-1 / DOC-002). Built once from the
      // route table — the same projection `docs/openapi.json` is generated from —
      // so the live endpoint and the committed file cannot drift. Available even
      // from an installed package, where `docs/` is not shipped.
      if (method === 'GET' && p === '/v1/openapi.json') {
        json(res, 200, openApiSpec);
        return;
      }

      // Host adapter contract (T-051): the typed, versioned description a host
      // asserts at startup. Read-only, no customer data, no capability required —
      // the same descriptor is exported from the library and the CLI.
      if (method === 'GET' && p === '/v1/contract') {
        const descriptor = buildHostContractDescriptor();
        json(res, 200, {
          ...descriptor,
          digest: contractDigest(descriptor),
          capabilities: {
            hostAdapter: capabilities.hostAdapter,
            runtimeWrites: capabilities.runtimeWrites,
            liveDispatch: capabilities.liveDispatch,
          },
        });
        return;
      }
      if (method === 'GET' && p === '/health/live') {
        // Liveness deliberately does not inspect dependencies. Orchestrators
        // should restart only a process that cannot answer, not one waiting for
        // an operator to repair runtime state or catalog data.
        json(res, 200, { ok: true, service: 'salesos-grants', probe: 'liveness' });
        return;
      }
      if (method === 'GET' && (p === '/health' || p === '/health/ready')) {
        // Report the dependency the service actually has: the local runtime
        // state file. A corrupt file must show up here — and as a 503 for any
        // probe — instead of only surfacing on the next write.
        let runtimeState: 'ok' | 'error' = 'ok';
        let companies = 0;
        let applications = 0;
        try {
          companies = listCompanies().length;
          applications = listApplications().length;
        } catch {
          runtimeState = 'error';
        }
        json(res, runtimeState === 'ok' && catalog.state() === 'ok' ? 200 : 503, {
          ok: runtimeState === 'ok' && catalog.state() === 'ok',
          service: 'salesos-grants',
          probe: 'readiness',
          runtimeState,
          catalogState: catalog.state(),
          grants: grants.length,
          companies,
          applications,
          agents: AGENTS.map((a) => a.id),
          // Capability flags (T-051): no secrets, so an operator can see why a
          // host-facing path is off — including a typo'd value that left it off.
          hostMode,
          capabilities: {
            hostAdapter: capabilities.hostAdapter,
            runtimeWrites: capabilities.runtimeWrites,
            liveDispatch: capabilities.liveDispatch,
          },
          capabilityEnvVars: Object.fromEntries(capabilityReport.map((c) => [c.name, c.envVar])),
          invalidCapabilityValues: capabilityProblems,
          // T-052: the public origin this instance believes it is served under
          // (null ⇒ derived per request from the proxy headers).
          publicOrigin: configuredPublicOrigin(cfg) ?? null,
          // T-053: whether this instance enforces `x-api-key` on /v1/*. The answer
          // is a boolean, never the key, and it is not a secret: a caller learns
          // it from any 401. The console reads it to ask for the key up front
          // instead of failing every call into a misleading empty state.
          apiKeyRequired: Boolean(cfg.apiKey),
          // T-032b: which outbound-webhook IP policy is in force. `off` is the
          // pre-T-032b behaviour; it is reported because a silent policy is a
          // policy nobody can verify.
          webhookIpPolicy,
        });
        return;
      }

      if (method === 'GET' && p === '/v1/stats') {
        json(res, 200, catalogStats(grants, now));
        return;
      }

      if (method === 'GET' && p === '/v1/agents') {
        json(res, 200, AGENTS.map((a) => ({ id: a.id, name: pick(a.name, lang), mission: pick(a.mission, lang) })));
        return;
      }

      if (method === 'GET' && p === '/v1/grants') {
        const type = url.searchParams.get('type');
        const q = (url.searchParams.get('q') ?? '').toLowerCase();
        const filtered = grants.filter((g) => {
          if (type && g.type !== type) return false;
          if (!q) return true;
          const hay = `${g.id} ${g.provider} ${g.name.sv} ${g.name.en} ${g.summary.sv} ${g.summary.en} ${g.fitTags.join(' ')}`.toLowerCase();
          return hay.includes(q);
        });
        json(res, 200, filtered.map((g) => ({
          id: g.id,
          provider: g.provider,
          name: pick(g.name, lang),
          nameLocalized: g.name,
          summary: pick(g.summary, lang),
          type: g.type,
          amount: g.amount,
          fundingRate: g.fundingRate,
          applicationWindow: g.applicationWindow,
          phase: g.phase,
          url: g.url,
          fitTags: g.fitTags,
          geography: g.geography,
          urgency: computeUrgency(g, lang, now),
          sources: g.sources,
          checkedOn: g.checkedOn,
        })));
        return;
      }

      const grantMatch = p.match(/^\/v1\/grants\/([\w-]+)$/);
      if (method === 'GET' && grantMatch) {
        const g = getGrant(grants, grantMatch[1]);
        if (!g) json(res, 404, { error: 'grant not found', id: grantMatch[1] });
        else json(res, 200, { ...g, urgency: computeUrgency(g, lang, now) });
        return;
      }

      if (method === 'GET' && p === '/v1/companies') {
        json(res, 200, listCompanies().map((c) => ({
          id: c.id,
          name: c.name,
          country: c.country,
          region: c.region,
          employees: c.employees,
          completeness: profileCompleteness(c).score,
        })));
        return;
      }

      const companyMatch = p.match(/^\/v1\/companies\/([\w-]+)$/);
      if (method === 'GET' && companyMatch) {
        const c = getCompany(companyMatch[1]);
        if (!c) json(res, 404, { error: 'company not found', id: companyMatch[1] });
        else json(res, 200, { ...c, completeness: profileCompleteness(c) });
        return;
      }
      if ((method === 'PUT' || method === 'POST') && companyMatch) {
        guardHostRuntimeWrites();
        const body = asObjectBody<CompanyProfile>(await readJson(req));
        const id = companyMatch[1];
        // T-040: validate before persisting — a bad figure would otherwise be
        // stored and quietly turn every dependent rule into `unknown`.
        validateProfileShape({ ...body, id, name: typeof body.name === 'string' ? body.name : id });
        const merged = updateCompany(id, (current) => {
          if (!current && (typeof body.country !== 'string' || body.country.trim() === '')) {
            throw Object.assign(new Error('country is required when creating a company profile'), { status: 400 });
          }
          const base = current ?? ({ id, name: body.name ?? id, country: body.country } as CompanyProfile);
          const nextBudget = body.budget !== undefined
            ? (body.budget === null ? null : { ...(base.budget ?? {}), ...body.budget })
            : base.budget;
          const nextLocal = body.localFinancials !== undefined
            ? (body.localFinancials === null
                ? null
                : { ...(base.localFinancials ?? { currency: body.localFinancials.currency }), ...body.localFinancials })
            : base.localFinancials;
          return {
            ...base,
            ...body,
            ...(nextBudget !== undefined ? { budget: nextBudget as CompanyProfile['budget'] } : {}),
            ...(nextLocal !== undefined ? { localFinancials: nextLocal as CompanyProfile['localFinancials'] } : {}),
            id,
          };
        });
        json(res, 200, merged);
        return;
      }
      if (method === 'POST' && p === '/v1/companies') {
        guardHostRuntimeWrites();
        const body = asObjectBody<CompanyProfile>(await readJson(req));
        if (!body.id || !body.name || !body.country) {
          json(res, 400, { error: 'id, name and country are required' });
          return;
        }
        json(res, 201, upsertCompany(requireProfileIdentity(body)));
        return;
      }

      const completenessMatch = p.match(/^\/v1\/companies\/([\w-]+)\/completeness$/);
      if (method === 'GET' && completenessMatch) {
        json(res, 200, profileCompleteness(requireCompany(completenessMatch[1])));
        return;
      }

      if (method === 'GET' && p === '/v1/match') {
        const company = requireCompany(url.searchParams.get('companyId') ?? undefined);
        const weights = learnWeightsForCompany(listApplications(), company.id, grants);
        json(res, 200, matchGrants(company, grants, lang, now, weights));
        return;
      }
      if (method === 'POST' && p === '/v1/match') {
        const body = asObjectBody<{ company?: CompanyProfile; companyId?: string; lang?: Lang }>(await readJson(req));
        const l: Lang = bodyLang(body.lang, lang);
        const company = body.company !== undefined ? requireProfile(body.company) : requireCompany(body.companyId);
        if (!company) {
          json(res, 400, { error: 'body must contain a company profile or companyId' });
          return;
        }
        const weights = learnWeightsForCompany(listApplications(), company.id, grants);
        json(res, 200, matchGrants(company, grants, l, now, weights));
        return;
      }

      if (method === 'GET' && p === '/v1/draft') {
        const company = requireCompany(url.searchParams.get('companyId') ?? undefined);
        const grantId = url.searchParams.get('grantId') ?? '';
        const g = getGrant(grants, grantId);
        if (!g) {
          json(res, 404, { error: 'grant not found', id: grantId });
          return;
        }
        json(res, 200, { grantId: g.id, lang, markdown: generateDraft(company, g, lang) });
        return;
      }
      if (method === 'POST' && p === '/v1/draft') {
        const body = asObjectBody<{ company?: CompanyProfile; companyId?: string; grantId: string; lang?: Lang }>(await readJson(req));
        const l: Lang = bodyLang(body.lang, lang);
        if (!body.grantId) {
          json(res, 400, { error: 'body must contain company and grantId' });
          return;
        }
        const company = body.company !== undefined ? requireProfile(body.company) : requireCompany(body.companyId);
        const g = getGrant(grants, body.grantId);
        if (!g) {
          json(res, 404, { error: 'grant not found', id: body.grantId });
          return;
        }
        json(res, 200, { grantId: g.id, lang: l, markdown: generateDraft(company, g, l) });
        return;
      }

      if (method === 'GET' && p === '/v1/orchestrate') {
        const company = requireCompany(url.searchParams.get('companyId') ?? undefined);
        json(res, 200, orchestrate(company, grants, lang, now));
        return;
      }
      if (method === 'POST' && p === '/v1/orchestrate') {
        const body = asObjectBody<{ company?: CompanyProfile; companyId?: string; lang?: Lang }>(await readJson(req));
        const l: Lang = bodyLang(body.lang, lang);
        const company = body.company !== undefined ? requireProfile(body.company) : requireCompany(body.companyId);
        json(res, 200, orchestrate(company, grants, l, now));
        return;
      }

      if (method === 'GET' && p === '/v1/briefing') {
        const company = requireCompany(url.searchParams.get('companyId') ?? undefined);
        const weights = learnWeightsForCompany(listApplications(), company.id, grants);
        const match = matchGrants(company, grants, lang, now, weights);
        const completeness = profileCompleteness(company);
        const reminders = listDeadlines(grants, lang, { maxDays: 45, now });
        json(res, 200, generateBriefing(match, completeness, reminders, lang));
        return;
      }

      if (method === 'GET' && p === '/v1/reminders') {
        const maxDays = parseDays(url, 45);
        const includeClosed = url.searchParams.get('closed') === '1';
        json(res, 200, listDeadlines(grants, lang, { maxDays, includeClosed, now }));
        return;
      }

      if (method === 'GET' && p === '/v1/applications') {
        const companyId = url.searchParams.get('companyId');
        const rows = listApplications().filter((a) => !companyId || a.companyId === companyId);
        json(res, 200, rows.map((a) => {
          const g = getGrant(grants, a.grantId);
          return {
            ...a,
            grantName: g ? pick(g.name, lang) : a.grantId,
            provider: g?.provider,
            phase: g?.phase,
          };
        }));
        return;
      }
      if (method === 'POST' && p === '/v1/applications') {
        guardHostRuntimeWrites();
        const body = asObjectBody<Partial<ApplicationRecord>>(await readJson(req));
        validateApplicationPayload(body);
        if (!body.companyId || !body.grantId) {
          json(res, 400, { error: 'companyId and grantId are required' });
          return;
        }
        if (!getCompany(body.companyId)) {
          json(res, 404, { error: 'company not found', id: body.companyId });
          return;
        }
        if (!getGrant(grants, body.grantId)) {
          json(res, 404, { error: 'grant not found', id: body.grantId });
          return;
        }
        const stamp = new Date().toISOString();
        const g = getGrant(grants, body.grantId)!;
        const co = getCompany(body.companyId);
        const mutation = upsertApplicationForGrant(body.companyId, body.grantId, (current) => {
          const status = body.status ?? current?.status ?? 'identified';
          const nextNotes = body.notes === null ? undefined : (body.notes ?? current?.notes);
          const nextRequestedSEK = body.requestedSEK === null
            ? undefined
            : (body.requestedSEK ?? (current ? current.requestedSEK : co?.budget?.requestedSEK));
          if (current) {
            const { notes: _prevNotes, requestedSEK: _prevReq, ...restCurrent } = current;
            return {
              ...restCurrent,
              status,
              ...(nextNotes !== undefined ? { notes: nextNotes } : {}),
              lang: bodyLang(body.lang, current.lang),
              ...(nextRequestedSEK !== undefined ? { requestedSEK: nextRequestedSEK } : {}),
              checklist: body.checklist ?? current.checklist,
              updatedAt: stamp,
              submittedAt: status === 'submitted' ? (current.submittedAt ?? stamp) : current.submittedAt,
            };
          }
          return {
            id: newId('app'),
            companyId: body.companyId!,
            grantId: body.grantId!,
            status,
            ...(nextNotes !== undefined ? { notes: nextNotes } : {}),
            lang: bodyLang(body.lang, lang),
            createdAt: stamp,
            updatedAt: stamp,
            submittedAt: status === 'submitted' ? stamp : undefined,
            ...(nextRequestedSEK !== undefined ? { requestedSEK: nextRequestedSEK } : {}),
            checklist: body.checklist ?? defaultChecklist(g),
          };
        });
        json(res, mutation.created ? 201 : 200, mutation.application);
        return;
      }

      const appMatch = p.match(/^\/v1\/applications\/([\w-]+)$/);
      if (method === 'PATCH' && appMatch) {
        guardHostRuntimeWrites();
        const id = appMatch[1];
        if (!getApplication(id)) {
          json(res, 404, { error: 'application not found', id });
          return;
        }
        const body = asObjectBody<Partial<ApplicationRecord>>(await readJson(req));
        validateApplicationPayload(body);
        const stamp = new Date().toISOString();
        const updated = updateApplication(id, (current) => {
          const status = (body.status && PIPELINE_SET.has(body.status) ? body.status : current.status) as PipelineStatus;
          const nextNotes = body.notes === null ? undefined : (body.notes ?? current.notes);
          const nextRequestedSEK = body.requestedSEK === null ? undefined : (body.requestedSEK ?? current.requestedSEK);
          const { notes: _prevNotes, requestedSEK: _prevReq, ...restCurrent } = current;
          return {
            ...restCurrent,
            status,
            ...(nextNotes !== undefined ? { notes: nextNotes } : {}),
            lang: bodyLang(body.lang, current.lang),
            ...(nextRequestedSEK !== undefined ? { requestedSEK: nextRequestedSEK } : {}),
            checklist: body.checklist ?? current.checklist,
            updatedAt: stamp,
            submittedAt: status === 'submitted' ? (current.submittedAt ?? stamp) : current.submittedAt,
          };
        });
        if (!updated) json(res, 404, { error: 'application not found', id });
        else json(res, 200, updated);
        return;
      }
      if (method === 'DELETE' && appMatch) {
        guardHostRuntimeWrites();
        if (!deleteApplication(appMatch[1])) json(res, 404, { error: 'application not found', id: appMatch[1] });
        else json(res, 200, { ok: true, id: appMatch[1] });
        return;
      }

      if (method === 'GET' && p === '/v1/webhooks') {
        json(res, 200, listWebhooks());
        return;
      }
      if (method === 'POST' && p === '/v1/webhooks') {
        guardHostRuntimeWrites();
        const body = asObjectBody<{ url?: string; thresholdDays?: number }>(await readJson(req));
        // Validate the complete URL, not only its prefix: `https://`, credentials,
        // whitespace and excessively large targets must never reach persistence.
        const webhookUrl = validateWebhookUrl(body.url);
        const thresholdDays = body.thresholdDays ?? 14;
        if (!Number.isInteger(thresholdDays) || thresholdDays < 1 || thresholdDays > 365) {
          json(res, 400, { error: 'thresholdDays must be an integer between 1 and 365' });
          return;
        }
        if (!webhookHostAllowed(webhookUrl, cfg)) {
          json(res, 400, {
            error: `webhook host is not allowed; set SALESOS_GRANTS_WEBHOOK_HOSTS to include it (allowed: ${(cfg.webhookHosts ?? []).join(', ')})`,
          });
          return;
        }
        // T-032b: refuse a target that resolves into a blocked range before it is
        // ever stored, instead of discovering it at dispatch time. With the policy
        // off this is a no-op and no DNS query is made.
        const target = await guardWebhookTarget(webhookUrl);
        if (!target.allowed) {
          json(res, 400, { error: `webhook target refused: ${target.reason}`, policy: webhookIpPolicy });
          return;
        }
        json(res, 201, upsertWebhook({
          id: newId('hook'),
          url: webhookUrl,
          thresholdDays,
          createdAt: new Date().toISOString(),
        }));
        return;
      }
      const hookMatch = p.match(/^\/v1\/webhooks\/([\w-]+)$/);
      if (method === 'DELETE' && hookMatch) {
        guardHostRuntimeWrites();
        if (!deleteWebhook(hookMatch[1])) json(res, 404, { error: 'webhook not found' });
        else json(res, 200, { ok: true });
        return;
      }

      if (method === 'GET' && p === '/v1/strategy') {
        const company = requireCompany(url.searchParams.get('companyId') ?? undefined);
        json(res, 200, orchestrate(company, grants, lang, now).strategy);
        return;
      }
      if (method === 'GET' && p === '/v1/aid') {
        const company = requireCompany(url.searchParams.get('companyId') ?? undefined);
        json(res, 200, aidHeadroom(company, listApplications()));
        return;
      }
      if (method === 'GET' && p === '/v1/freshness') {
        json(res, 200, catalogFreshness(grants, now, parseDays(url, DEFAULT_STALE_AFTER_DAYS)));
        return;
      }

      if (method === 'GET' && (p === '/v1/calendar.ics' || p === '/v1/calendar')) {
        const maxDays = parseDays(url, 45);
        const body = toIcs(listDeadlines(grants, lang, { maxDays, now }), lang, now);
        res.writeHead(200, {
          'Content-Type': 'text/calendar; charset=utf-8',
          'Content-Disposition': 'attachment; filename="salesos-grants-deadlines.ics"',
          ...cors,
        });
        res.end(body);
        return;
      }
      if (method === 'GET' && p === '/v1/report') {
        const company = requireCompany(url.searchParams.get('companyId') ?? undefined);
        const safeFilenameId = company.id.replace(/[^A-Za-z0-9_-]/g, '_') || 'company';
        res.writeHead(200, {
          'Content-Type': 'text/markdown; charset=utf-8',
          'Content-Disposition': `attachment; filename="${safeFilenameId}-strategy.md"`,
          ...cors,
        });
        res.end(orchestrate(company, grants, lang, now).strategy.reportMarkdown);
        return;
      }
      if (method === 'GET' && p === '/v1/compare') {
        const company = requireCompany(url.searchParams.get('companyId') ?? undefined);
        const ids = (url.searchParams.get('ids') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
        const weights = learnWeightsForCompany(listApplications(), company.id, grants);
        const selected = matchGrants(company, grants, lang, now, weights).matches.filter((m) => ids.includes(m.grantId));
        json(res, 200, { companyId: company.id, lang, matches: selected });
        return;
      }
      if (method === 'GET' && p === '/v1/reminders/dispatch') {
        // Preview: what would be sent now, and what the dedup log would skip.
        const delivered = new Set(listDispatchLog().map((entry) => entry.key));
        json(res, 200, { dryRun: true, payloads: previewDispatch(grants, listWebhooks(), lang, now, delivered) });
        return;
      }
      if (method === 'POST' && p === '/v1/reminders/dispatch') {
        const body = asObjectBody<{ dryRun?: boolean; force?: boolean }>(await readJson(req));
        const delivered = new Set(listDispatchLog().map((entry) => entry.key));
        const payloads = previewDispatch(grants, listWebhooks(), lang, now, delivered);
        if (body.dryRun !== false) {
          json(res, 200, { dryRun: true, payloads });
          return;
        }
        // Preview stays free; a real send in any mode needs the explicit flag.
        guardLiveDispatch();
        const result = await enqueueDispatch(async () => {
          // Re-read the durable log inside the queue. A previous request may
          // have completed between the initial preview and this send.
          const currentDelivered = new Set(listDispatchLog().map((entry) => entry.key));
          const currentPayloads = previewDispatch(grants, listWebhooks(), lang, now, currentDelivered);
          // A closing date is announced to a hook once. `force` re-sends anyway,
          // for an operator who has decided the previous send was lost.
          const sent = await fireDispatch(currentPayloads, {
            delivered: currentDelivered,
            force: body.force === true,
            guard: guardWebhookTarget,
          });
          for (const sentResult of sent) {
            if (sentResult.ok && sentResult.delivered?.length) {
              recordDispatch(sentResult.delivered, sentResult.hookId);
            }
          }
          return { payloads: currentPayloads, sent };
        });
        json(res, 200, { dryRun: false, force: body.force === true, ...result });
        return;
      }

      if (method === 'GET' || method === 'HEAD') {
        const file = resolveStatic(p);
        if (file) {
          sendFile(res, file, {}, method === 'HEAD');
          if (verbose) {
            logLine(buildLogLine({ level: 'info', method, path: metricRoute, status: 200, durationMs: Date.now() - startedAt, message: requestId }));
          }
          return;
        }
      }

      json(res, 404, { error: 'not found', path: p });
      if (verbose) {
        logLine(buildLogLine({ level: 'info', method, path: metricRoute, status: 404, durationMs: Date.now() - startedAt, message: requestId }));
      }
    } catch (err) {
      const status = (err as { status?: number }).status ?? 500;
      // Typed errors (capability guards, host-contract errors) carry a stable
      // code so a client can branch on it; legacy errors keep the `{ error }`
      // shape they had before, so nothing that already matches on it breaks.
      const coded = err as { code?: unknown; capability?: unknown; envVar?: unknown };
      // Server-side failures must be diagnosable after the fact; client errors
      // (4xx) are expected and would only be noise. The correlation id lets an
      // operator match a customer report to the log line.
      if (status >= 500) {
        logLine(buildLogLine({
          level: 'error',
          method,
          path: metricRoute,
          status,
          durationMs: Date.now() - startedAt,
          message: `${requestId} ${(err as Error).message}`,
        }));
      } else if (verbose) {
        logLine(buildLogLine({ level: 'info', method, path: metricRoute, status, durationMs: Date.now() - startedAt, message: requestId }));
      }
      json(res, status, {
        error: (err as Error).message,
        ...(typeof coded.code === 'string' ? { code: coded.code } : {}),
        ...(typeof coded.capability === 'string' ? { capability: coded.capability } : {}),
        ...(typeof coded.envVar === 'string' ? { envVar: coded.envVar } : {}),
      });
    }
  });

  // Bound the connection lifecycle as well as JSON bodies. These defaults keep
  // an abandoned/slow client from holding a request open indefinitely while
  // still leaving the application-level webhook timeout independent.
  server.requestTimeout = 30_000;
  server.headersTimeout = 15_000;
  server.keepAliveTimeout = 1_000;
  server.maxRequestsPerSocket = 1_000;

  return server;
}

/**
 * Start the API server; resolves when listening.
 * Default bind is loopback (T-010/HD-007: the API is an internal sidecar until
 * a public deployment model is decided); override with `--host`, the
 * `host` option or `SALESOS_GRANTS_HOST`.
 */
export function startServer(options: ServerOptions = {}): Promise<http.Server> {
  // Validate the resolved port at this boundary (the CLI already validates
  // `--port`): a `PORT=abc`/fractional/out-of-range value must fail with an
  // actionable message, not Node's internal listen() error or a silent
  // ephemeral bind for `PORT=`.
  const rawPort: unknown = options.port ?? process.env.PORT ?? 3000;
  const port = typeof rawPort === 'string'
    ? (/^\d+$/.test(rawPort.trim()) ? Number(rawPort.trim()) : Number.NaN)
    : rawPort;
  if (typeof port !== 'number' || !Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`invalid server port '${String(rawPort)}': expected an integer between 0 and 65535 (PORT environment variable or the port option)`);
  }
  const host = options.host ?? process.env.SALESOS_GRANTS_HOST ?? '127.0.0.1';
  // Pass the resolved bind into creation so the public-exposure validation sees
  // the same address that `listen()` will actually use.
  const server = createServer({ ...options, host });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => resolve(server));
  });
}
