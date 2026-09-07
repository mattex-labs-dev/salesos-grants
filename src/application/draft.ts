import { CompanyProfile, Currency, Grant, Lang, LocalizedText, pick } from '../types';
import { t } from '../i18n';
import { computeUrgency } from '../engine/deadlines';

function h(level: number, text: string): string {
  return `${'#'.repeat(level)} ${text}`;
}

function money(n: number | undefined, currency: Currency = 'SEK'): string {
  if (n === undefined) return currency === 'SEK' ? 'okänt / unknown' : 'n/a';
  return `${n.toLocaleString('sv-SE')} ${currency}`;
}

interface BudgetView {
  currency: Currency;
  total?: number;
  requested?: number;
  ownContribution?: number;
}

function budgetView(company: CompanyProfile): BudgetView | undefined {
  const local = company.localFinancials;
  if (local?.budget && Object.values(local.budget).some((value) => value !== undefined)) {
    return { currency: local.currency, ...local.budget };
  }
  if (!company.budget) return undefined;
  return {
    currency: 'SEK',
    total: company.budget.totalSEK,
    requested: company.budget.requestedSEK,
    ownContribution: company.budget.ownContributionSEK,
  };
}

function bulletList(items: LocalizedText[] | undefined, lang: Lang): string {
  if (!items || items.length === 0) return `- ${lang === 'sv' ? '(fyll i)' : '(to be filled in)'}`;
  return items.map((i) => `- ${pick(i, lang)}`).join('\n');
}

function localizedSection(body: LocalizedText | undefined, lang: Lang, placeholder: string): string {
  if (body && (body.sv || body.en)) return pick(body, lang);
  return placeholder;
}

/**
 * Generate a markdown application draft for one company + one grant,
 * in the requested language. Follows the "master application" structure:
 * background first, then problem, innovation, goals, plan, consortium,
 * EU benefit, budget, checklist.
 *
 * `now` (optional, T-002 / R-9): reference instant for the "generated on" line
 * and the application-window text. Existing callers can omit it; output is
 * deterministic for a fixed `now`.
 */
export function generateDraft(company: CompanyProfile, grant: Grant, lang: Lang, now: Date = new Date()): string {
  const L = (sv: string, en: string) => (lang === 'sv' ? sv : en);
  const urgency = computeUrgency(grant, lang, now);

  const lines: string[] = [];

  lines.push(h(1, `${t('draft.title', lang)} – ${company.name} – ${pick(grant.name, lang)}`));
  lines.push('');
  lines.push(`_${t('draft.generatedBy', lang)} · ${now.toISOString().slice(0, 10)}_`);
  lines.push('');

  // Grant fact box
  lines.push(h(2, L('1. Om stödet', '1. About the grant')));
  lines.push(`- ${L('Bidragsgivare', 'Funding body')}: ${grant.provider}`);
  lines.push(`- ${L('Typ', 'Type')}: ${grant.type}`);
  if (grant.amount) {
    const cur = grant.amount.currency;
    let range: string;
    if (grant.amount.min !== undefined && grant.amount.max !== undefined) {
      range = `${money(grant.amount.min, cur)} – ${money(grant.amount.max, cur)}`;
    } else {
      range = money(grant.amount.min ?? grant.amount.max, cur);
    }
    lines.push(`- ${L('Belopp', 'Amount')}: ${range}`);
  }
  if (grant.fundingRate !== undefined) {
    lines.push(`- ${L('Finansieringsgrad', 'Funding rate')}: ${Math.round(grant.fundingRate * 100)} %`);
  }
  if (grant.durationMonths) {
    lines.push(`- ${L('Projekttid', 'Project duration')}: ${grant.durationMonths.min ?? '?'}–${grant.durationMonths.max ?? '?'} ${L('månader', 'months')}`);
  }
  lines.push(`- ${L('Ansökan', 'Application')}: ${urgency.note[lang] ?? ''}`);
  lines.push(`- ${L('Officiell utlysning', 'Official call')}: ${grant.url}`);
  lines.push('');

  lines.push(h(2, L('2. Projektbakgrund (bevisa vad ni redan gjort)', '2. Project background (prove what you have already done)')));
  lines.push(localizedSection(company.projectSummary, lang, L('(Kort beskrivning av projektet och målet.)', '(Short description of the project and its goal.)')));
  if (company.proofPoints?.length) {
    lines.push('');
    lines.push(L('**Redan genomförda resultat:**', '**Already-delivered results:**'));
    lines.push(bulletList(company.proofPoints, lang));
  }
  lines.push('');

  lines.push(h(2, L('3. Problem som ska lösas', '3. Problem to be solved')));
  lines.push(localizedSection(company.problemStatement, lang, L('(Vilket problem löser projektet? Kvantifisera: tid, kostnad, tappade kundcase.)', '(Which problem does the project solve? Quantify: time, cost, lost customer cases.)')));
  lines.push('');

  lines.push(h(2, L('4. Innovation', '4. Innovation')));
  lines.push(localizedSection(company.innovation, lang, L('(Vad är den innovativa kärnan? Hur skiljer sig lösningen från befintliga alternativ?)', '(What is the innovative core? How does the solution differ from existing alternatives?)')));
  lines.push('');

  lines.push(h(2, L('5. Mål och mätbara resultat', '5. Goals and measurable results')));
  lines.push(bulletList(company.kpis, lang));
  lines.push('');

  lines.push(h(2, L('6. Genomförande och tidplan', '6. Implementation and timeline')));
  lines.push(L(
    '1. Fas 1: MVP – färdigställande av första fungerande version\n2. Fas 2: Test med verkliga kunder\n3. Fas 3: Vidareutveckling, produktdata, prisindikation, leverantörsflöde',
    '1. Phase 1: MVP – completing the first working version\n2. Phase 2: Testing with real customers\n3. Phase 3: Further development, product data, price indication, supplier flow',
  ));
  lines.push('');

  lines.push(h(2, L('7. Konsortium och roller', '7. Consortium and roles')));
  if (company.partners?.length) {
    lines.push(`- **${company.name}** – ${L('huvudsökande / koordinator', 'lead applicant / coordinator')}`);
    lines.push(company.partners.map((p) => `- ${p.name} (${p.country}) – ${pick(p.role, lang)}`).join('\n'));
  } else {
    lines.push(L('(Lista projekt- och konsortiepartners med roller.)', '(List project and consortium partners with roles.)'));
  }
  lines.push('');

  lines.push(h(2, L('8. EU-nytta / samhällsnytta', '8. EU / societal benefit')));
  lines.push(localizedSection(company.euBenefit, lang, L(
    '(Hur stärker projektet europeiskt samarbete, digitalisering, export och arbetstillfällen?)',
    '(How does the project strengthen European cooperation, digitalisation, exports and jobs?)',
  )));
  lines.push('');

  lines.push(h(2, L('9. Budget och finansiering', '9. Budget and financing')));
  const budget = budgetView(company);
  if (budget) {
    lines.push(`- ${L('Total projektbudget', 'Total project budget')}: ${money(budget.total, budget.currency)}`);
    lines.push(`- ${L('Sökt bidrag', 'Requested grant')}: ${money(budget.requested, budget.currency)}`);
    lines.push(`- ${L('Egen medfinansiering', 'Own contribution')}: ${money(budget.ownContribution, budget.currency)}`);
    // A cap warning is safe only when both values share an explicit currency.
    if (
      grant.amount?.max !== undefined &&
      budget.requested !== undefined &&
      budget.currency === grant.amount.currency &&
      budget.requested > grant.amount.max
    ) {
      const cap = money(grant.amount.max, grant.amount.currency);
      lines.push(`- ⚠️ ${L(`Sökt belopp överskrider maxramen (${cap}).`, `Requested amount exceeds the cap (${cap}).`)}`);
    }
  } else {
    lines.push(L('(Ange totalbudget, sökt belopp och egen medfinansiering.)', '(State total budget, requested amount and own contribution.)'));
  }
  lines.push('');

  lines.push(h(2, L('10. Checklista före inlämning', '10. Pre-submission checklist')));
  lines.push(L(
    '- Aktuell utlysningstext läst och datum kontrollerade\n- Behörighetskrav verifierade mot senaste årsbokslut\n- Budget och medfinansiering godkända av ekonomin/revisor\n- Bilagor: bolagsintyg, CV, intyg om stöd av mindre betydelse (vid behov)\n- Statligt stöd (de minimis) de senaste 3 åren sammanställt',
    '- Current call text read, dates verified\n- Eligibility checked against the latest annual report\n- Budget and co-funding approved by finance/auditor\n- Attachments: company certificate, CV, de minimis certificate if required\n- State aid (de minimis) for the last 3 years compiled',
  ));
  lines.push('');
  lines.push(`> ${t('draft.disclaimer', lang)}`);
  lines.push('');

  return lines.join('\n');
}
