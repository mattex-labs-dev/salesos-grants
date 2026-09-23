import { AidHeadroom, ApplicationRecord, CompanyProfile, LocalizedText } from '../types';

/** Approximate SEK per EUR for de minimis conversion (documented, not a live FX feed). */
export const SEK_PER_EUR = 11;

/** EU de minimis ceiling (Regulation 2023/2831): €300,000 over 3 years. */
export const EU_DE_MINIMIS_EUR = 300_000;

/** Typical Swedish regional-check de minimis ceiling used in this catalog. */
export const SE_DE_MINIMIS_SEK = 2_000_000;

const COUNTS: ApplicationRecord['status'][] = ['submitted', 'awarded'];

export function pipelineAidSEK(apps: ApplicationRecord[], companyId: string, fallbackRequested?: number): number {
  return apps
    .filter((a) => a.companyId === companyId && COUNTS.includes(a.status))
    .reduce((sum, a) => sum + (a.requestedSEK ?? fallbackRequested ?? 0), 0);
}

/** Remaining de minimis headroom for a company, combining declared aid and pipeline. */
export function aidHeadroom(company: CompanyProfile, apps: ApplicationRecord[]): AidHeadroom {
  const declaredSEK = company.stateAidLast3Years ?? 0;
  const pipelineSEK = pipelineAidSEK(apps, company.id, company.budget?.requestedSEK);
  const usedSEK = declaredSEK + pipelineSEK;
  const capSEK = SE_DE_MINIMIS_SEK;
  const remainingSEK = capSEK - usedSEK;
  const capEUR = EU_DE_MINIMIS_EUR;
  const usedEUR = usedSEK / SEK_PER_EUR;
  const remainingEUR = capEUR - usedEUR;
  const warning = remainingSEK < 0 || remainingEUR < 0;
  const note: LocalizedText = warning
    ? {
        sv: `De minimis kan vara förbrukat: ${usedSEK.toLocaleString('sv-SE')} kr använt av ${capSEK.toLocaleString('sv-SE')} kr (SE) / €${capEUR.toLocaleString('sv-SE')} (EU).`,
        en: `De minimis may be exhausted: SEK ${usedSEK.toLocaleString('en-GB')} used of ${capSEK.toLocaleString('en-GB')} (SE) / €${capEUR.toLocaleString('en-GB')} (EU).`,
      }
    : {
        sv: `Kvarvarande utrymme ca ${remainingSEK.toLocaleString('sv-SE')} kr mot SE-taket 2 Mkr, eller ca €${Math.round(remainingEUR).toLocaleString('sv-SE')} mot EU-taket.`,
        en: `Headroom about SEK ${remainingSEK.toLocaleString('en-GB')} vs the SEK 2M cap, or about €${Math.round(remainingEUR).toLocaleString('en-GB')} vs the EU cap.`,
      };
  return {
    companyId: company.id,
    declaredSEK,
    pipelineSEK,
    usedSEK,
    capSEK,
    remainingSEK,
    capEUR,
    remainingEUR,
    sekPerEur: SEK_PER_EUR,
    warning,
    note,
  };
}
