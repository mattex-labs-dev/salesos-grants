import { Grant, Lang, LocalizedText, Urgency } from '../types';
import { t } from '../i18n';

/**
 * Calendar-date handling (T-002; decision recorded in docs/DATA-MODEL.md):
 *
 * `applicationWindow.opens` / `closes` are ISO *calendar dates* in
 * Europe/Stockholm — the funding bodies' timezone. `opens` means
 * 00:00:00 Stockholm on that date; `closes` means 23:59:59 Stockholm
 * (the common Swedish convention "senast 23:59"). Resolution is fully
 * deterministic: it never depends on the process timezone (R-10 / P-7).
 */
const FUNDING_TZ = 'Europe/Stockholm';

const stockholmFmt = new Intl.DateTimeFormat('en-US', {
  timeZone: FUNDING_TZ,
  hour12: false,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

/** Offset of Europe/Stockholm local time from UTC, in minutes, at instant `at`. */
function stockholmOffsetMinutes(at: Date): number {
  const p: Record<string, string> = {};
  for (const part of stockholmFmt.formatToParts(at)) {
    if (part.type !== 'literal') p[part.type] = part.value;
  }
  // en-US with hour12:false may emit hour '24' for midnight — normalise to 0
  const asUTC = Date.UTC(+p.year, +p.month - 1, +p.day, (+p.hour) % 24, +p.minute, +p.second);
  return (asUTC - at.getTime()) / 60000;
}

/** Instant corresponding to a Stockholm calendar date at h:mm:ss local time. */
function stockholmInstant(dateIso: string, h: number, min: number, s: number): Date {
  const [y, m, d] = dateIso.split('-').map(Number);
  const guess = new Date(Date.UTC(y, m - 1, d, h, min, s));
  // offset may differ across DST boundaries; one refinement pass suffices for a date-time
  const first = new Date(guess.getTime() - stockholmOffsetMinutes(guess) * 60000);
  return new Date(guess.getTime() - stockholmOffsetMinutes(first) * 60000);
}

function daysBetween(from: Date, to: Date): number {
  return Math.ceil((to.getTime() - from.getTime()) / 86_400_000);
}

function fmt(dateIso: string, lang: Lang): string {
  return dateIso; // ISO dates are unambiguous in both languages
}

/** Compute urgency for a grant relative to `now` (default: current time). */
export function computeUrgency(grant: Grant, lang: Lang, now: Date = new Date()): Urgency {
  const w = grant.applicationWindow;
  const none: LocalizedText = { sv: '', en: '' };

  if (!w) {
    return {
      windowOpen: true,
      note: {
        sv: `${t('rec.rolling', 'sv')}.`,
        en: `${t('rec.rolling', 'en')}.`,
      },
    };
  }

  const opens = w.opens ? stockholmInstant(w.opens, 0, 0, 0) : undefined;
  const closes = w.closes ? stockholmInstant(w.closes, 23, 59, 59) : undefined;

  if (opens && now < opens) {
    const d = daysBetween(now, opens);
    return {
      windowOpen: false,
      note: {
        sv: `${t('rec.windowOpensSoon', 'sv')} ${fmt(w.opens!, 'sv')} (om ${d} dagar).`,
        en: `${t('rec.windowOpensSoon', 'en')} ${fmt(w.opens!, 'en')} (in ${d} days).`,
      },
    };
  }

  if (closes && now <= closes) {
    const d = daysBetween(now, closes);
    return {
      windowOpen: true,
      daysToClose: d,
      note: {
        sv: `${t('rec.windowOpen', 'sv')} – stänger ${fmt(w.closes!, 'sv')} (${d} dagar kvar).`,
        en: `${t('rec.windowOpen', 'en')} – closes ${fmt(w.closes!, 'en')} (${d} days left).`,
      },
    };
  }

  if (closes && now > closes) {
    const extra = w.note ? ` ${w.note[lang] ?? w.note.sv}` : '';
    return {
      windowOpen: false,
      note: {
        sv: `${t(grant.recurring ? 'rec.windowClosedRecurring' : 'rec.windowClosed', 'sv')} (stängde ${fmt(w.closes!, 'sv')}).${grant.recurring ? '' : extra}`,
        en: `${t(grant.recurring ? 'rec.windowClosedRecurring' : 'rec.windowClosed', 'en')} (closed ${fmt(w.closes!, 'en')}).${grant.recurring ? '' : extra}`,
      },
    };
  }

  // only an opening date, already open
  return {
    windowOpen: true,
    note: { sv: `${t('rec.windowOpen', 'sv')} ${w.opens ? `(${fmt(w.opens, 'sv')} –)`.replace('–)', '→ pågående)') : ''}.`, en: `${t('rec.windowOpen', 'en')} ${w.opens ? `(${fmt(w.opens, 'en')} → ongoing).` : '.'}` },
  };
}
