import {
  Briefing,
  CompletenessReport,
  DeadlineReminder,
  Lang,
  MatchResult,
  pick,
} from '../types';
import { countNoun } from '../i18n';

function topMatches(match: MatchResult, n = 3) {
  return match.matches.filter((m) => m.status === 'eligible' || m.status === 'conditional').slice(0, n);
}

/**
 * Write a spoken + written briefing a Watch/Command agent can read aloud.
 * Plain prose — no markdown — so it works for TTS.
 */
export function generateBriefing(
  match: MatchResult,
  completeness: CompletenessReport,
  reminders: DeadlineReminder[],
  lang: Lang,
): Briefing {
  const eligible = match.matches.filter((m) => m.status === 'eligible').length;
  const conditional = match.matches.filter((m) => m.status === 'conditional').length;
  const review = match.matches.filter((m) => m.status === 'needs-review').length;
  const tops = topMatches(match, 3);
  const urgent = reminders.filter((r) => r.daysToClose !== undefined && r.daysToClose <= 14);
  const company = match.companyName;

  const bullets = tops.map((m) => ({
    sv: `${pick(m.grant.name, 'sv')} (${m.score} poäng, ${m.status}). ${m.recommendation.sv}`,
    en: `${pick(m.grant.name, 'en')} (${countNoun(m.score, 'point', 'points')}, ${m.status}). ${m.recommendation.en}`,
  }));

  if (completeness.score < 80 && completeness.missing[0]) {
    bullets.unshift({
      sv: `Profilen är ${completeness.score} % komplett – fyll i ${completeness.missing[0].label.sv} för att låsa behörighet.`,
      en: `The profile is ${completeness.score}% complete – fill in ${completeness.missing[0].label.en} to lock eligibility.`,
    });
  }
  if (urgent.length) {
    const u = urgent[0];
    bullets.push({
      sv: `Deadline: ${u.grantName.sv} stänger om ${countNoun(u.daysToClose!, 'dag', 'dagar')}.`,
      en: `Deadline: ${u.grantName.en} closes in ${countNoun(u.daysToClose!, 'day', 'days')}.`,
    });
  }

  const spokenSv = [
    `${company}: ${eligible} bidrag är behöriga, ${conditional} villkorliga, ${review} behöver granskas.`,
    completeness.score < 80
      ? `Företagsprofilen är ${completeness.score} procent komplett. Okända nyckeltal ger needs-review i stället för godkänt.`
      : `Företagsprofilen är ${completeness.score} procent komplett.`,
    tops.length
      ? `Prioritera ${tops.map((m) => pick(m.grant.name, 'sv')).join(', ')}.`
      : 'Inga självklara nästa steg – komplettera profilen först.',
    urgent.length
      ? `Bråttom: ${urgent.map((u) => `${u.grantName.sv} om ${countNoun(u.daysToClose!, 'dag', 'dagar')}`).join(', ')}.`
      : 'Inga ansökningsfönster stänger inom två veckor.',
    match.followUpQuestions.length
      ? `${countNoun(match.followUpQuestions.length, 'följdfråga', 'följdfrågor')} att ställa till företaget innan ni söker.`
      : '',
  ]
    .filter(Boolean)
    .join(' ');

  const spokenEn = [
    `${company}: ${eligible} grants are eligible, ${conditional} conditional, ${review} need review.`,
    completeness.score < 80
      ? `The company profile is ${completeness.score} percent complete. Unknown figures become needs-review, never a silent pass.`
      : `The company profile is ${completeness.score} percent complete.`,
    tops.length
      ? `Prioritise ${tops.map((m) => pick(m.grant.name, 'en')).join(', ')}.`
      : 'No obvious next step – complete the profile first.',
    urgent.length
      ? `Urgent: ${urgent.map((u) => `${u.grantName.en} in ${countNoun(u.daysToClose!, 'day', 'days')}`).join(', ')}.`
      : 'No application windows close within two weeks.',
    match.followUpQuestions.length
      ? `${countNoun(match.followUpQuestions.length, 'follow-up question', 'follow-up questions')} to ask the company before applying.`
      : '',
  ]
    .filter(Boolean)
    .join(' ');

  return {
    lang,
    spokenText: lang === 'sv' ? spokenSv : spokenEn,
    headline: {
      sv: `${company} – ${eligible} redo att söka, ${review} att granska`,
      en: `${company} – ${eligible} ready to apply, ${review} to review`,
    },
    bullets,
  };
}
