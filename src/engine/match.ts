import {
  Currency,
  CompanyProfile,
  EligibilityRule,
  Grant,
  GrantMatch,
  Lang,
  LocalizedText,
  MatchResult,
  MatchStatus,
  MONETARY_RULE_FIELDS,
  MonetaryRuleField,
  RuleOutcome,
  ScoreWeights,
} from '../types';
import { joinLabels, t } from '../i18n';
import { computeUrgency, isWindowClosed } from './deadlines';
import { coversCountry, expandCountries } from './geo';

const MONETARY_FIELDS = new Set<string>(MONETARY_RULE_FIELDS);

function localMonetaryValue(company: CompanyProfile, field: MonetaryRuleField, currency: Currency): number | undefined {
  const local = company.localFinancials;
  if (!local || local.currency !== currency) return undefined;
  switch (field) {
    case 'revenue': return local.revenue ?? undefined;
    case 'balanceTotal': return local.balanceTotal ?? undefined;
    case 'stateAidLast3Years': return local.stateAidLast3Years ?? undefined;
    case 'budget.total': return local.budget?.total ?? undefined;
    case 'budget.requested': return local.budget?.requested ?? undefined;
    case 'budget.ownContribution': return local.budget?.ownContribution ?? undefined;
    case 'derived.revenueOrBalance': {
      const revenue = local.revenue ?? (currency === 'SEK' ? (company.revenue ?? undefined) : undefined);
      const balance = local.balanceTotal ?? (currency === 'SEK' ? (company.balanceTotal ?? undefined) : undefined);
      if (revenue === undefined && balance === undefined) return undefined;
      return Math.max(revenue ?? 0, balance ?? 0);
    }
  }
}

function legacySekValue(company: CompanyProfile, field: MonetaryRuleField): number | undefined {
  switch (field) {
    case 'revenue': return company.revenue ?? undefined;
    case 'balanceTotal': return company.balanceTotal ?? undefined;
    case 'stateAidLast3Years': return company.stateAidLast3Years ?? undefined;
    case 'budget.total': return company.budget?.totalSEK ?? undefined;
    case 'budget.requested': return company.budget?.requestedSEK ?? undefined;
    case 'budget.ownContribution': return company.budget?.ownContributionSEK ?? undefined;
    case 'derived.revenueOrBalance': {
      const revenue = company.revenue ?? undefined;
      const balance = company.balanceTotal ?? undefined;
      if (revenue === undefined && balance === undefined) return undefined;
      return Math.max(revenue ?? 0, balance ?? 0);
    }
  }
}

/**
 * Resolve one eligibility field. Monetary values are read only from a matching
 * currency block; no implicit FX conversion or bare-number comparison is allowed.
 * Currency-less legacy rules retain their historical SEK meaning.
 */
function resolveRuleField(
  company: CompanyProfile,
  rule: EligibilityRule,
): number | boolean | string | unknown[] | undefined {
  if (MONETARY_FIELDS.has(rule.field)) {
    const field = rule.field as MonetaryRuleField;
    const currency = rule.currency ?? 'SEK';
    const local = localMonetaryValue(company, field, currency);
    if (local !== undefined) return local;
    return currency === 'SEK' ? legacySekValue(company, field) : undefined;
  }

  // A currency annotation on a non-monetary field is invalid catalog data. The
  // validator rejects it; fail closed here as well for direct library callers.
  if (rule.currency !== undefined) return undefined;

  const parts = rule.field.split('.');
  let cur: unknown = company as unknown;
  for (const p of parts) {
    if (cur === null || cur === undefined) return undefined;
    cur = (cur as Record<string, unknown>)[p];
  }
  return cur === null ? undefined : (cur as number | boolean | string | unknown[] | undefined);
}

/** countIn/includesAny over array fields with named-set expansion (T-006 spec §1). */
function evaluateSetRule(rule: EligibilityRule, company: CompanyProfile, v: unknown, unknown: RuleOutcome): RuleOutcome {
  if (!Array.isArray(v)) return unknown; // missing or mistyped -> unknown, never fail on absence
  const tokens = rule.values ?? [];
  const anyCountry = tokens.includes('ANY');
  const set = new Set(expandCountries(tokens));
  let members = (v as unknown[]).filter((x): x is string => typeof x === 'string');
  if (rule.excludeApplicantCountry && company.country) {
    members = members.filter((x) => x !== company.country);
  }
  const hits = new Set(members.filter((x) => anyCountry || set.has(x)));
  const ok = rule.op === 'countIn' ? hits.size >= (rule.min ?? 1) : hits.size >= 1;
  return { ruleId: rule.id, status: ok ? 'pass' : 'fail', label: rule.label };
}

function evaluateRule(rule: EligibilityRule, company: CompanyProfile): RuleOutcome {
  const v = resolveRuleField(company, rule);
  const unknown: RuleOutcome = { ruleId: rule.id, status: 'unknown', label: rule.label };

  if (rule.op === 'exists') {
    if (v === undefined || v === null) return unknown;
    if (Array.isArray(v) && v.length === 0) return unknown;
    return { ruleId: rule.id, status: 'pass', label: rule.label };
  }

  if (rule.op === 'countIn' || rule.op === 'includesAny') {
    return evaluateSetRule(rule, company, v, unknown);
  }

  // Boolean fields evaluate only against boolean `eq` operands (R-1) — strict
  // comparison, no 0/1 coercion (T-006 spec: mistyped profiles -> unknown;
  // PR #2's asBool(0|1) coercion was explicitly rejected by the binding spec).
  if (typeof v === 'boolean') {
    if (rule.op !== 'eq' || typeof rule.value !== 'boolean') return unknown;
    return { ruleId: rule.id, status: v === rule.value ? 'pass' : 'fail', label: rule.label };
  }

  // T-019: scalar string equality (e.g. company.region) is strict too. Missing
  // or mistyped profile values stay unknown; no trimming/case-folding/coercion.
  if (typeof v === 'string') {
    if (rule.op !== 'eq' || typeof rule.value !== 'string') return unknown;
    return { ruleId: rule.id, status: v === rule.value ? 'pass' : 'fail', label: rule.label };
  }

  if (typeof v !== 'number') return unknown;
  // A boolean/string-valued rule met by a numeric field is a type mismatch, not a fail.
  if (typeof rule.value === 'boolean' || typeof rule.value === 'string') return unknown;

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

/**
 * Implicit geography rule (T-006 spec §2, R-2): every grant gets a synthetic
 * hard rule — the programme scope must cover the applicant's country.
 * Missing country -> unknown (needs-review), never a fail.
 */
function evaluateGeography(grant: Grant, company: CompanyProfile): RuleOutcome {
  const label: LocalizedText = {
    sv: `Stödet geografiska omfång (${grant.geography.join(', ')})`,
    en: `Programme geographic scope (${grant.geography.join(', ')})`,
  };
  if (typeof company.country !== 'string' || company.country.trim() === '') {
    return { ruleId: 'geography', status: 'unknown', label };
  }
  const ok = coversCountry(grant.geography, company.country);
  return { ruleId: 'geography', status: ok ? 'pass' : 'fail', label };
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
  const outcomes = [...grant.eligibility.map((r) => evaluateRule(r, company)), evaluateGeography(grant, company)];

  const severityOf = (ruleId: string): 'hard' | 'soft' =>
    ruleId === 'geography' ? 'hard' : grant.eligibility.find((r) => r.id === ruleId)?.severity ?? 'soft';

  let status: MatchStatus;
  const hardFail = outcomes.some((o) => o.status === 'fail' && severityOf(o.ruleId) === 'hard');
  const hardUnknown = outcomes.some((o) => o.status === 'unknown' && severityOf(o.ruleId) === 'hard');
  const softFail = outcomes.some((o) => o.status === 'fail' && severityOf(o.ruleId) === 'soft');

  if (hardFail) status = 'ineligible';
  else if (hardUnknown) status = 'needs-review';
  else if (softFail) status = 'conditional';
  else status = 'eligible';

  const urgency = computeUrgency(grant, lang, now);
  const closed = isWindowClosed(grant, now);
  const score = scoreGrant(grant, outcomes, company, weights);

  // R-4 (minimal): count doubt-bearing soft rules; status semantics unchanged.
  const unknownSoftRules = outcomes.filter((o) => o.status === 'unknown' && severityOf(o.ruleId) === 'soft').length;

  const failingLabels: LocalizedText[] = outcomes
    .filter((o) => o.status === 'fail')
    .map((o) => o.label);
  const unknownLabels: LocalizedText[] = outcomes
    .filter((o) => o.status === 'unknown')
    .map((o) => o.label);

  // R-5: render the recommendation per language, each in its own strings.
  const partsFor = (l: Lang): string[] => {
    const parts: string[] = [];
    if (status === 'eligible') {
      if (closed) parts.push(t('rec.eligibleClosed', l));
      else if (!urgency.windowOpen) parts.push(t('rec.actUpcoming', l));
      else parts.push(t('rec.actNow', l));
    }
    else if (status === 'conditional') {
      parts.push(closed
        ? `${t('rec.conditionalClosed', l)} ${joinLabels(failingLabels, l)}.`
        : `${t('rec.conditional', l)} ${joinLabels(failingLabels, l)}.`);
    }
    else if (status === 'needs-review') parts.push(`${t('rec.needsReview', l)} ${joinLabels(unknownLabels, l)}.`);
    else parts.push(`${t('rec.ineligible', l)} ${joinLabels(failingLabels, l)}.`);
    parts.push(urgency.note[l] ?? urgency.note.sv);
    return parts;
  };

  return {
    grantId: grant.id,
    status,
    score,
    urgency,
    ruleOutcomes: outcomes,
    recommendation: { sv: partsFor('sv').join(' '), en: partsFor('en').join(' ') },
    unknownSoftRules,
    phase: grant.phase,
    grant,
  };
}

/** Collect follow-up questions from unknown rules across all grants (both languages). */
function followUpQuestions(matches: GrantMatch[]): LocalizedText[] {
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
  return out;
}

/**
 * Window rank for sorting: open/rolling (0) → opens later (1) → closed (2).
 *
 * A call whose window has closed can no longer be acted on, so it must never
 * outrank an application the customer can actually submit today. A call that
 * merely opens later is still worth preparing and stays ahead of closed ones.
 */
function windowRank(match: GrantMatch, now: Date): number {
  if (match.urgency.windowOpen) return 0;
  return isWindowClosed(match.grant, now) ? 2 : 1;
}

/** Match a company against the whole catalog, sorted by status, window, phase, score. */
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
      windowRank(a, now) - windowRank(b, now) ||
      a.phase - b.phase ||
      b.score - a.score,
    );
  return {
    companyId: company.id,
    companyName: company.name,
    lang,
    matches,
    followUpQuestions: followUpQuestions(matches),
  };
}
