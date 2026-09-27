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
import { WebhookResolver, checkWebhookTarget } from '../engine/webhook-policy';
import { validateApplicationPayload, validateWebhookUrl } from './validation';

export interface ServerOptions {
  port?: number;
  host?: string;
  /** Exact value for `Access-Control-Allow-Origin` (default `'*'`). Env: `SALESOS_GRANTS_CORS_ORIGIN`. */
  corsOrigin?: string;
  /** When set, every `/v1/*` route requires header `x-api-key` with this value. Env: `SALESOS_GRANTS_API_KEY`. */
  apiKey?: string;
  /** Max JSON body size in bytes (default 1 MiB). Env: `SALESOS_GRANTS_MAX_BODY_BYTES`. */
  maxBodyBytes?: number;
  /** Maximum `/v1/*` requests per source address per rolling minute. Env: `SALESOS_GRANTS_RATE_LIMIT_PER_MINUTE`. */
  rateLimitPerMinute?: number;
  /**
   * Capability flags for the host-integration guards (T-051). Defaults to the
   * environment, where every flag is OFF; an explicit field wins. Read once at
   * `createServer` time, like the rest of the server config.
   */
  capabilities?: Partial<Capabilities>;
  /**
   * Public hostname this instance is served under (T-052), e.g.
   * `grants.salesos.se`. Env: `SALESOS_GRANTS_PUBLIC_HOST`. Used to derive the
   * `connect-src` origin in the response policy without trusting a forwarded
   * header; unset means the origin is derived from the request (forwarded host
   * and proto). Never trusted for authorization, but a non-loopback value also
   * activates the public-exposure startup guard (T-056).
   */
  publicHost?: string;
  /**
   * Public origin, scheme included (T-052), e.g. `https://grants.salesos.se`.
   * Env: `SALESOS_GRANTS_PUBLIC_ORIGIN`. Wins over `publicHost` when both are set.
   */
  publicOrigin?: string;
  /**
   * `frame-ancestors` value (T-052). Env: `SALESOS_GRANTS_FRAME_ANCESTORS`,
   * default `'none'` (the console is not embedded anywhere).
   */
  frameAncestors?: string;
  /**
   * `Strict-Transport-Security` value (T-052). Env: `SALESOS_GRANTS_HSTS`;
   * default a one-year policy with `includeSubDomains`. Set `off` to omit the
   * header (e.g. when TLS is not terminated in front of this process).
   */
  hsts?: string;
  /**
   * DNS resolver used by the outbound-webhook IP policy (T-032b). Defaults to
   * the system resolver (`dns.promises.lookup`); tests inject a stub so the
   * policy can be exercised without network access.
   */
  webhookResolver?: WebhookResolver;
}

/** Default `maxBodyBytes` (T-010 / HD-007: 1 MB, env-configurable). */
export const DEFAULT_MAX_BODY_BYTES = 1024 * 1024;
/** Default application-level request budget; an edge proxy remains recommended. */
export const DEFAULT_RATE_LIMIT_PER_MINUTE = 600;

/**
 * Minimal structured logging (T-040).
 *
 * Until now the API emitted nothing: a 500 (for example an unreadable runtime
 * state file) was visible only to the caller, never in the service log, so the
 * failure could not be diagnosed after the fact. Only *server-side* failures
 * are logged; 4xx are expected client behaviour and stay silent to avoid noise.
 * Set `SALESOS_GRANTS_REQUEST_LOG=1` to log a line per request as well.
 */
export interface LogLine {
  level: 'error' | 'info';
  ts: string;
  service: 'salesos-grants';
  method?: string;
  path?: string;
  status?: number;
  durationMs?: number;
  message?: string;
}

export function buildLogLine(fields: Omit<LogLine, 'service' | 'ts'> & { ts?: string }): LogLine {
  const { ts, ...rest } = fields;
  return { ...rest, ts: ts ?? new Date().toISOString(), service: 'salesos-grants' };
}

export function logLine(line: LogLine): void {
  const stream = line.level === 'error' ? process.stderr : process.stdout;
  stream.write(`${JSON.stringify(line)}\n`);
}

function requestLoggingEnabled(): boolean {
  return process.env.SALESOS_GRANTS_REQUEST_LOG === '1';
}

export interface ResolvedServerConfig {
  corsOrigin: string;
  apiKey?: string;
  maxBodyBytes: number;
  rateLimitPerMinute: number;
  /**
   * Optional outbound-webhook host allowlist (`SALESOS_GRANTS_WEBHOOK_HOSTS`,
   * comma-separated hostnames). Unset keeps today's behaviour (scheme-checked
   * only); set it in any deployment where the sidecar can reach internal
   * services, because a webhook URL is otherwise an operator-controlled request
   * from inside the network (T-032/D-03).
   */
  webhookHosts?: string[];
  /** Public hostname for the browser policy (T-052); see `ServerOptions.publicHost`. */
  publicHost?: string;
  /** Public origin for the browser policy (T-052); see `ServerOptions.publicOrigin`. */
  publicOrigin?: string;
  /** `frame-ancestors` value (T-052). Default `'none'`. */
  frameAncestors: string;
  /** `Strict-Transport-Security` value (T-052); `undefined` means the header is omitted. */
  hsts?: string;
}

/** Default HSTS value (T-052). */
export const DEFAULT_HSTS = 'max-age=31536000; includeSubDomains';

/**
 * Normalise an operator-supplied hostname (T-052).
 *
 * The value ends up in a response header, so anything that is not a plain
 * hostname is rejected rather than escaped: `evil.test; script-src *` must never
 * reach `Content-Security-Policy`.
 */
export function normalisePublicHost(value: string | undefined): string | undefined {
  const raw = (value ?? '').trim();
  if (!raw) return undefined;
  const host = raw.replace(/^https?:\/\//i, '').replace(/\/.*$/, '').toLowerCase();
  const match = /^([a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*)(?::(\d{1,5}))?$/.exec(host);
  if (!match) return undefined;
  if (match[2] !== undefined && Number(match[2]) > 65535) return undefined;
  return host;
}

/** Normalise an operator-supplied origin to `<scheme>://<host>` (T-052). */
export function normalisePublicOrigin(value: string | undefined): string | undefined {
  const raw = (value ?? '').trim();
  if (!raw) return undefined;
  const match = /^(https?):\/\/([^/?#\s]+)\/?$/i.exec(raw);
  if (!match) return undefined;
  const host = normalisePublicHost(match[2]);
  return host ? `${match[1].toLowerCase()}://${host}` : undefined;
}

function safeFrameAncestors(value: string | undefined): string {
  const raw = (value ?? '').trim();
  if (!raw) return "'none'";
  const tokens = raw.split(/\s+/);
  if (tokens.includes("'none'") && tokens.length !== 1) return "'none'";
  if (tokens.every((token) => token === "'none'" || token === "'self'" || Boolean(normalisePublicOrigin(token)))) {
    return tokens.join(' ');
  }
  return "'none'";
}

function safeHsts(value: string | undefined): string | undefined {
  const raw = (value ?? '').trim();
  if (raw.toLowerCase() === 'off') return undefined;
  // Only emit a syntactically constrained policy; an operator typo must not
  // become arbitrary response-header text.
  return /^max-age=\d{1,10}(?:;\s*includeSubDomains)?(?:;\s*preload)?$/i.test(raw)
    ? raw
    : DEFAULT_HSTS;
}

function safeCorsOrigin(value: string | undefined): string {
  const raw = (value ?? '*').trim();
  if (raw === '*') return raw;
  return normalisePublicOrigin(raw) ?? '*';
}

/** Resolve effective server config: explicit options win, then env, then safe defaults. */
export function resolveServerConfig(options: ServerOptions = {}): ResolvedServerConfig {
  const maxRaw = options.maxBodyBytes ?? Number(process.env.SALESOS_GRANTS_MAX_BODY_BYTES ?? DEFAULT_MAX_BODY_BYTES);
  const rateRaw = options.rateLimitPerMinute ?? Number(process.env.SALESOS_GRANTS_RATE_LIMIT_PER_MINUTE ?? DEFAULT_RATE_LIMIT_PER_MINUTE);
  const apiKeyRaw = options.apiKey ?? process.env.SALESOS_GRANTS_API_KEY;
  const hostsRaw = process.env.SALESOS_GRANTS_WEBHOOK_HOSTS;
  const hosts = hostsRaw
    ? hostsRaw.split(',').map((h) => h.trim().toLowerCase()).filter(Boolean)
    : undefined;
  const publicHost = normalisePublicHost(options.publicHost ?? process.env.SALESOS_GRANTS_PUBLIC_HOST);
  const publicOrigin = normalisePublicOrigin(options.publicOrigin ?? process.env.SALESOS_GRANTS_PUBLIC_ORIGIN);
  const frameAncestorsRaw = options.frameAncestors ?? process.env.SALESOS_GRANTS_FRAME_ANCESTORS;
  const hstsRaw = options.hsts ?? process.env.SALESOS_GRANTS_HSTS ?? DEFAULT_HSTS;
  return {
    corsOrigin: safeCorsOrigin(options.corsOrigin ?? process.env.SALESOS_GRANTS_CORS_ORIGIN),
    apiKey: typeof apiKeyRaw === 'string' && apiKeyRaw.trim() ? apiKeyRaw : undefined,
    maxBodyBytes: Number.isInteger(maxRaw) && maxRaw > 0 && maxRaw <= 50 * 1024 * 1024 ? maxRaw : DEFAULT_MAX_BODY_BYTES,
    rateLimitPerMinute: Number.isInteger(rateRaw) && rateRaw > 0 && rateRaw <= 100_000 ? rateRaw : DEFAULT_RATE_LIMIT_PER_MINUTE,
    webhookHosts: hosts && hosts.length ? hosts : undefined,
    publicHost,
    publicOrigin,
    frameAncestors: safeFrameAncestors(frameAncestorsRaw),
    hsts: safeHsts(hstsRaw),
  };
}

/**
 * The public origin this instance is served under, when an operator has stated it
 * (T-052). `SALESOS_GRANTS_PUBLIC_ORIGIN` wins; `SALESOS_GRANTS_PUBLIC_HOST` gets a
 * scheme inferred (https for anything that is not loopback, because a named host
 * is by definition reached through the deployment's TLS front end). `undefined`
 * means "derive it from the request instead".
 */
export function configuredPublicOrigin(cfg: ResolvedServerConfig): string | undefined {
  if (cfg.publicOrigin) return cfg.publicOrigin;
  if (!cfg.publicHost) return undefined;
  const loopback = /^(localhost|127\.0\.0\.1)(:\d{1,5})?$/.test(cfg.publicHost);
  return `${loopback ? 'http' : 'https'}://${cfg.publicHost}`;
}

/**
 * A process that only listens on loopback is a sidecar, even if an individual
 * request carries a public-looking Host header. Everything else is treated as
 * public: failing closed here is preferable to guessing whether an unknown bind
 * address is reachable through a load balancer, container network or proxy.
 */
export function isLoopbackBindHost(value: string | undefined): boolean {
  const host = (value ?? '').trim().toLowerCase().replace(/^\[|\]$/g, '');
  return host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '::ffff:127.0.0.1';
}

function isLoopbackOrigin(origin: string): boolean {
  try {
    return isLoopbackBindHost(new URL(origin).hostname);
  } catch {
    return false;
  }
}

function isLoopbackConfiguredHost(host: string | undefined): boolean {
  if (!host) return false;
  try {
    return isLoopbackBindHost(new URL(`http://${host}`).hostname);
  } catch {
    return false;
  }
}

/** Startup error for a configuration that would expose a permissive sidecar. */
export class PublicExposureConfigurationError extends Error {
  readonly code = 'PUBLIC_EXPOSURE_CONFIG_INVALID';

  constructor(message: string) {
    super(`Public exposure configuration is unsafe: ${message}`);
    this.name = 'PublicExposureConfigurationError';
  }
}

/**
 * Require the explicit controls that turn the loopback-first sidecar into a
 * public service. This runs at `createServer()` time as well as through
 * `startServer()`, so embedders cannot accidentally bypass the startup check by
 * calling `server.listen()` themselves.
 *
 * The three controls deliberately map to the audit's production blockers:
 * authenticated `/v1` routes, a non-wildcard same-origin browser policy, and
 * private-address blocking before the service sends a webhook from its network.
 */
export function assertPublicExposureConfiguration(
  options: ServerOptions,
  cfg: ResolvedServerConfig,
  webhookIpPolicy: WebhookIpPolicy,
): void {
  const bindHost = options.host ?? process.env.SALESOS_GRANTS_HOST ?? '127.0.0.1';
  const origin = configuredPublicOrigin(cfg);
  // Inspect both inputs, not just the effective origin. PUBLIC_ORIGIN wins for
  // browser-policy rendering, but it must not let an external PUBLIC_HOST be
  // hidden by a contradictory loopback origin.
  const publicHostDeclared = Boolean(cfg.publicHost && !isLoopbackConfiguredHost(cfg.publicHost));
  const publicOriginDeclared = Boolean(cfg.publicOrigin && !isLoopbackOrigin(cfg.publicOrigin));
  const effectivePublicOrigin = Boolean(origin && !isLoopbackOrigin(origin));
  const externallyBound = !isLoopbackBindHost(bindHost);
  if (!publicHostDeclared && !publicOriginDeclared && !externallyBound) return;

  if (!cfg.apiKey) {
    throw new PublicExposureConfigurationError('SALESOS_GRANTS_API_KEY (or apiKey) is required.');
  }
  if (!origin || !effectivePublicOrigin || !origin.startsWith('https://')) {
    throw new PublicExposureConfigurationError(
      'an explicit HTTPS SALESOS_GRANTS_PUBLIC_ORIGIN or SALESOS_GRANTS_PUBLIC_HOST is required.',
    );
  }
  if (cfg.corsOrigin === '*' || cfg.corsOrigin !== origin) {
    throw new PublicExposureConfigurationError(
      'SALESOS_GRANTS_CORS_ORIGIN (or corsOrigin) must exactly equal the public origin, never `*`.',
    );
  }
  if (webhookIpPolicy !== 'block-private') {
    throw new PublicExposureConfigurationError(
      'SALESOS_GRANTS_WEBHOOK_IP_POLICY=block-private is required.',
    );
  }
}

function firstHeader(value: string | string[] | undefined): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw === undefined ? undefined : raw;
}

/** The origin the *browser* used, from the proxy headers when present (T-052). */
function requestOrigin(req: http.IncomingMessage, cfg: ResolvedServerConfig): string | undefined {
  const forwardedProto = firstHeader(req.headers['x-forwarded-proto'])?.trim().toLowerCase();
  const proto = forwardedProto && /^https?$/.test(forwardedProto)
    ? forwardedProto
    : (req.socket as { encrypted?: boolean }).encrypted
      ? 'https'
      : 'http';
  // Take the first value that normalises: a proxy header that is missing or
  // unparseable falls back to `Host` instead of dropping the origin entirely.
  const host =
    normalisePublicHost(firstHeader(req.headers['x-forwarded-host'])) ??
    normalisePublicHost(firstHeader(req.headers.host));
  return host ? `${proto}://${host}` : undefined;
}

/**
 * Response headers every deployment gets (T-052).
 *
 * The console is a static, same-origin application: it loads its own JS/CSS, one
 * local image, the two Google font files referenced by `web/index.html`, and it
 * talks to `/v1/*` on the same origin. Nothing else is needed, so the policy
 * allows nothing else — an injected script has nowhere to send data, and no
 * external host can be reached from the page.
 *
 * `connect-src` names the origin explicitly as well as `'self'`, so the policy
 * still describes the deployment correctly when the browser's origin is the
 * public host behind a TLS-terminating proxy while the process sees plain HTTP.
 * The origin comes from configuration when the operator stated it, otherwise
 * from `X-Forwarded-Proto`/`Host` — values that end up in a header are
 * normalised and rejected if they are not a plain hostname.
 *
 * `style-src` carries **no** `'unsafe-inline'` (T-054): the console has no
 * inline `style` attributes, no inline style block and no inline event
 * handlers — every rule lives in `web/styles.css`, which is why the policy can
 * be strict. `test/console-style-policy.test.mjs` fails if markup-level styling
 * comes back, so the policy and the markup cannot drift apart silently.
 */
export function securityHeaders(cfg: ResolvedServerConfig, req: http.IncomingMessage): Record<string, string> {
  const origin = configuredPublicOrigin(cfg) ?? requestOrigin(req, cfg);
  const headers: Record<string, string> = {
    'Content-Security-Policy': [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com data:",
      "img-src 'self' data:",
      `connect-src ${origin ? `'self' ${origin}` : "'self'"}`,
      "object-src 'none'",
      "base-uri 'none'",
      "form-action 'self'",
      `frame-ancestors ${cfg.frameAncestors}`,
    ].join('; '),
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'geolocation=(), microphone=(), camera=(), payment=(), usb=()',
  };
  // `X-Frame-Options` is the legacy companion of `frame-ancestors`; sending DENY
  // while an operator has allowed an ancestor would contradict itself, so the
  // legacy header only goes out for the default deny-all policy.
  if (cfg.frameAncestors === "'none'") headers['X-Frame-Options'] = 'DENY';
  // HSTS is meaningless — and misleading — on a plain-HTTP response, so it is
  // sent only when the effective origin is https.
  if (cfg.hsts && origin?.startsWith('https://')) headers['Strict-Transport-Security'] = cfg.hsts;
  return headers;
}

/** True when the host may be used as a webhook target under the current policy. */
export function webhookHostAllowed(url: string, cfg: ResolvedServerConfig): boolean {
  if (!cfg.webhookHosts) return true;
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return false;
  }
  return cfg.webhookHosts.includes(host);
}

const REQUEST_ID_PATTERN = /^[A-Za-z0-9._-]{1,64}$/;

/**
 * Correlation id for one request: reuse a well-formed caller-supplied
 * `x-request-id`, otherwise generate one. Anything that is not a simple token
 * (CRLF, spaces, very long values) is rejected so a header can never inject
 * header or log lines.
 */
export function resolveRequestId(raw: string | string[] | undefined): string {
  const candidate = Array.isArray(raw) ? raw[0] : raw;
  return typeof candidate === 'string' && REQUEST_ID_PATTERN.test(candidate)
    ? candidate
    : randomUUID();
}

function corsHeaders(cfg: ResolvedServerConfig): Record<string, string> {
  const headers: Record<string, string> = {
    'Access-Control-Allow-Origin': cfg.corsOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Api-Key',
  };
  if (cfg.corsOrigin !== '*') headers['Vary'] = 'Origin';
  return headers;
}

function readBody(req: http.IncomingMessage, maxBytes: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    let settled = false;
    const fail = (err: unknown): void => {
      if (!settled) {
        settled = true;
        reject(err);
      }
    };
    req.on('data', (chunk: Buffer) => {
      if (settled) return;
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      size += buf.length;
      if (size > maxBytes) {
        // Stop accumulating and drain the rest so the socket stays usable;
        // the caller then answers 413 on a clean connection (no ECONNRESET).
        const err = Object.assign(new Error(`request body exceeds ${maxBytes} bytes`), { status: 413 });
        settled = true;
        req.removeAllListeners('data');
        req.resume();
        req.once('end', () => reject(err));
        req.once('error', (e) => reject(e));
        return;
      }
      chunks.push(buf);
    });
    req.on('end', () => {
      if (!settled) {
        settled = true;
        resolve(Buffer.concat(chunks).toString('utf8'));
      }
    });
    req.on('error', fail);
  });
}

/** Require the parsed JSON body to be an object (JSON strings/arrays → 400, never 500). */
function asObjectBody<T>(input: unknown): T {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw Object.assign(new Error('request body must be a JSON object'), { status: 400 });
  }
  return input as T;
}

/**
 * Validate an inline company profile the same way the engine expects it
 * (T-005 approach). Identity + shape rules live in `src/profile.ts`, shared with
 * the host adapter port (T-051) so the two boundaries cannot drift.
 */
function requireProfile(input: unknown): CompanyProfile {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw Object.assign(new Error('body must contain a company profile object with id, name and country'), { status: 400 });
  }
  // T-040: a mistyped figure would silently degrade to `unknown` in every rule.
  return requireProfileIdentity(input);
}

function parseLang(url: URL): Lang {
  const q = url.searchParams.get('lang');
  return q === 'en' ? 'en' : 'sv';
}

/** Strict lang for `/v1/*`: unknown values are a 400 (T-010/HD-007), not a silent fallback. */
function parseLangStrict(url: URL): Lang {
  const q = url.searchParams.get('lang');
  if (q === null) return 'sv';
  if (q === 'sv' || q === 'en') return q;
  throw Object.assign(new Error(`unsupported lang '${q}' (expected sv|en)`), { status: 400 });
}

/** Validate an optional `lang` field in a JSON body against the query fallback. */
function bodyLang(input: unknown, fallback: Lang): Lang {
  if (input === undefined) return fallback;
  if (input === 'sv' || input === 'en') return input;
  throw Object.assign(new Error(`unsupported lang '${String(input)}' (expected sv|en)`), { status: 400 });
}

function parseNow(url: URL): Date {
  const q = url.searchParams.get('now');
  if (q === null || q === '') return new Date();
  const d = new Date(q);
  if (!Number.isNaN(d.getTime())) return d;
  throw Object.assign(new Error(`now must be a valid ISO timestamp (got '${q}')`), { status: 400 });
}

/**
 * Read a bounded positive-integer query parameter (`days`).
 *
 * Previously `?days=abc` produced `NaN`, which silently compared false against
 * every countdown and returned an empty 200 list — a client typo looked exactly
 * like "no deadlines". Fail loudly with 400 instead (T-010 validation stance).
 */
function parseDays(url: URL, fallback: number, max = 3650): number {
  const raw = url.searchParams.get('days');
  if (raw === null || raw === '') return fallback;
  if (!/^\d+$/.test(raw)) {
    throw Object.assign(new Error(`days must be a positive integer (got '${raw}')`), { status: 400 });
  }
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 1 || value > max) {
    throw Object.assign(new Error(`days must be between 1 and ${max} (got '${raw}')`), { status: 400 });
  }
  return value;
}

/** Constant-time comparison of the shared secret (length-independent). */
export function apiKeyMatches(provided: string | undefined, expected: string): boolean {
  if (typeof provided !== 'string') return false;
  const a = createHash('sha256').update(provided, 'utf8').digest();
  const b = createHash('sha256').update(expected, 'utf8').digest();
  return timingSafeEqual(a, b);
}

function requireCompany(id: string | undefined): CompanyProfile {
  if (!id) throw Object.assign(new Error('companyId required'), { status: 400 });
  const c = getCompany(id);
  if (!c) throw Object.assign(new Error(`company not found: ${id}`), { status: 404 });
  return c;
}

const PIPELINE_SET = new Set<string>(PIPELINE_STATUSES);

/**
 * How often the catalog files are fingerprinted for changes (T-045). A host that
 * edits `data/grants/*.json` used to need a full restart to see the change; the
 * sidecar now picks it up on the next request after the interval.
 *
 * Set `SALESOS_GRANTS_CATALOG_REFRESH_MS=0` to pin the catalog to the one loaded
 * at boot (the pre-T-045 behaviour); values are clamped to 0–60000 ms and a
 * non-numeric value falls back to the default.
 */
export const DEFAULT_CATALOG_REFRESH_MS = 2_000;

export function resolveCatalogRefreshMs(raw: string | undefined): number {
  if (raw === undefined || !/^\d+$/.test(raw.trim())) return DEFAULT_CATALOG_REFRESH_MS;
  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed)) return DEFAULT_CATALOG_REFRESH_MS;
  return Math.min(parsed, 60_000);
}

/** Create (but do not start) the standalone HTTP API + console server. */
export function createServer(options: ServerOptions = {}): http.Server {
  const cfg = resolveServerConfig(options);
  // Read this before creating any server state: an external bind or declared
  // public origin must never start with the old permissive defaults.
  const webhookIpPolicy = resolveWebhookIpPolicy();
  assertPublicExposureConfiguration(options, cfg, webhookIpPolicy);
  const cors = corsHeaders(cfg);
  const metrics = createMetrics();
  // Small in-process guardrail for accidental loops and basic abuse. It is not
  // a substitute for an edge/WAF limiter, but it keeps a single instance from
  // accepting an unbounded request stream when no edge policy is present.
  const rateBuckets = new Map<string, { windowStartedAt: number; count: number }>();
  function rateLimit(req: http.IncomingMessage): { allowed: boolean; retryAfterSeconds: number } {
    const now = Date.now();
    const source = req.socket.remoteAddress ?? 'unknown';
    let bucket = rateBuckets.get(source);
    if (!bucket || now - bucket.windowStartedAt >= 60_000) {
      if (rateBuckets.size >= 10_000) {
        const oldest = rateBuckets.keys().next().value;
        if (typeof oldest === 'string') rateBuckets.delete(oldest);
      }
      bucket = { windowStartedAt: now, count: 0 };
      rateBuckets.set(source, bucket);
    }
    bucket.count += 1;
    const remainingMs = Math.max(0, 60_000 - (now - bucket.windowStartedAt));
    return {
      allowed: bucket.count <= cfg.rateLimitPerMinute,
      retryAfterSeconds: Math.max(1, Math.ceil(remainingMs / 1_000)),
    };
  }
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

  const refreshIntervalMs = resolveCatalogRefreshMs(process.env.SALESOS_GRANTS_CATALOG_REFRESH_MS);
  let grants = loadGrants();
  let loadedSignature = catalogSignature();
  /** 'error' means the newest files failed validation and the last good catalog is still served. */
  let catalogState: 'ok' | 'error' = 'ok';
  let lastCatalogError = '';
  let lastCatalogCheck = Date.now();

  /**
   * Reload when the grant files change. A reload that fails validation keeps the
   * previous catalog and only degrades `catalogState` — an edit must never take
   * the running service down.
   */
  function refreshCatalog(): void {
    if (refreshIntervalMs === 0) return;
    const now = Date.now();
    if (now - lastCatalogCheck < refreshIntervalMs) return;
    lastCatalogCheck = now;
    let signature: string;
    try {
      signature = catalogSignature();
    } catch {
      return; // Unreadable right now (e.g. the directory is being replaced); retry later.
    }
    if (signature === loadedSignature) return;
    try {
      grants = loadGrants();
      loadedSignature = signature;
      catalogState = 'ok';
      lastCatalogError = '';
    } catch (err) {
      // Consume this signature either way: otherwise removing the bad file would
      // restore an already-seen signature and the error would stick forever.
      loadedSignature = signature;
      catalogState = 'error';
      const message = (err as Error).message;
      if (message !== lastCatalogError) {
        lastCatalogError = message;
        logLine(buildLogLine({
          level: 'error',
          method: 'RELOAD',
          path: 'catalog',
          status: 500,
          durationMs: 0,
          message,
        }));
      }
    }
  }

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
    refreshCatalog();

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
          logLine(buildLogLine({ level: 'info', method, path: p, status: 204, durationMs: Date.now() - startedAt, message: requestId }));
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
        json(res, runtimeState === 'ok' && catalogState === 'ok' ? 200 : 503, {
          ok: runtimeState === 'ok' && catalogState === 'ok',
          service: 'salesos-grants',
          probe: 'readiness',
          runtimeState,
          catalogState,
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
        validateProfileShape({ ...body, id, name: body.name ?? id });
        const merged = updateCompany(id, (current) => ({
          ...(current ?? { id, name: body.name ?? id, country: body.country ?? 'SE' }),
          ...body,
          id,
        }));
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
        validateProfileShape(body);
        json(res, 201, upsertCompany(body));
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
        const status = (body.status && PIPELINE_SET.has(body.status) ? body.status : 'identified') as PipelineStatus;
        const g = getGrant(grants, body.grantId)!;
        const co = getCompany(body.companyId);
        const mutation = upsertApplicationForGrant(body.companyId, body.grantId, (current) => {
          if (current) {
            return {
              ...current,
              status,
              notes: body.notes ?? current.notes,
              lang: bodyLang(body.lang, current.lang),
              requestedSEK: body.requestedSEK ?? current.requestedSEK,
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
            notes: body.notes,
            lang: bodyLang(body.lang, lang),
            createdAt: stamp,
            updatedAt: stamp,
            submittedAt: status === 'submitted' ? stamp : undefined,
            requestedSEK: body.requestedSEK ?? co?.budget?.requestedSEK,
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
          return {
            ...current,
            status,
            notes: body.notes ?? current.notes,
            requestedSEK: body.requestedSEK ?? current.requestedSEK,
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
        res.writeHead(200, {
          'Content-Type': 'text/markdown; charset=utf-8',
          'Content-Disposition': `attachment; filename="${company.id}-strategy.md"`,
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

      if (method === 'GET') {
        const file = resolveStatic(p);
        if (file) {
          sendFile(res, file);
          if (verbose) {
            logLine(buildLogLine({ level: 'info', method, path: p, status: 200, durationMs: Date.now() - startedAt, message: requestId }));
          }
          return;
        }
      }

      json(res, 404, { error: 'not found', path: p });
      if (verbose) {
        logLine(buildLogLine({ level: 'info', method, path: p, status: 404, durationMs: Date.now() - startedAt, message: requestId }));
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
          path: p,
          status,
          durationMs: Date.now() - startedAt,
          message: `${requestId} ${(err as Error).message}`,
        }));
      } else if (verbose) {
        logLine(buildLogLine({ level: 'info', method, path: p, status, durationMs: Date.now() - startedAt, message: requestId }));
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
  const port = options.port ?? Number(process.env.PORT ?? 3000);
  const host = options.host ?? process.env.SALESOS_GRANTS_HOST ?? '127.0.0.1';
  // Pass the resolved bind into creation so the public-exposure validation sees
  // the same address that `listen()` will actually use.
  const server = createServer({ ...options, host });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => resolve(server));
  });
}
