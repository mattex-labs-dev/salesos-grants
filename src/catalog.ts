import * as fs from 'fs';
import * as path from 'path';
import { Grant } from './types';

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
  for (const file of files) {
    const raw = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
    const entries: unknown[] = Array.isArray(raw) ? raw : raw.grants ?? [];
    for (const entry of entries) {
      grants.push(validateGrant(entry));
    }
  }
  return grants;
}

export function getGrant(grants: Grant[], id: string): Grant | undefined {
  return grants.find((g) => g.id === id);
}

/** Minimal structural validation so bad data fails loudly, not silently. */
export function validateGrant(entry: unknown): Grant {
  const g = entry as Grant;
  const problems: string[] = [];
  if (!g.id) problems.push('missing id');
  if (!g.name || !g.name.sv || !g.name.en) problems.push('name must have sv and en');
  if (!g.summary || !g.summary.sv || !g.summary.en) problems.push('summary must have sv and en');
  if (!Array.isArray(g.eligibility)) problems.push('eligibility must be an array');
  if (!g.url) problems.push('missing url');
  if (problems.length > 0) {
    throw new Error(`Invalid grant entry (${g.id ?? 'no id'}): ${problems.join(', ')}`);
  }
  return g;
}
