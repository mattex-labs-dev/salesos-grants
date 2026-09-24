import { ApplicationRecord, Grant, ScoreWeights } from '../types';

/**
 * Learn score modifiers from pipeline outcomes.
 * Awarded grants (and their fit-tags) get a modest boost; rejected get a penalty.
 * Caps keep the base rule engine in charge.
 */
export function learnWeights(apps: ApplicationRecord[], grants: Grant[]): ScoreWeights {
  const grantBoost: Record<string, number> = {};
  const tagBoost: Record<string, number> = {};
  const byId = new Map(grants.map((g) => [g.id, g]));

  for (const a of apps) {
    const g = byId.get(a.grantId);
    if (a.status === 'awarded') {
      grantBoost[a.grantId] = (grantBoost[a.grantId] ?? 0) + 8;
      for (const tag of g?.fitTags ?? []) {
        const k = tag.toLowerCase();
        tagBoost[k] = (tagBoost[k] ?? 0) + 2;
      }
    } else if (a.status === 'rejected') {
      grantBoost[a.grantId] = (grantBoost[a.grantId] ?? 0) - 5;
      for (const tag of g?.fitTags ?? []) {
        const k = tag.toLowerCase();
        tagBoost[k] = (tagBoost[k] ?? 0) - 1;
      }
    }
  }

  for (const k of Object.keys(grantBoost)) {
    grantBoost[k] = Math.max(-15, Math.min(15, grantBoost[k]));
  }
  for (const k of Object.keys(tagBoost)) {
    tagBoost[k] = Math.max(-8, Math.min(8, tagBoost[k]));
  }
  return { grantBoost, tagBoost };
}

/** Learn only from outcomes owned by one company in the local runtime. */
export function learnWeightsForCompany(
  apps: ApplicationRecord[],
  companyId: string,
  grants: Grant[],
): ScoreWeights {
  return learnWeights(apps.filter((application) => application.companyId === companyId), grants);
}

export function emptyWeights(): ScoreWeights {
  return { grantBoost: {}, tagBoost: {} };
}
