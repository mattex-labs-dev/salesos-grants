import { DeadlineReminder, Lang, pick } from '../types';

function stamp(d: Date): string {
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

function dayStamp(iso: string): string {
  return iso.replace(/-/g, '');
}

function nextCalendarDay(iso: string): string {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + 1)).toISOString().slice(0, 10);
}

function escapeIcs(s: string): string {
  return s
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function stripIcsControls(s: string): string {
  return s.replace(/[\r\n\u0000-\u001f\u007f]+/g, '');
}

/** RFC 5545 calendar of upcoming grant deadlines. */
export function toIcs(reminders: DeadlineReminder[], lang: Lang, now: Date = new Date()): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//SalesOS Grants//Deadlines//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${lang === 'sv' ? 'SalesOS bidragsdeadlines' : 'SalesOS grant deadlines'}`,
  ];
  for (const r of reminders) {
    if (r.daysToClose === undefined && !r.closesOn) continue;
    // `daysToClose` is deliberately rounded up for human countdown text. Rebuilding a
    // calendar date from it can therefore land one day late. Prefer the source date
    // carried by listDeadlines(); keep the old derivation only for legacy callers.
    const day = r.closesOn ?? new Date(now.getTime() + (r.daysToClose ?? 0) * 86_400_000).toISOString().slice(0, 10);
    const next = nextCalendarDay(day);
    const title = pick(r.grantName, lang);
    const safeUrl = stripIcsControls(r.url);
    const safeUid = stripIcsControls(r.grantId);
    const desc = `${r.provider} — ${pick(r.note, lang)} ${safeUrl}`;
    lines.push(
      'BEGIN:VEVENT',
      `UID:${safeUid}@salesos-grants`,
      `DTSTAMP:${stamp(now)}`,
      `DTSTART;VALUE=DATE:${dayStamp(day)}`,
      `DTEND;VALUE=DATE:${dayStamp(next)}`,
      `SUMMARY:${escapeIcs(title)}`,
      `DESCRIPTION:${escapeIcs(desc)}`,
      `URL:${safeUrl}`,
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}
