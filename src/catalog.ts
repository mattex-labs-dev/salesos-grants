import * as fs from 'fs';
import * as path from 'path';
import {
  CURRENCIES,
  EligibilityRule,
  Grant,
  GrantType,
  MONETARY_RULE_FIELDS,
  RULE_OPS,
} from './types';
import { isSetName } from './engine/geo';
import { isValidTimeZone } from './timezones';

/**
 * Grant ids are addressable identifiers: they appear in `/v1/grants/:id`
 * route segments, console `#/grant/:id` hashes, CLI `show <id>` lookups and
 * ICS `UID`s. Only a URL-safe slug keeps every one of those surfaces able to
 * reach the row (the same invariant `CompanyProfile.id` carries, PR #38); a
 * catalog row whose id contains `/`, whitespace or control characters would
 * be listed but unreachable by id.
 */
export const GRANT_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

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

/**
 * Cheap fingerprint of the catalog files: name + mtime + size, no reads.
 * Used to reload the catalog when a host edits `data/grants/*.json` without
 * restarting the sidecar (T-045). Two writes inside the same filesystem mtime
 * tick can look identical; a restart or a further edit still converges.
 */
export function catalogSignature(dataDir?: string): string {
  const dir = path.join(dataDir ?? loadDataDir(), 'grants');
  const files = listGrantFiles(dataDir);
  const parts: string[] = [];
  for (const file of files) {
    try {
      const st = fs.statSync(path.join(dir, file));
      parts.push(`${file}:${st.mtimeMs}:${st.size}`);
    } catch (error) {
      // A file that disappears mid-scan is itself a change: fall back to name-only.
      parts.push(`${file}:?`);
    }
  }
  return parts.join('|');
}

/** Load and validate all grant entries from the catalog. */
export function loadGrants(dataDir?: string): Grant[] {
  const dir = path.join(dataDir ?? loadDataDir(), 'grants');
  const files = listGrantFiles(dataDir);
  const grants: Grant[] = [];
  const seenIds = new Map<string, string>();
  for (const file of files) {
    let raw: unknown;
    try {
      raw = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
    } catch (error) {
      throw new Error(`Invalid catalog file ${file}: ${(error as Error).message}`);
    }
    const entries: unknown[] = Array.isArray(raw)
      ? raw
      : isRecord(raw) && Array.isArray(raw.grants)
        ? raw.grants
        : (() => { throw new Error(`Invalid catalog file ${file}: root must be an array or an object with a grants array`); })();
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
const ISO_COUNTRY = /^[A-Z]{2}$/;

type UnknownRecord = Record<string, unknown>;

const isRecord = (x: unknown): x is UnknownRecord => !!x && typeof x === 'object' && !Array.isArray(x);
const isNonEmptyString = (x: unknown): x is string => typeof x === 'string' && x.trim().length > 0;
const isFiniteNumber = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const isLocalizedText = (x: unknown): boolean =>
  isRecord(x) && isNonEmptyString(x.sv) && isNonEmptyString(x.en);
const isCountryToken = (x: unknown): x is string =>
  isNonEmptyString(x) && (ISO_COUNTRY.test(x) || isSetName(x));

function isIsoCalendarDate(x: unknown): x is string {
  if (!isNonEmptyString(x) || !ISO_DATE.test(x)) return false;
  const parsed = new Date(`${x}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === x;
}

function isHttpUrl(x: unknown): x is string {
  if (!isNonEmptyString(x) || x !== x.trim()) return false;
  try {
    const parsed = new URL(x);
    return (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      isNonEmptyString(parsed.hostname) && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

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
  if (r.excludeApplicantCountry !== undefined) {
    if (typeof r.excludeApplicantCountry !== 'boolean') {
      at(path, 'excludeApplicantCountry must be boolean when present');
    }
    if (r.op !== 'countIn') at(path, 'excludeApplicantCountry is only valid for countIn');
  }
  if (['lt', 'lte', 'gt', 'gte', 'between'].includes(r.op as string)) {
    for (const operand of ['value', 'min', 'max'] as const) {
      if (r[operand] !== undefined && !isFiniteNumber(r[operand])) {
        at(path, `${r.op} ${operand} must be a finite number when present`);
      }
    }
  }

  switch (r.op) {
    case 'between':
      if (!isFiniteNumber(r.min) || !isFiniteNumber(r.max)) at(path, 'between requires numeric min and max');
      else if (r.min > r.max) at(path, 'between requires min <= max');
      break;
    case 'eq':
      if (!isFiniteNumber(r.value) && typeof r.value !== 'boolean' && !isNonEmptyString(r.value)) at(path, 'eq requires value (number, boolean or non-empty string)');
      if (r.currency !== undefined && !isFiniteNumber(r.value)) at(path, 'currency-tagged eq requires a numeric value');
      break;
    case 'lt':
    case 'lte':
    case 'gt':
    case 'gte':
      if (!isFiniteNumber(r.value) && !isFiniteNumber(r.min) && !isFiniteNumber(r.max)) at(path, `${r.op} requires numeric value (or min/max)`);
      break;
    case 'countIn':
    case 'includesAny':
      if (!Array.isArray(r.values) || r.values.length === 0 || !r.values.every(isCountryToken)) {
        at(path, `${r.op} requires values: ISO alpha-2 codes or defined set names`);
      }
      if (r.op === 'countIn' && (!isFiniteNumber(r.min) || !Number.isInteger(r.min) || r.min < 1)) {
        at(path, 'countIn requires integer min >= 1');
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
 * bestFor, watchFor, fitTags, phase, HTTP(S) url/sources≥1, semantic checkedOn date),
 * optional nested blocks/ranges and per-rule op/set/currency requirements.
 * Unknown or malformed data fails loudly — never silently (B-4 / P-6 / T-033).
 */
export function validateGrant(entry: unknown, sourceFile?: string): Grant {
  const g = (entry ?? {}) as Partial<Grant>;
  const problems: string[] = [];
  const at = (field: string, problem: string) => problems.push(`${field}: ${problem}`);

  if (!isNonEmptyString(g.id)) at('id', 'missing or empty');
  else if (!GRANT_ID_PATTERN.test(g.id)) at('id', 'must match /^[A-Za-z0-9_-]{1,128}$/');
  if (!isNonEmptyString(g.provider)) at('provider', 'missing or empty');
  if (!isLocalizedText(g.name)) at('name', 'must have sv and en');
  if (!isLocalizedText(g.summary)) at('summary', 'must have sv and en');
  if (!GRANT_TYPES.includes(g.type as GrantType)) at('type', `must be one of ${GRANT_TYPES.join('|')}, got ${JSON.stringify(g.type)}`);
  if (!Array.isArray(g.geography) || g.geography.length === 0 || !g.geography.every(isCountryToken)) {
    at('geography', 'must be a non-empty array of ISO alpha-2 codes or defined set names');
  }
  if (!isLocalizedText(g.bestFor)) at('bestFor', 'must have sv and en');
  if (!isLocalizedText(g.watchFor)) at('watchFor', 'must have sv and en');
  if (!Array.isArray(g.fitTags) || g.fitTags.length === 0 || !g.fitTags.every(isNonEmptyString)) at('fitTags', 'must be a non-empty array of strings');
  if (g.phase !== 1 && g.phase !== 2 && g.phase !== 3) at('phase', 'must be 1, 2 or 3');
  if (!isHttpUrl(g.url)) at('url', 'must be an absolute HTTP(S) URL without credentials');
  if (!Array.isArray(g.sources) || g.sources.length === 0 || !g.sources.every(isHttpUrl)) {
    at('sources', 'must contain at least one absolute HTTP(S) URL without credentials');
  }
  if (!isIsoCalendarDate(g.checkedOn)) at('checkedOn', 'must be a real ISO calendar date (YYYY-MM-DD)');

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

  // Optional blocks are untrusted JSON too: validate object shape before fields.
  if (g.amount !== undefined) {
    const amount = g.amount as unknown;
    if (!isRecord(amount)) {
      at('amount', 'must be an object');
    } else {
      if (!(CURRENCIES as readonly unknown[]).includes(amount.currency)) {
        at('amount.currency', `must be one of ${CURRENCIES.join('|')}`);
      }
      for (const bound of ['min', 'max'] as const) {
        if (amount[bound] !== undefined && (!isFiniteNumber(amount[bound]) || amount[bound] < 0)) {
          at(`amount.${bound}`, 'must be a finite non-negative number');
        }
      }
      if (isFiniteNumber(amount.min) && isFiniteNumber(amount.max) && amount.min > amount.max) {
        at('amount', 'min must be <= max');
      }
      if (amount.note !== undefined && !isLocalizedText(amount.note)) {
        at('amount.note', 'must have non-empty sv and en');
      }
    }
  }

  if (g.durationMonths !== undefined) {
    const duration = g.durationMonths as unknown;
    if (!isRecord(duration)) {
      at('durationMonths', 'must be an object');
    } else {
      if (duration.min === undefined && duration.max === undefined) {
        at('durationMonths', 'must define min or max');
      }
      for (const bound of ['min', 'max'] as const) {
        if (duration[bound] !== undefined && (!isFiniteNumber(duration[bound]) || duration[bound] <= 0)) {
          at(`durationMonths.${bound}`, 'must be a finite number > 0');
        }
      }
      if (isFiniteNumber(duration.min) && isFiniteNumber(duration.max) && duration.min > duration.max) {
        at('durationMonths', 'min must be <= max');
      }
    }
  }

  if (g.applicationWindow !== undefined) {
    const window = g.applicationWindow as unknown;
    if (!isRecord(window)) {
      at('applicationWindow', 'must be an object');
    } else {
      if (window.opens !== undefined && !isIsoCalendarDate(window.opens)) {
        at('applicationWindow.opens', 'must be a real ISO calendar date');
      }
      if (window.closes !== undefined && !isIsoCalendarDate(window.closes)) {
        at('applicationWindow.closes', 'must be a real ISO calendar date');
      }
      if (isIsoCalendarDate(window.opens) && isIsoCalendarDate(window.closes) && window.opens > window.closes) {
        at('applicationWindow', 'opens must be <= closes');
      }
      if (window.timeZone !== undefined && (!isNonEmptyString(window.timeZone) || !isValidTimeZone(window.timeZone))) {
        at('applicationWindow.timeZone', 'must be a valid IANA time-zone identifier');
      }
      if (window.note !== undefined && !isLocalizedText(window.note)) {
        at('applicationWindow.note', 'must have non-empty sv and en');
      }
    }
  }

  if (g.fundingRate !== undefined && (!isFiniteNumber(g.fundingRate) || g.fundingRate < 0 || g.fundingRate > 1)) {
    at('fundingRate', 'must be a finite number from 0 to 1');
  }
  if (g.recurring !== undefined && typeof g.recurring !== 'boolean') {
    at('recurring', 'must be boolean when present');
  }

  if (problems.length > 0) {
    throw new Error(`Invalid grant entry (${g.id ?? 'no id'}${sourceFile ? ` in ${sourceFile}` : ''}): ${problems.join('; ')}`);
  }
  return g as Grant;
}
