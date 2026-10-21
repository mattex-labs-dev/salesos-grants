/**
 * Server configuration and the public-exposure safety profile.
 *
 * Split out of `src/api/server.ts` (CODE-001): the routing layer had grown to
 * ~1 400 lines mixing configuration, transport helpers and every route, which
 * made each security change land in the largest file in the repository. The
 * behaviour is unchanged — `server.ts` re-exports these names, so the library
 * and the test suite keep importing them from the same place as before.
 */
import * as http from 'http';
import { URL } from 'url';
import { WebhookResolver } from '../engine/webhook-policy';
import { WebhookIpPolicy } from '../capabilities';
import { Capabilities } from '../capabilities';


export interface ServerOptions {
  port?: number;
  host?: string;
  /** Exact value for `Access-Control-Allow-Origin` (default `'*'`). Env: `SALESOS_GRANTS_CORS_ORIGIN`. */
  corsOrigin?: string;
  /**
   * When set, every `/v1/*` route requires header `x-api-key` with this value.
   * Public configurations require at least 32 UTF-8 bytes. Env: `SALESOS_GRANTS_API_KEY`.
   */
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

/** Minimum shared-secret length enforced whenever the HTTP surface is public. */
export const MIN_PUBLIC_API_KEY_BYTES = 32;

/** Default `maxBodyBytes` (T-010 / HD-007: 1 MB, env-configurable). */
export const DEFAULT_MAX_BODY_BYTES = 1024 * 1024;
/** Default application-level request budget; an edge proxy remains recommended. */
export const DEFAULT_RATE_LIMIT_PER_MINUTE = 600;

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
  if (typeof value !== 'string') return undefined;
  const raw = value.trim();
  if (!raw) return undefined;
  const host = raw.replace(/^https?:\/\//i, '').replace(/\/.*$/, '').toLowerCase();
  const match = /^([a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*)(?::(\d{1,5}))?$/.exec(host);
  if (!match) return undefined;
  if (match[2] !== undefined && Number(match[2]) > 65535) return undefined;
  return host;
}

/** Normalise an operator-supplied origin to `<scheme>://<host>` (T-052). */
export function normalisePublicOrigin(value: string | undefined): string | undefined {
  if (typeof value !== 'string') return undefined;
  const raw = value.trim();
  if (!raw) return undefined;
  const match = /^(https?):\/\/([^/?#\s]+)\/?$/i.exec(raw);
  if (!match) return undefined;
  const host = normalisePublicHost(match[2]);
  if (!host) return undefined;
  try {
    // URL.origin applies the browser's canonical host and default-port rules,
    // keeping PUBLIC_ORIGIN, PUBLIC_HOST and CORS comparisons consistent.
    return new URL(`${match[1].toLowerCase()}://${host}`).origin;
  } catch {
    return undefined;
  }
}

function safeFrameAncestors(value: string | undefined): string {
  const raw = typeof value === 'string' ? value.trim() : '';
  if (!raw) return "'none'";
  const tokens = raw.split(/\s+/);
  if (tokens.includes("'none'") && tokens.length !== 1) return "'none'";
  if (tokens.every((token) => token === "'none'" || token === "'self'" || Boolean(normalisePublicOrigin(token)))) {
    return tokens.join(' ');
  }
  return "'none'";
}

function safeHsts(value: string | undefined): string | undefined {
  const raw = typeof value === 'string' ? value.trim() : '';
  if (raw.toLowerCase() === 'off') return undefined;
  // Only emit a syntactically constrained policy; an operator typo must not
  // become arbitrary response-header text.
  return /^max-age=\d{1,10}(?:;\s*includeSubDomains)?(?:;\s*preload)?$/i.test(raw)
    ? raw
    : DEFAULT_HSTS;
}

function safeCorsOrigin(value: string | undefined): string {
  if (value === undefined || typeof value !== 'string') return '*';
  const raw = value.trim();
  if (!raw || raw === '*') return '*';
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
  return normalisePublicOrigin(`${loopback ? 'http' : 'https'}://${cfg.publicHost}`);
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
  const rawPublicHost = options.publicHost ?? process.env.SALESOS_GRANTS_PUBLIC_HOST;
  const rawPublicOrigin = options.publicOrigin ?? process.env.SALESOS_GRANTS_PUBLIC_ORIGIN;
  const rawCorsOrigin = options.corsOrigin ?? process.env.SALESOS_GRANTS_CORS_ORIGIN;
  const isConfigured = (value: unknown): boolean =>
    value !== undefined && value !== null && (typeof value !== 'string' || value.trim() !== '');
  const hasInvalidExplicitValue = (value: unknown): boolean =>
    value !== undefined && (typeof value !== 'string' || value.trim() === '');

  if (hasInvalidExplicitValue(options.publicHost) || (isConfigured(rawPublicHost) && !cfg.publicHost)) {
    throw new PublicExposureConfigurationError('SALESOS_GRANTS_PUBLIC_HOST (or publicHost) must be a valid hostname.');
  }
  if (hasInvalidExplicitValue(options.publicOrigin) || (isConfigured(rawPublicOrigin) && !cfg.publicOrigin)) {
    throw new PublicExposureConfigurationError('SALESOS_GRANTS_PUBLIC_ORIGIN (or publicOrigin) must be a valid HTTP(S) origin.');
  }
  if (
    hasInvalidExplicitValue(options.corsOrigin) ||
    (isConfigured(rawCorsOrigin) &&
      !(typeof rawCorsOrigin === 'string' && (rawCorsOrigin.trim() === '*' || normalisePublicOrigin(rawCorsOrigin))))
  ) {
    throw new PublicExposureConfigurationError('SALESOS_GRANTS_CORS_ORIGIN (or corsOrigin) must be `*` or a valid HTTP(S) origin.');
  }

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
  if (Buffer.byteLength(cfg.apiKey, 'utf8') < MIN_PUBLIC_API_KEY_BYTES) {
    throw new PublicExposureConfigurationError(
      `SALESOS_GRANTS_API_KEY (or apiKey) must contain at least ${MIN_PUBLIC_API_KEY_BYTES} UTF-8 bytes.`,
    );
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
