#!/usr/bin/env node
/**
 * Staging smoke — the producer of the `STAGING_SMOKE_PASS` marker that
 * `npm run blockers` requires for `BL-020` / release gate R8.
 *
 * It exists because the evidence contract named a marker that nothing produced:
 * "staging validated on HEL1" was a sentence, and a marker nobody can generate is
 * just a nicer sentence. This probes the HTTP surface the way a deploy check would
 * and exits non-zero on anything unexpected.
 *
 * The checks are the ones a staging validation actually needs:
 *
 *   - the process answers on the liveness, readiness and aggregate health probes
 *   - `/v1/contract` resolves, i.e. the API surface is the one this repo describes
 *   - `/v1/*` refuses a request with no key and with a wrong key (fail closed)
 *   - the security headers are present and the origin is not wildcarded
 *   - a 404 is still a well-formed, header-carrying response
 *
 * It deliberately does NOT assert business data: staging runs on synthetic data and
 * a smoke that depends on rows is a smoke that fails for the wrong reason.
 *
 * Usage:
 *   node scripts/ops/staging-smoke.mjs --base-url http://127.0.0.1:8080 [--api-key KEY]
 *     [--expect-origin https://grants.salesos.se] [--timeout-ms 5000] [--json]
 *
 * Exit codes: 0 = STAGING_SMOKE_PASS; 1 = a check failed; 2 = usage error.
 */
import http from 'node:http';
import https from 'node:https';
import { randomBytes } from 'node:crypto';

export const PASS_MARKER = 'STAGING_SMOKE_PASS';

function usage(message) {
  const error = new Error(message);
  error.isUsage = true;
  return error;
}

export function parseArgs(argv) {
  const options = { baseUrl: undefined, apiKey: undefined, expectOrigin: undefined, timeoutMs: 5000, json: false };
  const take = (flag, i) => {
    const value = argv[i];
    if (value === undefined || value.startsWith('--')) throw usage(`${flag} requires a value`);
    return value;
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--base-url') options.baseUrl = take(arg, ++i);
    else if (arg === '--api-key') options.apiKey = take(arg, ++i);
    else if (arg === '--expect-origin') options.expectOrigin = take(arg, ++i);
    else if (arg === '--timeout-ms') options.timeoutMs = Number(take(arg, ++i));
    else if (arg === '--json') options.json = true;
    else if (arg === '--help' || arg === '-h') options.help = true;
    else throw usage(`unknown option ${arg}`);
  }
  if (options.help) return options;
  if (!options.baseUrl) throw usage('--base-url is required');
  if (!/^https?:\/\//.test(options.baseUrl)) throw usage('--base-url must start with http:// or https://');
  if (!Number.isFinite(options.timeoutMs) || options.timeoutMs <= 0) throw usage('--timeout-ms must be positive');
  return options;
}

/** One request, no retries. A smoke that retries hides the flakiness it should report. */
export function request(url, { headers = {}, timeoutMs = 5000 } = {}) {
  const lib = url.startsWith('https:') ? https : http;
  return new Promise((resolve, reject) => {
    const req = lib.request(
      url,
      { method: 'GET', headers, timeout: timeoutMs },
      (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () =>
          resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString('utf8') }),
        );
      },
    );
    req.on('timeout', () => req.destroy(new Error(`timed out after ${timeoutMs} ms`)));
    req.on('error', reject);
    req.end();
  });
}

/**
 * The checks, as data rather than a wall of ifs, so the report can name the one that
 * failed instead of printing a stack trace.
 */
export function checks(options, doRequest = request) {
  const base = options.baseUrl.replace(/\/$/, '');
  const keyed = options.apiKey ? { 'x-api-key': options.apiKey } : {};
  return [
    {
      id: 'S-01',
      title: 'liveness answers 200',
      run: async () => {
        const res = await doRequest(`${base}/health/live`, { timeoutMs: options.timeoutMs });
        return { ok: res.status === 200, detail: `status ${res.status}` };
      },
    },
    {
      id: 'S-02',
      title: 'readiness answers 200',
      run: async () => {
        const res = await doRequest(`${base}/health/ready`, { timeoutMs: options.timeoutMs });
        return { ok: res.status === 200, detail: `status ${res.status}` };
      },
    },
    {
      id: 'S-03',
      title: 'aggregate health answers 200 with JSON',
      run: async () => {
        const res = await doRequest(`${base}/health`, { timeoutMs: options.timeoutMs });
        let parsed = null;
        try {
          parsed = JSON.parse(res.body);
        } catch {
          /* reported below */
        }
        return {
          ok: res.status === 200 && parsed !== null,
          detail: parsed === null ? `status ${res.status}, body was not JSON` : `status ${res.status}`,
        };
      },
    },
    {
      id: 'S-04',
      title: '/v1/contract resolves with the authenticated key',
      run: async () => {
        const res = await doRequest(`${base}/v1/contract`, { headers: keyed, timeoutMs: options.timeoutMs });
        // With no key configured the route is open; with one it must be 200 when
        // presented. A 401 here means the key is wrong, which is a real finding.
        return { ok: res.status === 200, detail: `status ${res.status}` };
      },
    },
    {
      id: 'S-05',
      title: '/v1/companies refuses an unauthenticated request',
      run: async () => {
        const res = await doRequest(`${base}/v1/companies`, { timeoutMs: options.timeoutMs });
        return {
          ok: res.status === 401 || res.status === 403,
          detail: `status ${res.status} (expected 401/403 — fail closed)`,
        };
      },
    },
    {
      id: 'S-06',
      title: '/v1/companies refuses a wrong key',
      run: async () => {
        // Generated, not written out: a credential-shaped literal in the source is
        // what the repository's own lint exists to catch, and it was right to.
        const wrongKey = randomBytes(32).toString('base64url');
        const res = await doRequest(`${base}/v1/companies`, {
          headers: { 'x-api-key': wrongKey },
          timeoutMs: options.timeoutMs,
        });
        return { ok: res.status === 401 || res.status === 403, detail: `status ${res.status}` };
      },
    },
    {
      id: 'S-07',
      title: 'security headers are present',
      run: async () => {
        const res = await doRequest(`${base}/health/live`, { timeoutMs: options.timeoutMs });
        const h = res.headers;
        const missing = [];
        if (!h['content-security-policy']) missing.push('content-security-policy');
        if (!h['x-content-type-options']) missing.push('x-content-type-options');
        if (!h['referrer-policy']) missing.push('referrer-policy');
        if (!h['x-frame-options'] && !h['content-security-policy']?.includes('frame-ancestors')) {
          missing.push('frame-ancestors');
        }
        return { ok: missing.length === 0, detail: missing.length ? `missing: ${missing.join(', ')}` : 'all present' };
      },
    },
    {
      id: 'S-08',
      title: 'CORS origin is not a wildcard',
      run: async () => {
        const res = await doRequest(`${base}/health/live`, { timeoutMs: options.timeoutMs });
        const origin = res.headers['access-control-allow-origin'];
        if (origin === '*') return { ok: false, detail: 'access-control-allow-origin is *' };
        if (options.expectOrigin && origin !== options.expectOrigin) {
          return { ok: false, detail: `origin ${origin ?? '(absent)'}, expected ${options.expectOrigin}` };
        }
        return { ok: true, detail: `origin ${origin ?? '(absent)'}` };
      },
    },
    {
      id: 'S-09',
      title: 'an unknown route 404s with the usual headers',
      run: async () => {
        const res = await doRequest(`${base}/definitely-not-a-route`, { timeoutMs: options.timeoutMs });
        return {
          ok: res.status === 404 && Boolean(res.headers['content-security-policy']),
          detail: `status ${res.status}`,
        };
      },
    },
  ];
}

export async function runSmoke(options, doRequest = request) {
  const results = [];
  for (const check of checks(options, doRequest)) {
    try {
      const outcome = await check.run();
      results.push({ id: check.id, title: check.title, ok: outcome.ok, detail: outcome.detail });
    } catch (error) {
      results.push({ id: check.id, title: check.title, ok: false, detail: `request failed: ${error.message}` });
    }
  }
  const failed = results.filter((r) => !r.ok);
  return { results, ok: failed.length === 0, failed: failed.length };
}

async function main() {
  let options;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`STAGING_SMOKE_USAGE: ${error.message}\n`);
    return 2;
  }
  if (options.help) {
    process.stdout.write('usage: staging-smoke.mjs --base-url URL [--api-key KEY] [--expect-origin ORIGIN] [--json]\n');
    return 0;
  }

  const report = await runSmoke(options);

  if (options.json) {
    process.stdout.write(`${JSON.stringify({ baseUrl: options.baseUrl, ...report }, null, 2)}\n`);
  } else {
    for (const result of report.results) {
      process.stdout.write(`${result.ok ? 'PASS' : 'FAIL'} ${result.id} ${result.title} — ${result.detail}\n`);
    }
  }

  if (!report.ok) {
    for (const result of report.results.filter((r) => !r.ok)) {
      process.stderr.write(`STAGING_SMOKE_FAIL ${result.id} ${result.title}: ${result.detail}\n`);
    }
    return 1;
  }

  // The marker `npm run blockers` looks for, with the facts it checked. Emitted only
  // after every check passed — a marker printed on a partial run is a lie with a
  // version number on it.
  process.stdout.write(
    `${PASS_MARKER} {"baseUrl":"${options.baseUrl}","checks":${report.results.length},"at":"${new Date().toISOString()}"}\n`,
  );
  return 0;
}

const invokedDirectly = process.argv[1] && process.argv[1].endsWith('staging-smoke.mjs');
if (invokedDirectly) {
  main()
    .then((code) => {
      process.exitCode = code;
    })
    .catch((error) => {
      process.stderr.write(`STAGING_SMOKE_FAIL internal: ${error.message}\n`);
      process.exitCode = 1;
    });
}
