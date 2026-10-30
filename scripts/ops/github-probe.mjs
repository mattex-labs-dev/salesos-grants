#!/usr/bin/env node
/**
 * Classification of GitHub API outcomes.
 *
 * This exists because a bare 403 is not a diagnosis, and treating it as one has
 * already cost this repository a wrong blocker entry. `BL-003` recorded branch
 * protection as "not part of this plan". The actual responses are:
 *
 *   /branches/main/protection  → 403 "Resource not accessible by integration"
 *                                 the credential lacks the Administration permission.
 *                                 A human administrator can set this today.
 *   /rulesets                  → 403 "Upgrade to GitHub Pro or make this
 *                                 repository public" — that one IS the plan.
 *
 * Same status code, opposite remedies. Anything that reports "blocked" without
 * saying which of these it saw sends the next person to the wrong fix, so the
 * distinction is made once, here, and everything else consumes it.
 */

import { execFileSync } from 'node:child_process';

export const OK = 'ok';
export const PERMISSION = 'permission';
export const PLAN = 'plan';
export const ABSENT = 'absent';
export const ERROR = 'error';

/**
 * Turn a failed API call into a cause. Input is whatever the caller captured: an
 * HTTP body, a stderr string, or both concatenated.
 */
export function classifyFailure(text) {
  const haystack = String(text ?? '').toLowerCase();
  if (!haystack.trim()) return { kind: ERROR, cause: 'no response captured' };
  if (haystack.includes('upgrade to github pro') || haystack.includes('enable this feature')) {
    return {
      kind: PLAN,
      cause: 'requires a paid plan for private repositories (or a public repository)',
    };
  }
  if (haystack.includes('resource not accessible by integration')) {
    return {
      kind: PERMISSION,
      cause: 'the credential lacks this permission; a human administrator can grant or apply it',
    };
  }
  if (haystack.includes('not found') || haystack.includes('404')) {
    return { kind: ABSENT, cause: 'the resource does not exist yet' };
  }
  if (haystack.includes('bad credentials') || haystack.includes('401')) {
    return { kind: PERMISSION, cause: 'credentials rejected' };
  }
  return { kind: ERROR, cause: 'unrecognised failure' };
}

/**
 * Probe one endpoint. `run` is injected so this is testable without a network and
 * so the caller controls whether anything is executed at all.
 *
 * Returns { kind, cause, body } — never throws. A probe that throws would be a
 * pass-shaped hole in the caller's report.
 */
export function probeApi(endpoint, run) {
  try {
    const result = run(endpoint);
    return { kind: OK, cause: null, body: result };
  } catch (error) {
    const text = `${error?.stderr ?? ''}${error?.stdout ?? ''}${error?.message ?? ''}`;
    const classified = classifyFailure(text);
    return { kind: classified.kind, cause: classified.cause, body: null, raw: text.trim().split('\n')[0] };
  }
}

/** Default runner: `gh api`, returning parsed JSON. */
export function ghRunner(endpoint) {
  const out = execFileSync('gh', ['api', endpoint], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  return JSON.parse(out);
}

export const ALL_KINDS = [OK, PERMISSION, PLAN, ABSENT, ERROR];
