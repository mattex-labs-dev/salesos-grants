/**
 * Core domain types for the SalesOS Grants module.
 * All user-facing content is bilingual: { sv, en }.
 */

export type Lang = 'sv' | 'en';

/** A text available in Swedish and English. */
export interface LocalizedText {
  sv: string;
  en: string;
}

/** Select text in the requested language, falling back to Swedish. */
export function pick(text: LocalizedText | undefined, lang: Lang): string {
  if (!text) return '';
  return text[lang] ?? text.sv;
}

export type GrantType = 'national' | 'eu' | 'regional' | 'tax' | 'advisory';

/** Supported catalog/profile currencies. No runtime FX conversion is performed. */
export const CURRENCIES = ['SEK', 'EUR', 'DKK', 'NOK'] as const;
export type Currency = (typeof CURRENCIES)[number];

/** Rule fields whose numeric values have currency semantics. */
export const MONETARY_RULE_FIELDS = [
  'revenue',
  'balanceTotal',
  'stateAidLast3Years',
  'derived.revenueOrBalance',
  'budget.total',
  'budget.requested',
  'budget.ownContribution',
] as const;
export type MonetaryRuleField = (typeof MONETARY_RULE_FIELDS)[number];

export type MatchStatus = 'eligible' | 'conditional' | 'needs-review' | 'ineligible';

export type RuleSeverity = 'hard' | 'soft';

/**
 * All supported rule operators. Single source of truth for the validator
 * (T-005) and the engine (T-006/T-019).
 *
 * - `exists`: presence check (non-null / non-undefined).
 * - `eq`: strict equality; `value` may be number, boolean or string (R-1/T-019).
 * - `between`/`lt`/`lte`/`gt`/`gte`: numeric bounds via `value` or `min`/`max`.
 * - `countIn`: at least `min` distinct values of the array field ∈ `values`
 *   (T-006; `values` entries may be ISO country codes or named sets —
 *   EU, EEA, EUROSTARS, HE_ASSOCIATED, INTERREG_OKS, ANY).
 * - `includesAny`: array field shares ≥ 1 value with `values`.
 */
export const RULE_OPS = ['lte', 'gte', 'lt', 'gt', 'eq', 'between', 'exists', 'countIn', 'includesAny'] as const;
export type RuleOp = (typeof RULE_OPS)[number];

/**
 * An eligibility rule evaluated against a CompanyProfile.
 * `field` is a dot-path into the profile; `derived.revenueOrBalance`
 * is computed by the engine as max(revenue, balanceTotal).
 */
export interface EligibilityRule {
  id: string;
  field: string;
  op: RuleOp;
  /** Operand for `eq` (number, boolean or string), or numeric short bound for lt/lte/gt/gte. */
  value?: number | boolean | string;
  /**
   * Currency for a numeric monetary field. Omitted legacy monetary rules are SEK;
   * DKK/NOK/EUR rules must opt in. Mismatched profile currency evaluates unknown.
   */
  currency?: Currency;
  min?: number;
  max?: number;
  /** Set members for `countIn`/`includesAny`: ISO codes and/or named sets (see RULE_OPS docs). */
  values?: string[];
  /** countIn: exclude the company's own country from the count when true (partner-from-another-country rules). */
  excludeApplicantCountry?: boolean;
  severity: RuleSeverity;
  /** Human-readable description of the requirement (sv/en). */
  label: LocalizedText;
}

export interface GrantAmount {
  min?: number;
  max?: number;
  currency: Currency;
  note?: LocalizedText;
}

export interface ApplicationWindow {
  opens?: string;   // ISO calendar date in timeZone, e.g. 2026-09-01
  closes?: string;  // ISO calendar date in timeZone
  /** IANA time-zone identifier; Europe/Stockholm when omitted. */
  timeZone?: string;
  /** Extra context, e.g. "next call expected spring 2027". */
  note?: LocalizedText;
}

/** One funding opportunity in the catalog. */
export interface Grant {
  id: string;
  provider: string;
  name: LocalizedText;
  summary: LocalizedText;
  type: GrantType;
  /** Geographic scope, e.g. ["SE"], ["EU"], ["SE","DK","NO"] (Interreg ÖKS). */
  geography: string[];
  amount?: GrantAmount;
  /** Share of eligible costs covered, 0–1, when fixed. */
  fundingRate?: number;
  durationMonths?: { min?: number; max?: number };
  applicationWindow?: ApplicationWindow;
  /** True if the call repeats (annually, spring/autumn etc.). */
  recurring?: boolean;
  eligibility: EligibilityRule[];
  /** When this grant is a good fit. */
  bestFor: LocalizedText;
  /** Caveats and things to double-check. */
  watchFor: LocalizedText;
  /** Tags used for matching against company project tags. */
  fitTags: string[];
  /** Recommended sequencing: 1 = act now, 2 = prepare this winter, 3 = longer term. */
  phase: 1 | 2 | 3;
  url: string;
  /** Sources used when the entry was created (checked YYYY-MM-DD). */
  sources: string[];
  checkedOn: string; // ISO date of last verification
}

export interface LocalCompanyBudget {
  total?: number;
  requested?: number;
  ownContribution?: number;
}

/**
 * Optional financial values in the company's explicit reporting currency.
 * Existing top-level revenue/balance/state-aid and CompanyBudget fields remain SEK.
 */
export interface LocalCompanyFinancials {
  currency: Currency;
  revenue?: number;
  balanceTotal?: number;
  stateAidLast3Years?: number;
  budget?: LocalCompanyBudget;
}

/** A customer company as known by SalesOS. Unknown fields are allowed:
 *  the engine reports them as "needs review" instead of failing. */
export interface CompanyProfile {
  id: string;
  name: string;
  /** ISO country code, e.g. "SE". */
  country: string;
  region?: string;
  employees?: number;
  /** Annual revenue, SEK. */
  revenue?: number;
  /** Balance sheet total, SEK. */
  balanceTotal?: number;
  foundedYear?: number;
  /** Public state aid received during the last 3 years, SEK (de minimis). */
  stateAidLast3Years?: number;
  /** Explicit non-SEK (or canonical local) financials; never converted automatically. */
  localFinancials?: LocalCompanyFinancials;
  /** Has the company ever distributed profits to owners? */
  distributedProfits?: boolean;
  hasPrototype?: boolean;
  /** Estimated technology readiness level 1–9, if known. */
  trlEstimate?: number;
  /** Markets the company sells to / plans to enter. */
  markets?: string[];
  /** Countries where project partners are located. */
  partnersCountries?: string[];
  /** Number of collaboration partners intended for the project. */
  consortiumSize?: number;
  /** Tags describing the project, matched against Grant.fitTags. */
  projectTags?: string[];
  projectSummary?: LocalizedText;
  problemStatement?: LocalizedText;
  innovation?: LocalizedText;
  euBenefit?: LocalizedText;
  /** Concrete, already-delivered results that prove the market. */
  proofPoints?: LocalizedText[];
  /** Measurable targets for the project. */
  kpis?: LocalizedText[];
  partners?: CompanyPartner[];
  budget?: CompanyBudget;
}

export interface CompanyPartner {
  name: string;
  country: string;
  role: LocalizedText;
}

export interface CompanyBudget {
  /** Total project budget, SEK. */
  totalSEK?: number;
  /** Requested grant amount, SEK. */
  requestedSEK?: number;
  /** Company's own contribution, SEK. */
  ownContributionSEK?: number;
}

export interface RuleOutcome {
  ruleId: string;
  status: 'pass' | 'fail' | 'unknown';
  label: LocalizedText;
}

export interface Urgency {
  windowOpen: boolean;
  /** Days until the application window closes, if open and known. */
  daysToClose?: number;
  note: LocalizedText;
}

export interface GrantMatch {
  grantId: string;
  status: MatchStatus;
  /** 0–100, higher = better fit. */
  score: number;
  urgency: Urgency;
  ruleOutcomes: RuleOutcome[];
  recommendation: LocalizedText;
  /**
   * Number of unknown SOFT rules (T-006, R-4): lets a UI flag "doubt without
   * outcome" (status stays eligible while facts are missing) without parsing
   * ruleOutcomes. Status semantics are unchanged by design (see ARCHITECTURE.md).
   */
  unknownSoftRules: number;
  /** Recommended sequencing copied from the grant. */
  phase: 1 | 2 | 3;
  grant: Grant;
}

export interface MatchResult {
  companyId: string;
  companyName: string;
  lang: Lang;
  matches: GrantMatch[];
  /** Review questions to resolve unknown/soft rules, localized. */
  followUpQuestions: LocalizedText[];
}

/** Pipeline status for a tracked grant application. */
export type PipelineStatus =
  | 'identified'
  | 'reviewing'
  | 'drafting'
  | 'submitted'
  | 'awarded'
  | 'rejected'
  | 'withdrawn';

/** A tracked application for one company × one grant. */
export interface ChecklistItem {
  id: string;
  done: boolean;
  label: LocalizedText;
}

export interface ApplicationRecord {
  id: string;
  companyId: string;
  grantId: string;
  status: PipelineStatus;
  notes?: string;
  lang: Lang;
  createdAt: string;
  updatedAt: string;
  submittedAt?: string;
  /** Amount this application counts toward de minimis, SEK. */
  requestedSEK?: number;
  checklist?: ChecklistItem[];
}

/** Learned score modifiers from awarded/rejected applications. */
export interface ScoreWeights {
  grantBoost: Record<string, number>;
  tagBoost: Record<string, number>;
}

export interface AidHeadroom {
  companyId: string;
  declaredSEK: number;
  pipelineSEK: number;
  usedSEK: number;
  capSEK: number;
  remainingSEK: number;
  capEUR: number;
  remainingEUR: number;
  sekPerEur: number;
  warning: boolean;
  note: LocalizedText;
}

export interface PhasePlan {
  phase: 1 | 2 | 3;
  title: LocalizedText;
  matches: GrantMatch[];
}

export interface StrategyPlan {
  companyId: string;
  companyName: string;
  lang: Lang;
  phases: PhasePlan[];
  aid: AidHeadroom;
  reportMarkdown: string;
}

export interface DispatchPreview {
  hookId: string;
  url: string;
  thresholdDays: number;
  reminders: DeadlineReminder[];
  /**
   * Stable per-reminder dedup keys, in the same order as `reminders` (T-044).
   * A key identifies "this hook was told about this closing date once".
   */
  dedupKeys: string[];
  /** Keys already recorded as delivered — what a real send would skip. */
  alreadyDelivered?: string[];
}

/** One delivered reminder, recorded so a repeated dispatch does not resend it. */
export interface DispatchRecord {
  /** `hookId \u0000 grantId \u0000 closesOn` — see `reminderKey()` in engine/dispatch. */
  key: string;
  hookId: string;
  sentAt: string;
}

export interface CompletenessGap {
  field: string;
  impact: 'hard' | 'soft' | 'content';
  label: LocalizedText;
}

export interface CompletenessReport {
  companyId: string;
  score: number;
  filled: number;
  total: number;
  missing: CompletenessGap[];
}

export interface DeadlineReminder {
  grantId: string;
  grantName: LocalizedText;
  provider: string;
  phase: 1 | 2 | 3;
  url: string;
  windowOpen: boolean;
  /** Exact catalog calendar date for the close, independent of rounded countdowns. */
  closesOn?: string;
  daysToClose?: number;
  note: LocalizedText;
}

export interface WebhookSubscription {
  id: string;
  url: string;
  thresholdDays: number;
  createdAt: string;
}

export type AgentId = 'command' | 'catalog' | 'match' | 'draft' | 'strategy' | 'watch' | 'pipeline';

export interface AgentDescriptor {
  id: AgentId;
  name: LocalizedText;
  mission: LocalizedText;
}

export interface NextAction {
  agent: AgentId;
  title: LocalizedText;
  detail: LocalizedText;
  href: string;
  priority: 1 | 2 | 3;
}

export interface Briefing {
  lang: Lang;
  spokenText: string;
  headline: LocalizedText;
  bullets: LocalizedText[];
}

export interface CatalogStats {
  grants: number;
  byType: Record<string, number>;
  byPhase: Record<string, number>;
  openWindows: number;
  closingSoon: number;
  companies: number;
  applications: number;
  byPipeline: Record<string, number>;
}

export interface OrchestrationResult {
  generatedAt: string;
  lang: Lang;
  company: CompanyProfile;
  agents: AgentDescriptor[];
  stats: CatalogStats;
  match: MatchResult;
  completeness: CompletenessReport;
  reminders: DeadlineReminder[];
  briefing: Briefing;
  next: NextAction[];
  strategy: StrategyPlan;
  aid: AidHeadroom;
  weights: ScoreWeights;
}

/** One catalog row that needs an editorial review (catalog freshness, T-039). */
export interface FreshnessRow {
  grantId: string;
  name: LocalizedText;
  provider: string;
  type: GrantType;
  url: string;
  /** ISO date the entry was last verified against its sources. */
  checkedOn: string;
  ageDays: number;
  /** `checkedOn` is older than the configured threshold. */
  stale: boolean;
  /** The application window had already closed at the reported instant. */
  windowClosed: boolean;
  closesOn?: string;
  recurring: boolean;
  /** Closed and not recurring: the row cannot reopen without new source data. */
  dead: boolean;
  sources: number;
}

export interface FreshnessReport {
  now: string;
  grants: number;
  staleAfterDays: number;
  /** Rows needing attention, worst first (dead → closed → stale). */
  rows: FreshnessRow[];
  stale: FreshnessRow[];
  closed: FreshnessRow[];
  dead: FreshnessRow[];
  /** Rows that are neither stale nor closed. */
  healthy: number;
  summary: LocalizedText;
}
