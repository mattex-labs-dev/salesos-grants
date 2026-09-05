import { DeadlineReminder, Lang, pick } from '../types';

function stamp(d: Date): string {
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

function dayStamp(iso: string): string {
  return iso.replace(/-/g, '');
}

function escapeIcs(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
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
    if (r.daysToClose === undefined) continue;
    const close = new Date(now.getTime() + r.daysToClose * 86_400_000);
    const day = close.toISOString().slice(0, 10);
    const next = new Date(close.getTime() + 86_400_000).toISOString().slice(0, 10);
    const title = pick(r.grantName, lang);
    const desc = `${r.provider} — ${pick(r.note, lang)} ${r.url}`;
    lines.push(
      'BEGIN:VEVENT',
      `UID:${r.grantId}@salesos-grants`,
      `DTSTAMP:${stamp(now)}`,
      `DTSTART;VALUE=DATE:${dayStamp(day)}`,
      `DTEND;VALUE=DATE:${dayStamp(next)}`,
      `SUMMARY:${escapeIcs(title)}`,
      `DESCRIPTION:${escapeIcs(desc)}`,
      `URL:${r.url}`,
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}
