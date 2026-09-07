import * as fs from 'fs';
import * as path from 'path';
import {
  CURRENCIES,
  EligibilityRule,
  Grant,
  GrantType,
  LocalizedText,
  MONETARY_RULE_FIELDS,
  RULE_OPS,
} from './types';
import { isValidTimeZone } from './timezones';

/**
 * Loads the grant catalog from data/grants/*.json.
 * Override the data directory with env SALESOS_GRANTS_DATA_DIR.
 */
export function loadDataDir(): string {
  const override = process.env.SALESOS_GRANTS_DATA_DIR;
  if (override) return override;
  // lib/catalog.js -> ../data ; src/catalog.ts -> ../data (running from source via ts-node etc.)
  return path.resolve(__dirname, '..', 'data');
}

export function listGrantFiles(dataDir?: string): string[] {
  const dir = path.join(dataDir ?? loadDataDir(), 'grants');
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort();
}

/** Load and validate all grant entries from the catalog. */
export function loadGrants(dataDir?: string): Grant[] {
  const dir = path.join(dataDir ?? loadDataDir(), 'grants');
  const files = listGrantFiles(dataDir);
  const grants: Grant[] = [];
  const seenIds = new Map<string, string>();
  for (const file of files) {
    const raw = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
    const entries: unknown[] = Array.isArray(raw) ? raw : raw.grants ?? [];
    for (const entry of entries) {
      const grant = validateGrant(entry, file);
      const firstSeenIn = seenIds.get(grant.id);
      if (firstSeenIn) {
        throw new Error(`Duplicate grant id '${grant.id}' in ${file} (already defined in ${firstSeenIn})`);
      }
      seenIds.set(grant.id, file);
      grants.push(grant);
    }
  }
  return grants;
}

export function getGrant(grants: Grant[], id: string): Grant | undefined {
  return grants.find((g) => g.id === id);
}

const GRANT_TYPES: readonly GrantType[] = ['national', 'eu', 'regional', 'tax', 'advisory'];
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const ISO_COUNTRY_OR_SET = /^[A-Z][A-Z_]{1,15}$/; // ISO-3166 alpha-2 or a named set (EU, EUROSTARS, …)

const isNonEmptyString = (x: unknown): x is string => typeof x === 'string' && x.trim().length > 0;
const isLocalizedText = (x: unknown): boolean =>
  !!x && typeof x === 'object' && isNonEmptyString((x as LocalizedText).sv) && isNonEmptyString((x as LocalizedText).en);

function validateRule(rule: unknown, path: string, at: (field: string, problem: string) => void): void {
  const r = (rule ?? {}) as Partial<EligibilityRule>;
  if (!isNonEmptyString(r.id)) at(path, 'rule missing id');
  if (!isNonEmptyString(r.field)) at(path, 'rule field missing/empty');
  if (!(RULE_OPS as readonly string[]).includes(r.op as string)) {
    at(path, `op must be one of ${RULE_OPS.join('|')}, got ${JSON.stringify(r.op)}`);
  }
  if (r.severity !== 'hard' && r.severity !== 'soft') at(path, `severity must be "hard" or "soft", got ${JSON.stringify(r.severity)}`);
  if (!isLocalizedText(r.label)) at(path, 'label must have sv and en');

  if (r.currency !== undefined) {
    if (!(CURRENCIES as readonly unknown[]).includes(r.currency)) {
      at(path, `currency must be one of ${CURRENCIES.join('|')}, got ${JSON.stringify(r.currency)}`);
    }
    if (!(MONETARY_RULE_FIELDS as readonly string[]).includes(r.field as string)) {
      at(path, `currency is only valid for monetary fields (${MONETARY_RULE_FIELDS.join('|')})`);
    }
    if (!['eq', 'lt', 'lte', 'gt', 'gte', 'between'].includes(r.op as string)) {
      at(path, 'currency requires a numeric comparison op');
    }
  }

  const hasNumber = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
  switch (r.op) {
    case 'between':
      if (!hasNumber(r.min) || !hasNumber(r.max)) at(path, 'between requires numeric min and max');
      break;
    case 'eq':
      if (!hasNumber(r.value) && typeof r.value !== 'boolean' && !isNonEmptyString(r.value)) at(path, 'eq requires value (number, boolean or non-empty string)');
      break;
    case 'lt':
    case 'lte':
    case 'gt':
    case 'gte':
      if (!hasNumber(r.value) && !hasNumber(r.min) && !hasNumber(r.max)) at(path, `${r.op} requires numeric value (or min/max)`);
      break;
    case 'countIn':
    case 'includesAny':
      if (!Array.isArray(r.values) || r.values.length === 0 || !r.values.every((v) => isNonEmptyString(v) && ISO_COUNTRY_OR_SET.test(v))) {
        at(path, `${r.op} requires values: non-empty array of ISO country codes or set names`);
      }
      if (r.op === 'countIn' && (!hasNumber(r.min) || (r.min as number) < 1)) at(path, 'countIn requires numeric min >= 1');
      if (r.excludeApplicantCountry !== undefined && typeof r.excludeApplicantCountry !== 'boolean') {
        at(path, 'excludeApplicantCountry must be boolean when present');
      }
      break;
    case 'exists':
    default:
      break;
  }
}

/**
 * Structural validation of a catalog entry: every non-optional `Grant` field is
 * enforced (id, provider, name{sv,en}, summary{sv,en}, type, geography, eligibility,
 * bestFor, watchFor, fitTags, phase, url, sources≥1, checkedOn ISO date), plus
 * per-rule validation (see validateRule) and op-specific requirements.
 * Unknown ops or missing fields fail loudly — never silently (B-4 / P-6).
 */
export function validateGrant(entry: unknown, sourceFile?: string): Grant {
  const g = (entry ?? {}) as Partial<Grant>;
  const problems: string[] = [];
  const at = (field: string, problem: string) => problems.push(`${field}: ${problem}`);

  if (!isNonEmptyString(g.id)) at('id', 'missing or empty');
  if (!isNonEmptyString(g.provider)) at('provider', 'missing or empty');
  if (!isLocalizedText(g.name)) at('name', 'must have sv and en');
  if (!isLocalizedText(g.summary)) at('summary', 'must have sv and en');
  if (!GRANT_TYPES.includes(g.type as GrantType)) at('type', `must be one of ${GRANT_TYPES.join('|')}, got ${JSON.stringify(g.type)}`);
  if (!Array.isArray(g.geography) || g.geography.length === 0 || !g.geography.every((v) => isNonEmptyString(v) && ISO_COUNTRY_OR_SET.test(v))) {
    at('geography', 'must be a non-empty array of ISO codes or set names');
  }
  if (!isLocalizedText(g.bestFor)) at('bestFor', 'must have sv and en');
  if (!isLocalizedText(g.watchFor)) at('watchFor', 'must have sv and en');
  if (!Array.isArray(g.fitTags) || g.fitTags.length === 0 || !g.fitTags.every(isNonEmptyString)) at('fitTags', 'must be a non-empty array of strings');
  if (g.phase !== 1 && g.phase !== 2 && g.phase !== 3) at('phase', 'must be 1, 2 or 3');
  if (!isNonEmptyString(g.url)) at('url', 'missing or empty');
  if (!Array.isArray(g.sources) || g.sources.length === 0 || !g.sources.every(isNonEmptyString)) at('sources', 'must name at least one source URL');
  if (!isNonEmptyString(g.checkedOn) || !ISO_DATE.test(g.checkedOn)) at('checkedOn', 'must be an ISO date (YYYY-MM-DD)');

  if (Array.isArray(g.eligibility)) {
    const ruleIds = new Set<string>();
    g.eligibility.forEach((rule, i) => {
      const rid = (rule as EligibilityRule | undefined)?.id;
      if (rid && ruleIds.has(rid)) at(`eligibility[${i}]`, `duplicate rule id '${rid}' within grant`);
      if (rid) ruleIds.add(rid);
      validateRule(rule, `eligibility[${i}]${isNonEmptyString(rid) ? ` (${rid})` : ''}`, at);
    });
  } else {
    at('eligibility', 'must be an array');
  }

  // optional blocks: validate shape when present
  if (g.amount !== undefined) {
    if (!(CURRENCIES as readonly unknown[]).includes(g.amount.currency)) {
      at('amount.currency', `must be one of ${CURRENCIES.join('|')}`);
    }
  }
  if (g.applicationWindow !== undefined) {
    const w = g.applicationWindow;
    if (w.opens !== undefined && !ISO_DATE.test(w.opens)) at('applicationWindow.opens', 'must be an ISO date');
    if (w.closes !== undefined && !ISO_DATE.test(w.closes)) at('applicationWindow.closes', 'must be an ISO date');
    if (w.timeZone !== undefined && (!isNonEmptyString(w.timeZone) || !isValidTimeZone(w.timeZone))) {
      at('applicationWindow.timeZone', 'must be a valid IANA time-zone identifier');
    }
  }
  if (g.fundingRate !== undefined && (typeof g.fundingRate !== 'number' || g.fundingRate < 0 || g.fundingRate > 1)) at('fundingRate', 'must be 0–1');

  if (problems.length > 0) {
    throw new Error(`Invalid grant entry (${g.id ?? 'no id'}${sourceFile ? ` in ${sourceFile}` : ''}): ${problems.join('; ')}`);
  }
  return g as Grant;
}
