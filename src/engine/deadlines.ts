import { Grant, Lang, LocalizedText, Urgency } from '../types';
import { t } from '../i18n';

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

  const opens = w.opens ? new Date(w.opens) : undefined;
  const closes = w.closes ? new Date(`${w.closes}T23:59:59`) : undefined;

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
