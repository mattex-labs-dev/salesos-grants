import { CompanyProfile, CompletenessGap, CompletenessReport, LocalizedText } from '../types';

interface Check {
  field: string;
  impact: CompletenessGap['impact'];
  label: LocalizedText;
}

const CHECKS: Check[] = [
  { field: 'employees', impact: 'hard', label: { sv: 'Antal anställda', en: 'Number of employees' } },
  { field: 'revenue', impact: 'hard', label: { sv: 'Årsomsättning', en: 'Annual revenue' } },
  { field: 'balanceTotal', impact: 'hard', label: { sv: 'Balansomslutning', en: 'Balance sheet total' } },
  { field: 'foundedYear', impact: 'soft', label: { sv: 'Bolagsår / grundat', en: 'Year founded' } },
  { field: 'stateAidLast3Years', impact: 'hard', label: { sv: 'Statligt stöd senaste 3 åren', en: 'State aid in the last 3 years' } },
  { field: 'distributedProfits', impact: 'soft', label: { sv: 'Har bolaget delat ut vinst?', en: 'Has the company distributed profits?' } },
  { field: 'hasPrototype', impact: 'soft', label: { sv: 'Finns prototyp?', en: 'Prototype in place?' } },
  { field: 'trlEstimate', impact: 'hard', label: { sv: 'Uppskattad TRL (1–9)', en: 'Estimated TRL (1–9)' } },
  { field: 'consortiumSize', impact: 'soft', label: { sv: 'Konsortiestorlek', en: 'Consortium size' } },
  { field: 'partnersCountries', impact: 'soft', label: { sv: 'Partnerländer', en: 'Partner countries' } },
  { field: 'projectTags', impact: 'content', label: { sv: 'Projekttaggar', en: 'Project tags' } },
  { field: 'projectSummary', impact: 'content', label: { sv: 'Projektsammanfattning', en: 'Project summary' } },
  { field: 'problemStatement', impact: 'content', label: { sv: 'Problembeskrivning', en: 'Problem statement' } },
  { field: 'innovation', impact: 'content', label: { sv: 'Innovation', en: 'Innovation' } },
  { field: 'budget', impact: 'content', label: { sv: 'Projektbudget', en: 'Project budget' } },
];

function resolve(company: CompanyProfile, field: string): unknown {
  return (company as unknown as Record<string, unknown>)[field];
}

function isFilled(value: unknown): boolean {
  if (value === undefined || value === null || value === '') return false;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === 'object') {
    return Object.values(value as Record<string, unknown>).some((v) => isFilled(v));
  }
  return true;
}

/** Score how complete a company profile is for matching and drafting. */
export function profileCompleteness(company: CompanyProfile): CompletenessReport {
  const missing: CompletenessGap[] = [];
  let filled = 0;
  for (const check of CHECKS) {
    if (isFilled(resolve(company, check.field))) filled += 1;
    else missing.push({ field: check.field, impact: check.impact, label: check.label });
  }
  const total = CHECKS.length;
  return {
    companyId: company.id,
    score: total === 0 ? 100 : Math.round((filled / total) * 100),
    filled,
    total,
    missing,
  };
}
