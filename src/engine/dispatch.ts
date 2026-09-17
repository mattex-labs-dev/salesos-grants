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
  guard?: (url: string) => Promise<{ allowed: true } | { allowed: false; reason: string }>;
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

async function postOnce(
  fetchImpl: typeof fetch,
  url: string,
  body: string,
  timeoutMs: number = DISPATCH_TIMEOUT_MS,
): Promise<{ ok: boolean; status: number }> {
  const res = await fetchImpl(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
    signal: AbortSignal.timeout(timeoutMs),
  });
  return { ok: res.ok, status: res.status };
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
    // surfacing as a generic network error.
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
    try {
      let last = { ok: false, status: 0 };
      for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
        if (BACKOFF_MS[attempt]) await sleep(BACKOFF_MS[attempt]);
        last = await postOnce(fetchImpl, p.url, body);
        if (last.ok || !RETRYABLE.has(last.status)) break;
      }
      out.push({
        hookId: p.hookId,
        url: p.url,
        ok: last.ok,
        status: last.status,
        delivered: last.ok ? pendingKeys : [],
        skipped,
      });
    } catch (err) {
      out.push({
        hookId: p.hookId,
        url: p.url,
        ok: false,
        error: (err as Error).message,
        delivered: [],
        skipped,
      });
    }
  }
  return out;
}
