/**
 * Transport-level helpers: structured logging, response policy headers, request
 * parsing and the in-process rate limiter.
 *
 * Split out of `src/api/server.ts` (CODE-001). These functions are pure with
 * respect to the domain — they never touch the catalog, the runtime store or
 * the engine — which is exactly why they belong next to, and not inside, the
 * route table. `server.ts` re-exports the public ones unchanged.
 */
import * as http from 'http';
import { URL } from 'url';
import { createHash, randomUUID, timingSafeEqual } from 'crypto';
import { CompanyProfile, Lang } from '../types';
import { requireProfileIdentity } from '../profile';
import { ResolvedServerConfig, configuredPublicOrigin, normalisePublicHost } from './config';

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

export function requestLoggingEnabled(): boolean {
  return process.env.SALESOS_GRANTS_REQUEST_LOG === '1';
}

export function firstHeader(value: string | string[] | undefined): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw === undefined ? undefined : raw;
}

/** The origin the *browser* used, from the proxy headers when present (T-052). */
export function requestOrigin(req: http.IncomingMessage, cfg: ResolvedServerConfig): string | undefined {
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

export function corsHeaders(cfg: ResolvedServerConfig): Record<string, string> {
  const headers: Record<string, string> = {
    'Access-Control-Allow-Origin': cfg.corsOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Api-Key',
  };
  if (cfg.corsOrigin !== '*') headers['Vary'] = 'Origin';
  return headers;
}

export function readBody(req: http.IncomingMessage, maxBytes: number): Promise<string> {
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
export function asObjectBody<T>(input: unknown): T {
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
export function requireProfile(input: unknown): CompanyProfile {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw Object.assign(new Error('body must contain a company profile object with id, name and country'), { status: 400 });
  }
  // T-040: a mistyped figure would silently degrade to `unknown` in every rule.
  return requireProfileIdentity(input);
}

export function parseLang(url: URL): Lang {
  const q = url.searchParams.get('lang');
  return q === 'en' ? 'en' : 'sv';
}

/** Strict lang for `/v1/*`: unknown values are a 400 (T-010/HD-007), not a silent fallback. */
export function parseLangStrict(url: URL): Lang {
  const q = url.searchParams.get('lang');
  if (q === null) return 'sv';
  if (q === 'sv' || q === 'en') return q;
  throw Object.assign(new Error(`unsupported lang '${q}' (expected sv|en)`), { status: 400 });
}

/** Validate an optional `lang` field in a JSON body against the query fallback. */
export function bodyLang(input: unknown, fallback: Lang): Lang {
  if (input === undefined) return fallback;
  if (input === 'sv' || input === 'en') return input;
  throw Object.assign(new Error(`unsupported lang '${String(input)}' (expected sv|en)`), { status: 400 });
}

const ISO_TIMESTAMP_WITH_TIMEZONE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?(Z|[+-](\d{2}):(\d{2}))$/i;

function hasValidTimestampFields(match: RegExpExecArray): boolean {
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = match[6] === undefined ? 0 : Number(match[6]);
  const offsetHour = match[9] === undefined ? 0 : Number(match[9]);
  const offsetMinute = match[10] === undefined ? 0 : Number(match[10]);
  if (month < 1 || month > 12 || hour > 23 || minute > 59 || second > 59 || offsetHour > 23 || offsetMinute > 59) {
    return false;
  }
  const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysInMonth = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return day >= 1 && day <= daysInMonth[month - 1];
}

export function parseNow(url: URL): Date {
  const q = url.searchParams.get('now');
  if (q === null) return new Date();
  const match = ISO_TIMESTAMP_WITH_TIMEZONE.exec(q);
  if (!match || !hasValidTimestampFields(match)) {
    throw Object.assign(
      new Error('now must be a valid ISO timestamp with an explicit timezone (Z or ±HH:MM)'),
      { status: 400 },
    );
  }
  const d = new Date(q);
  if (!Number.isNaN(d.getTime())) return d;
  throw Object.assign(
    new Error('now must be a valid ISO timestamp with an explicit timezone (Z or ±HH:MM)'),
    { status: 400 },
  );
}

/**
 * Read a bounded positive-integer query parameter (`days`).
 *
 * Previously `?days=abc` produced `NaN`, which silently compared false against
 * every countdown and returned an empty 200 list — a client typo looked exactly
 * like "no deadlines". Fail loudly with 400 instead (T-010 validation stance).
 */
export function parseDays(url: URL, fallback: number, max = 3650): number {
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

/** Result of one rate-limit decision. */
export interface RateLimitDecision {
  allowed: boolean;
  retryAfterSeconds: number;
}

/**
 * Fixed-window request budget per source address.
 *
 * Keeps a single instance from accepting an unbounded request stream when no
 * edge policy is present; the bucket map is capped so a spoofed-source flood
 * cannot grow it without bound (the oldest entry is evicted).
 */
export function createRateLimiter(
  perMinute: number,
  maxSources = 10_000,
  windowMs = 60_000,
): (req: http.IncomingMessage) => RateLimitDecision {
  const buckets = new Map<string, { windowStartedAt: number; count: number }>();
  return (req) => {
    const now = Date.now();
    const source = req.socket.remoteAddress ?? 'unknown';
    let bucket = buckets.get(source);
    if (!bucket || now - bucket.windowStartedAt >= windowMs) {
      if (buckets.size >= maxSources) {
        const oldest = buckets.keys().next().value;
        if (typeof oldest === 'string') buckets.delete(oldest);
      }
      bucket = { windowStartedAt: now, count: 0 };
      buckets.set(source, bucket);
    }
    bucket.count += 1;
    const remainingMs = Math.max(0, windowMs - (now - bucket.windowStartedAt));
    return {
      allowed: bucket.count <= perMinute,
      retryAfterSeconds: Math.max(1, Math.ceil(remainingMs / 1_000)),
    };
  };
}
