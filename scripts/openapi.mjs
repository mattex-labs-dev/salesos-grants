#!/usr/bin/env node
/**
 * Generate `docs/openapi.json` from the route table in `src/api/routes.ts`.
 *
 * The document is built by `buildOpenApiSpec()` in `src/api/openapi.ts` — the
 * same implementation the server uses to answer `GET /v1/openapi.json`, so the
 * committed file and the live endpoint can never disagree. Nothing here is
 * hand-maintained: the spec is a projection of the table, and `--check` fails
 * when the committed file no longer matches it, so a route change cannot be
 * merged with a stale document.
 *
 *   node scripts/openapi.mjs            # write docs/openapi.json
 *   node scripts/openapi.mjs --check    # exit 1 if the committed file differs
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUTPUT = path.join(ROOT, 'docs', 'openapi.json');

const compiled = path.join(ROOT, 'lib', 'api', 'openapi.js');
if (!fs.existsSync(compiled)) {
  console.error('openapi: lib/api/openapi.js is missing — run `npm run build` first');
  process.exit(1);
}

const { buildOpenApiSpec } = await import(new URL('../lib/api/openapi.js', import.meta.url));

const spec = buildOpenApiSpec();
const serialised = `${JSON.stringify(spec, null, 2)}\n`;
const check = process.argv.includes('--check');
const existing = fs.existsSync(OUTPUT) ? fs.readFileSync(OUTPUT, 'utf8') : null;

if (check) {
  if (existing === serialised) {
    console.log(`openapi: docs/openapi.json is in sync (${Object.keys(spec.paths).length} paths)`);
    process.exit(0);
  }
  console.error('openapi: docs/openapi.json is stale — run `npm run openapi`');
  process.exit(1);
}

fs.writeFileSync(OUTPUT, serialised);
console.log(`openapi: wrote docs/openapi.json (${Object.keys(spec.paths).length} paths)`);
