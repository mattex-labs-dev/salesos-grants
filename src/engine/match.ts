import {
  CompanyProfile,
  EligibilityRule,
  Grant,
  GrantMatch,
  Lang,
  LocalizedText,
  MatchResult,
  MatchStatus,
  RuleOutcome,
  ScoreWeights,
} from '../types';
import { joinLabels, t } from '../i18n';
import { computeUrgency } from './deadlines';

/** Resolve a dot-path field from a company profile, with derived fields. */
function resolveField(company: CompanyProfile, field: string): number | boolean | string | undefined {
  if (field === 'derived.revenueOrBalance') {
    const r = company.revenue;
    const b = company.balanceTotal;
    if (r === undefined && b === undefined) return undefined;
    return Math.max(r ?? 0, b ?? 0);
  }
  const parts = field.split('.');
  let cur: unknown = company as unknown;
  for (const p of parts) {
    if (cur === null || cur === undefined) return undefined;
    cur = (cur as Record<string, unknown>)[p];
  }
  return cur as number | boolean | string | undefined;
}

function asBool(value: unknown): boolean | undefined {
  if (typeof value === 'boolean') return value;
  if (value === 0) return false;
  if (value === 1) return true;
  return undefined;
}

function evaluateRule(rule: EligibilityRule, company: CompanyProfile): RuleOutcome {
  const v = resolveField(company, rule.field);
  const unknown: RuleOutcome = { ruleId: rule.id, status: 'unknown', label: rule.label };

  if (rule.op === 'exists') {
    if (v === undefined || v === null) return unknown;
    if (Array.isArray(v) && v.length === 0) return unknown;
    return { ruleId: rule.id, status: 'pass', label: rule.label };
  }

  if (typeof v === 'boolean') {
    if (rule.op !== 'eq') return unknown;
    const expected = asBool(rule.value);
    if (expected === undefined) return unknown;
    return { ruleId: rule.id, status: v === expected ? 'pass' : 'fail', label: rule.label };
  }

  if (typeof v !== 'number') return unknown;

  let ok: boolean;
  switch (rule.op) {
    case 'lte': ok = v <= (rule.value ?? rule.max ?? Infinity); break;
    case 'gte': ok = v >= (rule.value ?? rule.min ?? -Infinity); break;
    case 'lt': ok = v < (rule.value ?? Infinity); break;
    case 'gt': ok = v > (rule.value ?? -Infinity); break;
    case 'eq': ok = v === rule.value; break;
    case 'between': ok = v >= (rule.min ?? -Infinity) && v <= (rule.max ?? Infinity); break;
    default: return unknown;
  }
  return { ruleId: rule.id, status: ok ? 'pass' : 'fail', label: rule.label };
}

const STATUS_RANK: Record<MatchStatus, number> = {
  eligible: 0,
  conditional: 1,
  'needs-review': 2,
  ineligible: 3,
};

function scoreGrant(
  grant: Grant,
  outcomes: RuleOutcome[],
  company: CompanyProfile,
  weights?: ScoreWeights,
): number {
  let score = 60;
  // project tag overlap
  const tags = new Set((company.projectTags ?? []).map((x) => x.toLowerCase()));
  const overlap = grant.fitTags.filter((x) => tags.has(x.toLowerCase())).length;
  score += Math.min(overlap * 8, 20);
  // rule results
  for (const o of outcomes) {
    if (o.status === 'pass') score += 3;
    else if (o.status === 'fail') score -= 20;
    // unknown: no change, but affects status
  }
  if (weights) {
    score += weights.grantBoost[grant.id] ?? 0;
    for (const tag of grant.fitTags) score += weights.tagBoost[tag.toLowerCase()] ?? 0;
  }
  return Math.max(0, Math.min(100, score));
}

/**
 * Match one grant against a company profile.
 * severity-aware: hard rules drive eligible/needs-review/ineligible,
 * soft rules downgrade eligible -> conditional.
 */
export function matchGrant(
  grant: Grant,
  company: CompanyProfile,
  lang: Lang,
  now: Date = new Date(),
  weights?: ScoreWeights,
): GrantMatch {
  const outcomes = grant.eligibility.map((r) => evaluateRule(r, company));

  const severityOf = (ruleId: string): 'hard' | 'soft' =>
    grant.eligibility.find((r) => r.id === ruleId)?.severity ?? 'soft';

  let status: MatchStatus;
  const hardFail = outcomes.some((o) => o.status === 'fail' && severityOf(o.ruleId) === 'hard');
  const hardUnknown = outcomes.some((o) => o.status === 'unknown' && severityOf(o.ruleId) === 'hard');
  const softFail = outcomes.some((o) => o.status === 'fail' && severityOf(o.ruleId) === 'soft');

  if (hardFail) status = 'ineligible';
  else if (hardUnknown) status = 'needs-review';
  else if (softFail) status = 'conditional';
  else status = 'eligible';

  const urgency = computeUrgency(grant, lang, now);
  const score = scoreGrant(grant, outcomes, company);

  const failingLabels: LocalizedText[] = outcomes
    .filter((o) => o.status === 'fail')
    .map((o) => o.label);
  const unknownLabels: LocalizedText[] = outcomes
    .filter((o) => o.status === 'unknown')
    .map((o) => o.label);

  const parts: string[] = [];
  if (status === 'eligible') parts.push(t('rec.actNow', lang));
  else if (status === 'conditional') parts.push(`${t('rec.conditional', lang)} ${joinLabels(failingLabels, lang)}.`);
  else if (status === 'needs-review') parts.push(`${t('rec.needsReview', lang)} ${joinLabels(unknownLabels, lang)}.`);
  else parts.push(`${t('rec.ineligible', lang)} ${joinLabels(failingLabels, lang)}.`);
  parts.push(urgency.note[lang] ?? urgency.note.sv);

  return {
    grantId: grant.id,
    status,
    score,
    urgency,
    ruleOutcomes: outcomes,
    recommendation: { sv: parts.join(' '), en: parts.join(' ') },
    phase: grant.phase,
    grant,
  };
}

/** Collect follow-up questions from unknown/soft rules across all grants. */
function followUpQuestions(matches: GrantMatch[], lang: Lang): LocalizedText[] {
  const seen = new Set<string>();
  const out: LocalizedText[] = [];
  for (const m of matches) {
    for (const o of m.ruleOutcomes) {
      if (o.status !== 'unknown') continue;
      const key = o.label.sv;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        sv: `${o.label.sv} (gäller ${m.grant.name.sv})`,
        en: `${o.label.en} (applies to ${m.grant.name.en})`,
      });
    }
  }
  void lang;
  return out;
}

/** Match a company against the whole catalog, sorted by status, phase, score. */
export function matchGrants(
  company: CompanyProfile,
  grants: Grant[],
  lang: Lang,
  now: Date = new Date(),
  weights?: ScoreWeights,
): MatchResult {
  const matches = grants
    .map((g) => matchGrant(g, company, lang, now, weights))
    .sort((a, b) =>
      STATUS_RANK[a.status] - STATUS_RANK[b.status] ||
      a.phase - b.phase ||
      b.score - a.score,
    );
  return {
    companyId: company.id,
    companyName: company.name,
    lang,
    matches,
    followUpQuestions: followUpQuestions(matches, lang),
  };
}
