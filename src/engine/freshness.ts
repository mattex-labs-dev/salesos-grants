import { FreshnessReport, FreshnessRow, Grant, LocalizedText } from '../types';
import { countNoun } from '../i18n';
import { isWindowClosed } from './deadlines';

/**
 * Catalog freshness (T-039).
 *
 * The catalog is the product's core value: every row is a promise that the
 * window, amount and rules were verified against primary sources on
 * `checkedOn`. That promise decays, and a closed one-off call is worse than a
 * stale date — it is a dead lead a consultant may still chase.
 *
 * This module turns the previously manual, point-in-time review
 * (`docs/archive/completed/design/catalog-freshness-2026-09.md`) into a deterministic, testable
 * report so it can be run on demand, in CI or from the console.
 */

/** Whole days between an ISO calendar date and `now`, independent of process TZ. */
export function ageInDays(isoDate: string, now: Date): number {
  const [year, month, day] = isoDate.split('-').map(Number);
  if (!year || !month || !day) return Number.NaN;
  const midnightUtc = Date.UTC(year, month - 1, day);
  return Math.floor((Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - midnightUtc) / 86_400_000);
}

/** Default age (days) after which a `checkedOn` date counts as stale. */
export const DEFAULT_STALE_AFTER_DAYS = 90;

/** Worst-first ordering: dead rows before merely closed ones before stale ones. */
function severity(row: FreshnessRow): number {
  if (row.dead) return 0;
  if (row.windowClosed) return 1;
  return 2;
}

/** Bilingual one-line summary (same text shape in both languages, built once). */
function summarize(rows: FreshnessRow[], grants: number, staleAfterDays: number): LocalizedText {
  const dead = rows.filter((r) => r.dead).length;
  const closed = rows.filter((r) => r.windowClosed).length;
  const stale = rows.filter((r) => r.stale).length;
  return {
    sv: `${rows.length} av ${grants} katalogposter behöver granskas: ${countNoun(dead, 'stängd engångsutlysning', 'stängda engångsutlysningar')}, ${countNoun(closed, 'stängt fönster', 'stängda fönster')}, ${stale} äldre än ${countNoun(staleAfterDays, 'dag', 'dagar')}.`,
    en: `${rows.length} of ${grants} catalog entries need review: ${countNoun(dead, 'closed one-off call', 'closed one-off calls')}, ${countNoun(closed, 'closed window', 'closed windows')}, ${stale} older than ${countNoun(staleAfterDays, 'day', 'days')}.`,
  };
}

/**
 * Report every catalog row whose facts have expired: a window that has closed,
 * or a `checkedOn` older than `staleAfterDays`. Rows are returned worst-first.
 */
export function catalogFreshness(
  grants: Grant[],
  now: Date = new Date(),
  staleAfterDays: number = DEFAULT_STALE_AFTER_DAYS,
): FreshnessReport {
  const rows: FreshnessRow[] = [];
  for (const grant of grants) {
    const age = ageInDays(grant.checkedOn, now);
    const stale = Number.isFinite(age) ? age > staleAfterDays : true;
    const windowClosed = isWindowClosed(grant, now);
    if (!stale && !windowClosed) continue;
    rows.push({
      grantId: grant.id,
      name: grant.name,
      provider: grant.provider,
      type: grant.type,
      url: grant.url,
      checkedOn: grant.checkedOn,
      ageDays: Number.isFinite(age) ? age : -1,
      stale,
      windowClosed,
      closesOn: grant.applicationWindow?.closes,
      recurring: grant.recurring ?? false,
      dead: windowClosed && !grant.recurring,
      sources: grant.sources?.length ?? 0,
    });
  }

  rows.sort(
    (a, b) => severity(a) - severity(b) || b.ageDays - a.ageDays || a.grantId.localeCompare(b.grantId),
  );

  return {
    now: now.toISOString(),
    grants: grants.length,
    staleAfterDays,
    rows,
    stale: rows.filter((r) => r.stale),
    closed: rows.filter((r) => r.windowClosed),
    dead: rows.filter((r) => r.dead),
    healthy: grants.length - rows.length,
    summary: summarize(rows, grants.length, staleAfterDays),
  };
}
