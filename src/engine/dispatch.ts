import * as http from 'http';
import * as https from 'https';
import { isIP } from 'net';
import { DeadlineReminder, DispatchPreview, Grant, Lang, WebhookSubscription } from '../types';
import { listDeadlines } from './reminders';

/**
 * Identity of one delivered reminder: the hook, the grant and the closing date.
 *
 * `closesOn` is the catalog calendar date, so the key is stable across days —
 * a daily dispatch delivers each closing date once, and a grant whose next
 * round gets a new date produces a new key and is delivered again. Entries with
 * no closing date (rolling windows) are keyed without one and are sent once.
 */
export function reminderKey(hookId: string, reminder: DeadlineReminder): string {
  return `${hookId}\u0000${reminder.grantId}\u0000${reminder.closesOn ?? ''}`;
}

export function previewDispatch(
  grants: Grant[],
  hooks: WebhookSubscription[],
  lang: Lang,
  now: Date = new Date(),
  delivered: ReadonlySet<string> = new Set(),
): DispatchPreview[] {
  return hooks.map((h) => {
    const reminders = listDeadlines(grants, lang, { maxDays: h.thresholdDays, now });
    const dedupKeys = reminders.map((r) => reminderKey(h.id, r));
    return {
      hookId: h.id,
      url: h.url,
      thresholdDays: h.thresholdDays,
      reminders,
      dedupKeys,
      alreadyDelivered: dedupKeys.filter((key) => delivered.has(key)),
    };
  });
}

export interface DispatchSendResult {
  hookId: string;
  url: string;
  ok: boolean;
  status?: number;
  error?: string;
  /** Dedup keys delivered by this call (only recorded when the POST succeeded). */
  delivered?: string[];
  /** Dedup keys skipped because they were already delivered (or posted earlier). */
  skipped?: string[];
}

export interface DispatchOptions {
  fetchImpl?: typeof fetch;
  /**
   * Keys already delivered in earlier runs. Present keys are filtered out of
   * each payload; `force` sends them anyway (an explicit re-send by the operator).
   */
  delivered?: ReadonlySet<string>;
  force?: boolean;
  /**
   * Outbound target guard (T-032b). When set, every hook URL is checked before
   * any request is attempted; a refused target produces a failed result and — this
   * is the point — **no network call**. Wired from the server with the resolved
   * IP policy and allowlist; omitted in tests and library use.
   */
  guard?: (url: string) => Promise<
    | { allowed: true; /** Checked public addresses; when present, the connection is DNS-pinned. */ addresses?: readonly string[] }
    | { allowed: false; reason: string }
  >;
}

/**
 * POST each due payload. Failures are captured, never thrown — Watcher must not take down the API.
 * Pass a fetch impl in tests; Node 18+ global fetch is the default.
 */
const RETRYABLE = new Set([429, 500, 502, 503, 504]);
const MAX_ATTEMPTS = 3;
const BACKOFF_MS = [0, 50, 150];

/** Per-attempt timeout: a hung webhook target must never hold the API request. */
export const DISPATCH_TIMEOUT_MS = 5_000;

type PostResult = { ok: boolean; status: number };

/**
 * Make one request through the normal fetch path. This preserves the library's
 * original behaviour for an unguarded/default-off dispatch, including injected
 * fetch implementations in unit tests. A guarded but explicitly allowlisted
 * target still uses fetch, but its redirects are deliberately not followed.
 */
async function postOnce(
  fetchImpl: typeof fetch,
  url: string,
  body: string,
  timeoutMs: number = DISPATCH_TIMEOUT_MS,
  blockRedirects: boolean = false,
): Promise<PostResult> {
  const res = await fetchImpl(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
    signal: AbortSignal.timeout(timeoutMs),
    // A guarded target has had only its original URL approved. Allowing fetch
    // to follow a 30x would turn that approval into an unchecked second SSRF.
    redirect: blockRedirects ? 'manual' : 'follow',
  });
  return { ok: res.ok, status: res.status };
}

/** Strip URL's presentation brackets before passing an IPv6 hostname to Node. */
function requestHostname(url: URL): string {
  return url.hostname.replace(/^\[|\]$/g, '');
}

/**
 * POST through a lookup function that always returns the address the target
 * policy just checked. `fetch()` does not expose a per-request DNS lookup hook,
 * so using it after a successful policy lookup left a DNS-rebinding window.
 *
 * Node's `http(s).request` keeps the original hostname for the Host header and
 * TLS SNI/certificate validation, while its `lookup` hook pins only the network
 * connection. It also deliberately does **not** auto-follow redirects: an
 * approved public URL must not bounce the service to an unchecked internal URL.
 */
function postPinnedOnce(
  rawUrl: string,
  body: string,
  address: string,
  timeoutMs: number = DISPATCH_TIMEOUT_MS,
): Promise<PostResult> {
  const target = new URL(rawUrl);
  const transport = target.protocol === 'https:' ? https : target.protocol === 'http:' ? http : undefined;
  if (!transport) return Promise.reject(new Error(`unsupported webhook protocol: ${target.protocol}`));

  const hostname = requestHostname(target);
  const family = isIP(address);
  if (!family) return Promise.reject(new Error(`policy returned a non-IP address: ${address}`));

  return new Promise<PostResult>((resolve, reject) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const request = transport.request({
      protocol: target.protocol,
      hostname,
      port: target.port ? Number(target.port) : undefined,
      path: `${target.pathname}${target.search}`,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body),
      },
      // Keep the requested hostname for certificate validation; only the socket
      // address is pinned by `lookup`.
      ...(target.protocol === 'https:' ? { servername: hostname } : {}),
      lookup: (_requestedHost, options, callback) => {
        // Node 20+ may ask lookup for every address (`all: true`) when its
        // automatic family selection is active. Honour that overload too;
        // returning one checked address still keeps the connection pinned.
        if (options.all) callback(null, [{ address, family }]);
        else callback(null, address, family);
      },
    }, (response) => {
      // No response data is part of the webhook contract. Draining it lets the
      // socket close/reuse cleanly without buffering an untrusted body.
      response.resume();
      response.once('end', () => {
        if (timer) clearTimeout(timer);
        resolve({ ok: Boolean(response.statusCode && response.statusCode >= 200 && response.statusCode < 300), status: response.statusCode ?? 0 });
      });
      response.once('error', (err) => {
        if (timer) clearTimeout(timer);
        reject(err);
      });
    });

    // This is an absolute wall-clock timeout, unlike a socket-idle timeout: a
    // peer that slowly drips response bytes cannot hold an API request forever.
    timer = setTimeout(() => {
      request.destroy(new Error(`webhook request timed out after ${timeoutMs} ms`));
    }, timeoutMs);
    request.once('error', (err) => {
      if (timer) clearTimeout(timer);
      reject(err);
    });
    request.end(body);
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function toOptions(arg: typeof fetch | DispatchOptions | undefined): DispatchOptions {
  if (typeof arg === 'function') return { fetchImpl: arg };
  return arg ?? {};
}

export async function fireDispatch(
  previews: DispatchPreview[],
  options: typeof fetch | DispatchOptions = {},
): Promise<DispatchSendResult[]> {
  const { fetchImpl = fetch, delivered = new Set<string>(), force = false, guard } = toOptions(options);
  const out: DispatchSendResult[] = [];
  for (const p of previews) {
    // IP/allowlist policy (T-032b) runs first: a refused target must never be
    // contacted, and the failure must be visible in the result instead of
    // surfacing as a generic network error. When it returns checked addresses,
    // use them below instead of giving DNS a second chance to change its answer.
    let checkedAddresses: readonly string[] | undefined;
    if (guard) {
      const check = await guard(p.url);
      if (!check.allowed) {
        out.push({
          hookId: p.hookId,
          url: p.url,
          ok: false,
          error: `blocked: ${check.reason}`,
          delivered: [],
          skipped: [],
        });
        continue;
      }
      checkedAddresses = check.addresses;
    }
    const keys = p.dedupKeys ?? p.reminders.map((r) => reminderKey(p.hookId, r));
    // Idempotency: a closing date is announced to a hook once. Failed sends are
    // not recorded, so the next run retries them instead of losing the reminder.
    const pending: DeadlineReminder[] = [];
    const pendingKeys: string[] = [];
    const skipped: string[] = [];
    p.reminders.forEach((reminder, index) => {
      const key = keys[index] ?? reminderKey(p.hookId, reminder);
      if (!force && delivered.has(key)) skipped.push(key);
      else {
        pending.push(reminder);
        pendingKeys.push(key);
      }
    });

    if (!pending.length) {
      out.push({ hookId: p.hookId, url: p.url, ok: true, status: 204, delivered: [], skipped });
      continue;
    }
    const body = JSON.stringify({
      service: 'salesos-grants',
      event: 'deadline',
      thresholdDays: p.thresholdDays,
      reminders: pending,
    });
    let last: PostResult | undefined;
    let lastError: Error | undefined;
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      if (BACKOFF_MS[attempt]) await sleep(BACKOFF_MS[attempt]);
      // Rotate only among addresses the policy checked. A network fetch after
      // the check would re-resolve the hostname and reopen DNS rebinding.
      const pinnedAddress = checkedAddresses?.length
        ? checkedAddresses[attempt % checkedAddresses.length]
        : undefined;
      try {
        last = pinnedAddress
          ? await postPinnedOnce(p.url, body, pinnedAddress)
          : await postOnce(fetchImpl, p.url, body, DISPATCH_TIMEOUT_MS, Boolean(guard));
        lastError = undefined;
        if (last.ok || !RETRYABLE.has(last.status)) break;
      } catch (err) {
        // A transport failure (connection reset, DNS hiccup, per-attempt
        // timeout) is exactly the transient case retries exist for. Before,
        // the whole loop sat inside one try/catch, so the first thrown error
        // ended the dispatch after a single attempt while an HTTP 503 got
        // three — a webhook target that blipped lost its reminder until the
        // next run. Retry within the same bounded budget, and report the last
        // error if every attempt failed.
        last = undefined;
        lastError = err as Error;
      }
    }
    if (last) {
      out.push({
        hookId: p.hookId,
        url: p.url,
        ok: last.ok,
        status: last.status,
        delivered: last.ok ? pendingKeys : [],
        skipped,
      });
    } else {
      out.push({
        hookId: p.hookId,
        url: p.url,
        ok: false,
        error: (lastError ?? new Error('webhook dispatch failed')).message,
        delivered: [],
        skipped,
      });
    }
  }
  return out;
}
