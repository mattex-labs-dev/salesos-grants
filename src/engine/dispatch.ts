import { DeadlineReminder, DispatchPreview, Grant, Lang, WebhookSubscription } from '../types';
import { listDeadlines } from './reminders';

export function previewDispatch(
  grants: Grant[],
  hooks: WebhookSubscription[],
  lang: Lang,
  now: Date = new Date(),
): DispatchPreview[] {
  return hooks.map((h) => ({
    hookId: h.id,
    url: h.url,
    thresholdDays: h.thresholdDays,
    reminders: listDeadlines(grants, lang, { maxDays: h.thresholdDays, now }),
  }));
}

export interface DispatchSendResult {
  hookId: string;
  url: string;
  ok: boolean;
  status?: number;
  error?: string;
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

export async function fireDispatch(
  previews: DispatchPreview[],
  fetchImpl: typeof fetch = fetch,
): Promise<DispatchSendResult[]> {
  const out: DispatchSendResult[] = [];
  for (const p of previews) {
    if (!p.reminders.length) {
      out.push({ hookId: p.hookId, url: p.url, ok: true, status: 204 });
      continue;
    }
    const body = JSON.stringify({
      service: 'salesos-grants',
      event: 'deadline',
      thresholdDays: p.thresholdDays,
      reminders: p.reminders,
    });
    try {
      let last = { ok: false, status: 0 };
      for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
        if (BACKOFF_MS[attempt]) await sleep(BACKOFF_MS[attempt]);
        last = await postOnce(fetchImpl, p.url, body);
        if (last.ok || !RETRYABLE.has(last.status)) break;
      }
      out.push({ hookId: p.hookId, url: p.url, ok: last.ok, status: last.status });
    } catch (err) {
      out.push({ hookId: p.hookId, url: p.url, ok: false, error: (err as Error).message });
    }
  }
  return out;
}
