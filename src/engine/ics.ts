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
    // Strip C0/DEL controls (other than CR/LF/tab) that are invalid in
    // RFC 5545 content lines; CR/LF become escaped `\n` below.
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

/**
 * Fold a content line to the RFC 5545 §3.1 limit of 75 octets per line.
 * Continuation lines start with one space, leaving 74 octets of content.
 * Folding walks escape sequences and whole code points, so a `\,`/`\n`
 * escape pair or a multi-byte UTF-8 character is never split across lines.
 */
function foldIcsLine(line: string): string {
  const tokens = line.match(/\\.|./gsu) ?? [];
  const folded: string[] = [];
  let current = '';
  let currentBytes = 0;
  let limit = 75;
  for (const token of tokens) {
    const tokenBytes = Buffer.byteLength(token, 'utf8');
    if (currentBytes > 0 && currentBytes + tokenBytes > limit) {
      folded.push(current);
      current = '';
      currentBytes = 0;
      limit = 74; // one octet is spent on the continuation space
    }
    current += token;
    currentBytes += tokenBytes;
  }
  folded.push(current);
  return folded.map((part, index) => (index === 0 ? part : ` ${part}`)).join('\r\n');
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
  return lines.map(foldIcsLine).join('\r\n') + '\r\n';
}
