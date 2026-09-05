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

export type MatchStatus = 'eligible' | 'conditional' | 'needs-review' | 'ineligible';

export type RuleOp = 'lte' | 'gte' | 'lt' | 'gt' | 'eq' | 'between' | 'exists';

export type RuleSeverity = 'hard' | 'soft';

/**
 * An eligibility rule evaluated against a CompanyProfile.
 * `field` is a dot-path into the profile; `derived.revenueOrBalance`
 * is computed by the engine as max(revenue, balanceTotal).
 */
export interface EligibilityRule {
  id: string;
  field: string;
  op: RuleOp;
  value?: number;
  min?: number;
  max?: number;
  severity: RuleSeverity;
  /** Human-readable description of the requirement (sv/en). */
  label: LocalizedText;
}

export interface GrantAmount {
  min?: number;
  max?: number;
  currency: 'SEK' | 'EUR';
  note?: LocalizedText;
}

export interface ApplicationWindow {
  opens?: string;   // ISO date, e.g. 2026-09-01
  closes?: string;  // ISO date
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
