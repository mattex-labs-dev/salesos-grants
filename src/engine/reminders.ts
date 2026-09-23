import { DeadlineReminder, Grant, Lang } from '../types';
import { computeUrgency } from './deadlines';

export interface ReminderOptions {
  /** Include grants whose window is still open and closes within this many days. Default 45. */
  maxDays?: number;
  /** Also include grants that are currently closed (for recurring watch-list). */
  includeClosed?: boolean;
  now?: Date;
}

/** Upcoming application windows, soonest first. */
export function listDeadlines(grants: Grant[], lang: Lang, options: ReminderOptions = {}): DeadlineReminder[] {
  const maxDays = options.maxDays ?? 45;
  const now = options.now ?? new Date();
  const out: DeadlineReminder[] = [];
  for (const g of grants) {
    const u = computeUrgency(g, lang, now);
    const reminder: DeadlineReminder = {
      grantId: g.id,
      grantName: g.name,
      provider: g.provider,
      phase: g.phase,
      url: g.url,
      windowOpen: u.windowOpen,
      closesOn: g.applicationWindow?.closes,
      daysToClose: u.daysToClose,
      note: u.note,
    };
    if (u.windowOpen && u.daysToClose !== undefined && u.daysToClose <= maxDays) {
      out.push(reminder);
    } else if (options.includeClosed && !u.windowOpen) {
      out.push(reminder);
    }
  }
  return out.sort((a, b) => {
    const da = a.daysToClose ?? (a.windowOpen ? 9999 : 10000);
    const db = b.daysToClose ?? (b.windowOpen ? 9999 : 10000);
    return da - db;
  });
}

export function closingSoonCount(grants: Grant[], now: Date = new Date(), withinDays = 30): number {
  return listDeadlines(grants, 'sv', { maxDays: withinDays, now }).length;
}
