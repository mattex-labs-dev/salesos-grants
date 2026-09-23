/**
 * Named country sets — the single definition point for geography and
 * set-membership rules (T-006 binding spec; validator whitelists these tokens).
 *
 * Lists are data: they follow the data-change protocol (docs/… §4). Each set
 * records its source; refresh together with the referencing grants' `checkedOn`.
 */

/** EU-27 member states. Source: european-union.europa.eu country profiles. */
const EU = [
  'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR',
  'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL',
  'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE',
] as const;

/** EEA = EU-27 + IS, LI, NO. Source: efta.int/eea. */
const EEA = [...EU, 'IS', 'LI', 'NO'] as const;

/**
 * Interreg Öresund-Kattegat-Skagerrak programme geography.
 * Source: interreg-oks.eu, ansökningsomgång 2026:2 (HD-005 row 2, confirmed 2026-09-05).
 */
const INTERREG_OKS = ['SE', 'DK', 'NO'] as const;

/**
 * Eureka Eurostars participating countries (37).
 * Source: eurekanetwork.org — Eurostars Call 11 country/funding-bodies list
 * (fetched 2026-09-05; SE/DK/NO/PL/LT/LV pins from HD-005 row 3a confirmed).
 */
const EUROSTARS = [
  'AT', 'BE', 'BG', 'CA', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI',
  'FR', 'DE', 'GR', 'HU', 'IS', 'IE', 'IL', 'IT', 'LV', 'LT',
  'LU', 'MT', 'NL', 'NO', 'PL', 'PT', 'RO', 'SG', 'SK', 'SI',
  'ZA', 'KR', 'ES', 'SE', 'CH', 'TR', 'GB',
] as const;

/**
 * Horizon Europe associated countries (2026; incl. Pillar-II-only: CA, NZ, KR, JP).
 * Source: List of Participating Countries in Horizon Europe (Funding & Tenders
 * Portal), cross-checked 2026-09-05. Egypt acceded 2025; Japan signed 2026-07-30.
 */
const HE_ASSOCIATED = [
  'AL', 'AM', 'BA', 'CA', 'EG', 'FO', 'GE', 'IS', 'IL', 'JP',
  'XK', 'MD', 'ME', 'NO', 'NZ', 'MK', 'RS', 'KR', 'CH', 'TN',
  'TR', 'UA', 'GB',
] as const;

export const COUNTRY_SETS = {
  EU,
  EEA,
  INTERREG_OKS,
  EUROSTARS,
  HE_ASSOCIATED,
  /** ANY = "any country code present" (e.g. partner-in-any-other-country rules). */
  ANY: [] as readonly string[],
} as const;

export type CountrySetName = keyof typeof COUNTRY_SETS;

/** Is `token` a defined set name? Otherwise it is treated as an ISO country code. */
export function isSetName(token: string): token is CountrySetName {
  return Object.prototype.hasOwnProperty.call(COUNTRY_SETS, token);
}

/**
 * Expand a list of tokens (ISO codes and/or set names) into concrete country codes.
 * 'ANY' is (re)moved here and must be special-cased by the caller (see match.ts).
 */
export function expandCountries(tokens: readonly string[]): string[] {
  const out = new Set<string>();
  for (const token of tokens) {
    if (token === 'ANY') continue;
    if (isSetName(token)) {
      for (const c of COUNTRY_SETS[token]) out.add(c);
    } else {
      out.add(token);
    }
  }
  return [...out];
}

/** Does a scope (grant.geography tokens) cover this ISO country code? */
export function coversCountry(scope: readonly string[], country: string): boolean {
  if (scope.includes('ANY')) return true;
  return new Set(expandCountries(scope)).has(country);
}
