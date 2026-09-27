/**
 * Hot-reloadable catalog source (T-045), extracted from `server.ts` (CODE-001).
 *
 * The rule it encodes is the important part: an edit to `data/grants/*.json`
 * must never take the running service down. A change is detected from a cheap
 * signature (name + mtime + size), a reload that fails validation keeps the
 * last good catalog and only degrades the reported state, and the failing
 * signature is consumed so removing the bad file recovers instead of sticking
 * on an already-seen fingerprint.
 */
import { Grant } from '../types';
import { catalogSignature, loadGrants } from '../catalog';
import { buildLogLine, logLine } from './http';

export type CatalogState = 'ok' | 'error';

export interface CatalogSource {
  /** The newest catalog that passed validation. */
  grants(): Grant[];
  /** `error` means the newest files failed validation and the last good catalog is still served. */
  state(): CatalogState;
  /** Check for changes; a no-op before the refresh interval has elapsed, or when it is 0. */
  refresh(): void;
}

export function createCatalogSource(refreshIntervalMs: number): CatalogSource {
  let grants = loadGrants();
  let loadedSignature = catalogSignature();
  let state: CatalogState = 'ok';
  let lastError = '';
  let lastCheck = Date.now();

  function refresh(): void {
    if (refreshIntervalMs === 0) return;
    const now = Date.now();
    if (now - lastCheck < refreshIntervalMs) return;
    lastCheck = now;
    let signature: string;
    try {
      signature = catalogSignature();
    } catch {
      return; // Unreadable right now (e.g. the directory is being replaced); retry later.
    }
    if (signature === loadedSignature) return;
    try {
      grants = loadGrants();
      loadedSignature = signature;
      state = 'ok';
      lastError = '';
    } catch (err) {
      // Consume this signature either way: otherwise removing the bad file would
      // restore an already-seen signature and the error would stick forever.
      loadedSignature = signature;
      state = 'error';
      const message = (err as Error).message;
      if (message !== lastError) {
        lastError = message;
        logLine(buildLogLine({
          level: 'error',
          method: 'RELOAD',
          path: 'catalog',
          status: 500,
          durationMs: 0,
          message,
        }));
      }
    }
  }

  return {
    grants: () => grants,
    state: () => state,
    refresh,
  };
}
