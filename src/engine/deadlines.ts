import { Grant, Lang, LocalizedText, Urgency } from '../types';
import { countNoun, t } from '../i18n';
import { applicationWindowInstant, DEFAULT_APPLICATION_TIME_ZONE } from '../timezones';

/**
 * Calendar-date handling (T-002/T-029; see docs/DATA-MODEL.md): `opens` means
 * 00:00:00 and `closes` 23:59:59 in the window's IANA time zone. Existing
 * entries omit it and retain Europe/Stockholm. Resolution never uses process TZ.
 */

function daysBetween(from: Date, to: Date): number {
  return Math.ceil((to.getTime() - from.getTime()) / 86_400_000);
}

/**
 * True when the grant's application window has already closed at `now`.
 *
 * `windowOpen` in `Urgency` is false for *both* "opens later" and "already
 * closed". Callers that rank or recommend must be able to tell them apart:
 * chasing a call that closed yesterday is a dead lead, while a call that opens
 * in three weeks is still worth preparing. Rolling/continuous entries (no
 * `closes`) are never closed.
 */
export function isWindowClosed(grant: Grant, now: Date = new Date()): boolean {
  const w = grant.applicationWindow;
  if (!w?.closes) return false;
  const closes = applicationWindowInstant(w.closes, true, w.timeZone ?? DEFAULT_APPLICATION_TIME_ZONE);
  return now > closes;
}

function fmt(dateIso: string): string {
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

  const timeZone = w.timeZone ?? DEFAULT_APPLICATION_TIME_ZONE;
  const opens = w.opens ? applicationWindowInstant(w.opens, false, timeZone) : undefined;
  const closes = w.closes ? applicationWindowInstant(w.closes, true, timeZone) : undefined;

  if (opens && now < opens) {
    const d = daysBetween(now, opens);
    return {
      windowOpen: false,
      note: {
        sv: `${t('rec.windowOpensSoon', 'sv')} ${fmt(w.opens!)} (om ${countNoun(d, 'dag', 'dagar')}).`,
        en: `${t('rec.windowOpensSoon', 'en')} ${fmt(w.opens!)} (in ${countNoun(d, 'day', 'days')}).`,
      },
    };
  }

  if (closes && now <= closes) {
    const d = daysBetween(now, closes);
    return {
      windowOpen: true,
      daysToClose: d,
      note: {
        sv: `${t('rec.windowOpen', 'sv')} – stänger ${fmt(w.closes!)} (${countNoun(d, 'dag', 'dagar')} kvar).`,
        en: `${t('rec.windowOpen', 'en')} – closes ${fmt(w.closes!)} (${countNoun(d, 'day', 'days')} left).`,
      },
    };
  }

  if (closes && now > closes) {
    const extra = w.note ? ` ${w.note[lang] ?? w.note.sv}` : '';
    return {
      windowOpen: false,
      note: {
        sv: `${t(grant.recurring ? 'rec.windowClosedRecurring' : 'rec.windowClosed', 'sv')} (stängde ${fmt(w.closes!)}).${grant.recurring ? '' : extra}`,
        en: `${t(grant.recurring ? 'rec.windowClosedRecurring' : 'rec.windowClosed', 'en')} (closed ${fmt(w.closes!)}).${grant.recurring ? '' : extra}`,
      },
    };
  }

  // only an opening date, already open
  return {
    windowOpen: true,
    note: { sv: `${t('rec.windowOpen', 'sv')} ${w.opens ? `(${fmt(w.opens)} –)`.replace('–)', '→ pågående)') : ''}.`, en: `${t('rec.windowOpen', 'en')} ${w.opens ? `(${fmt(w.opens)} → ongoing).` : '.'}` },
  };
}
