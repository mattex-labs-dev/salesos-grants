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
    try {
      const res = await fetchImpl(p.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          service: 'salesos-grants',
          event: 'deadline',
          thresholdDays: p.thresholdDays,
          reminders: p.reminders,
        }),
      });
      out.push({ hookId: p.hookId, url: p.url, ok: res.ok, status: res.status });
    } catch (err) {
      out.push({ hookId: p.hookId, url: p.url, ok: false, error: (err as Error).message });
    }
  }
  return out;
}
