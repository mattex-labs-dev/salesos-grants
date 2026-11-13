import { CURRENCIES, CompanyProfile, LocalizedText } from './types';

/**
 * Shape validation for `CompanyProfile` payloads (T-040).
 *
 * The engine treats a mistyped profile value as `unknown`, never as a pass —
 * that fail-closed behaviour is deliberate and stays. But persisting a profile
 * where `employees` is the string "8" or `partnersCountries` is a bare string
 * silently degrades every future match to `needs-review`, and nothing tells the
 * sender. Validating at the boundary turns silent degradation into a 400.
 *
 * Unknown fields are passed through untouched: the catalog, not the profile,
 * decides which fields matter.
 */

function fail(problem: string): never {
  throw Object.assign(new Error(`invalid company profile: ${problem}`), { status: 400 });
}

const NUMBER_FIELDS = [
  'employees',
  'revenue',
  'balanceTotal',
  'foundedYear',
  'stateAidLast3Years',
  'trlEstimate',
  'consortiumSize',
] as const;

const BOOLEAN_FIELDS = ['distributedProfits', 'hasPrototype'] as const;

const STRING_ARRAY_FIELDS = ['markets', 'partnersCountries', 'projectTags'] as const;

const LOCALIZED_FIELDS = ['projectSummary', 'problemStatement', 'innovation', 'euBenefit'] as const;
const LOCALIZED_ARRAY_FIELDS = ['proofPoints', 'kpis'] as const;

const BUDGET_NUMBER_FIELDS = ['totalSEK', 'requestedSEK', 'ownContributionSEK'] as const;

const LOCAL_FINANCIAL_NUMBER_FIELDS = ['revenue', 'balanceTotal', 'stateAidLast3Years'] as const;
const LOCAL_BUDGET_NUMBER_FIELDS = ['total', 'requested', 'ownContribution'] as const;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function checkNumber(value: unknown, path: string): void {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    fail(`${path} must be a finite number`);
  }
}

function checkNonNegativeNumber(value: unknown, path: string): void {
  checkNumber(value, path);
  if ((value as number) < 0) fail(`${path} must be non-negative`);
}

function checkInteger(value: unknown, path: string): void {
  checkNumber(value, path);
  if (!Number.isInteger(value)) fail(`${path} must be an integer`);
}

function checkBoolean(value: unknown, path: string): void {
  if (typeof value !== 'boolean') fail(`${path} must be a boolean`);
}

function checkStringArray(value: unknown, path: string): void {
  if (!Array.isArray(value)) fail(`${path} must be an array of strings`);
  value.forEach((item, index) => {
    if (typeof item !== 'string') fail(`${path}[${index}] must be a string`);
  });
}

function checkLocalized(value: unknown, path: string): void {
  if (!isPlainObject(value)) fail(`${path} must be an object with sv and en`);
  const text = value as Partial<LocalizedText>;
  if (typeof text.sv !== 'string' || typeof text.en !== 'string') {
    fail(`${path} must have string sv and en`);
  }
}

function checkLocalizedArray(value: unknown, path: string): void {
  if (!Array.isArray(value)) fail(`${path} must be an array of localized text`);
  value.forEach((item, index) => checkLocalized(item, `${path}[${index}]`));
}

export const COMPANY_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

function checkBudget(value: unknown, path: string, fields: readonly string[]): void {
  if (!isPlainObject(value)) fail(`${path} must be an object`);
  for (const field of fields) {
    if (value[field] !== undefined && value[field] !== null) checkNonNegativeNumber(value[field], `${path}.${field}`);
  }
}

function checkPartners(value: unknown, path: string): void {
  if (!Array.isArray(value)) fail(`${path} must be an array`);
  value.forEach((item, index) => {
    if (!isPlainObject(item)) fail(`${path}[${index}] must be an object`);
    if (typeof item.name !== 'string' || item.name === '') fail(`${path}[${index}].name must be a non-empty string`);
    if (typeof item.country !== 'string' || item.country === '') fail(`${path}[${index}].country must be a non-empty string`);
    if (item.role !== undefined) checkLocalized(item.role, `${path}[${index}].role`);
  });
}

function checkLocalFinancials(value: unknown): void {
  if (!isPlainObject(value)) fail('localFinancials must be an object');
  if (typeof value.currency !== 'string' || !(CURRENCIES as readonly string[]).includes(value.currency)) {
    fail(`localFinancials.currency must be one of ${CURRENCIES.join('|')}`);
  }
  for (const field of LOCAL_FINANCIAL_NUMBER_FIELDS) {
    if (value[field] !== undefined && value[field] !== null) checkNonNegativeNumber(value[field], `localFinancials.${field}`);
  }
  if (value.budget !== undefined && value.budget !== null) {
    checkBudget(value.budget, 'localFinancials.budget', LOCAL_BUDGET_NUMBER_FIELDS);
  }
}

function stripNullSubrecord(record: Record<string, unknown>): Record<string, unknown> | undefined {
  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(record)) {
    if (val === null || val === undefined) continue;
    out[key] = val;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

/**
 * Remove optional keys explicitly cleared with `null` so persistence and the
 * eligibility engine see absent (`undefined`) values rather than `null`.
 */
export function stripNullProfileFields(company: CompanyProfile): CompanyProfile {
  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(company as unknown as Record<string, unknown>)) {
    if (val === null || val === undefined) continue;
    if (key === 'budget' && isPlainObject(val)) {
      const cleanedBudget = stripNullSubrecord(val);
      if (cleanedBudget !== undefined) out.budget = cleanedBudget;
      continue;
    }
    if (key === 'localFinancials' && isPlainObject(val)) {
      const cleanedLocal: Record<string, unknown> = {};
      for (const [lfKey, lfVal] of Object.entries(val)) {
        if (lfVal === null || lfVal === undefined) continue;
        if (lfKey === 'budget' && isPlainObject(lfVal)) {
          const cleanedLfBudget = stripNullSubrecord(lfVal);
          if (cleanedLfBudget !== undefined) cleanedLocal.budget = cleanedLfBudget;
          continue;
        }
        cleanedLocal[lfKey] = lfVal;
      }
      out.localFinancials = cleanedLocal;
      continue;
    }
    out[key] = val;
  }
  return out as unknown as CompanyProfile;
}

/**
 * Require the identity fields every boundary needs — `id`, `name`, `country` —
 * and validate the rest of the shape.
 *
 * Both boundaries use this one rule: the HTTP API (`/v1/match`, `/v1/companies`)
 * and the stateless host adapter (T-051). A host that maps CRM fields onto
 * `CompanyProfile` must not be able to hand the engine a profile the module
 * would otherwise accept and silently degrade, and two copies of the rule could
 * drift apart.
 */
export function requireProfileIdentity(input: unknown): CompanyProfile {
  if (!isPlainObject(input)) {
    throw Object.assign(
      new Error('company profile must be an object with id, name and country'),
      { status: 400 },
    );
  }
  const c = input as unknown as CompanyProfile;
  if (
    typeof c.id !== 'string' || c.id.trim() === '' ||
    typeof c.name !== 'string' || c.name.trim() === '' ||
    typeof c.country !== 'string' || c.country.trim() === ''
  ) {
    throw Object.assign(
      new Error('company profile requires non-empty string id, name and country'),
      { status: 400 },
    );
  }
  if (!COMPANY_ID_PATTERN.test(c.id)) {
    throw Object.assign(
      new Error('company profile id must match /^[A-Za-z0-9_-]{1,128}$/'),
      { status: 400 },
    );
  }
  if (!/^[A-Z]{2}$/.test(c.country)) {
    throw Object.assign(
      new Error('company profile country must be an uppercase ISO alpha-2 code'),
      { status: 400 },
    );
  }
  validateProfileShape(c);
  return stripNullProfileFields(c);
}

/**
 * Validate the parts of a profile the engine reads. `null` is treated as
 * "cleared" for optional fields so a client can blank a value explicitly.
 */
export function validateProfileShape(input: CompanyProfile): void {
  for (const field of NUMBER_FIELDS) {
    if (input[field] === undefined || input[field] === null) continue;
    if (['employees', 'foundedYear', 'consortiumSize'].includes(field)) checkInteger(input[field], field);
    else checkNonNegativeNumber(input[field], field);
    if (field === 'trlEstimate' && ((input[field] as number) < 1 || (input[field] as number) > 9)) {
      fail('trlEstimate must be between 1 and 9');
    }
  }
  for (const field of BOOLEAN_FIELDS) {
    if (input[field] !== undefined && input[field] !== null) checkBoolean(input[field], field);
  }
  for (const field of STRING_ARRAY_FIELDS) {
    if (input[field] !== undefined && input[field] !== null) checkStringArray(input[field], field);
  }
  for (const field of LOCALIZED_ARRAY_FIELDS) {
    if (input[field] !== undefined && input[field] !== null) checkLocalizedArray(input[field], field);
  }
  for (const field of LOCALIZED_FIELDS) {
    if (input[field] !== undefined && input[field] !== null) checkLocalized(input[field], field);
  }
  if (input.region !== undefined && input.region !== null && typeof input.region !== 'string') {
    fail('region must be a string');
  }
  if (input.country !== undefined && input.country !== null && typeof input.country !== 'string') {
    fail('country must be a string');
  }
  if (input.name !== undefined && input.name !== null && typeof input.name !== 'string') {
    fail('name must be a string');
  }
  if (input.partners !== undefined && input.partners !== null) checkPartners(input.partners, 'partners');
  if (input.budget !== undefined && input.budget !== null) checkBudget(input.budget, 'budget', BUDGET_NUMBER_FIELDS);
  if (input.localFinancials !== undefined && input.localFinancials !== null) checkLocalFinancials(input.localFinancials);
}
