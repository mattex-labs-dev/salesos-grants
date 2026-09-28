#!/usr/bin/env node
/**
 * Generate `docs/openapi.json` from the route table in `src/api/routes.ts`.
 *
 * Nothing here is hand-maintained: the spec is a projection of the table, and
 * `--check` fails when the committed file no longer matches it, so a route
 * change cannot be merged with a stale document.
 *
 *   node scripts/openapi.mjs            # write docs/openapi.json
 *   node scripts/openapi.mjs --check    # exit 1 if the committed file differs
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUTPUT = path.join(ROOT, 'docs', 'openapi.json');
const require = createRequire(import.meta.url);

const compiled = path.join(ROOT, 'lib', 'api', 'routes.js');
if (!fs.existsSync(compiled)) {
  console.error('openapi: lib/api/routes.js is missing — run `npm run build` first');
  process.exit(1);
}

const { ROUTES, COMMON_RESPONSES } = await import(new URL('../lib/api/routes.js', import.meta.url));
const pkg = require(path.join(ROOT, 'package.json'));

const ERROR_SCHEMA = { $ref: '#/components/schemas/Error' };

/** Responses are JSON unless the route says otherwise; 4xx/5xx are the error shape. */
function responseObject(response) {
  const contentType = response.contentType ?? 'application/json';
  const schema = response.status >= 400
    ? ERROR_SCHEMA
    : contentType === 'application/json'
      ? {}
      : { type: 'string' };
  return { description: response.description, content: { [contentType]: { schema } } };
}

function operation(route) {
  const responses = {};
  for (const response of [...route.responses, ...COMMON_RESPONSES]) {
    // A route that documents its own 400/403/404 wins over the generic text.
    responses[String(response.status)] ??= responseObject(response);
  }
  const op = {
    operationId: route.operationId,
    tags: [route.tag],
    summary: route.summary,
    responses,
  };
  if (route.description) op.description = route.description;
  if (route.params?.length) {
    op.parameters = route.params.map((param) => ({
      name: param.name,
      in: param.in,
      required: param.in === 'path' ? true : Boolean(param.required),
      description: param.description,
      schema: param.schema,
    }));
  }
  if (route.requestBody) {
    op.requestBody = {
      required: route.requestBody.required,
      description: route.requestBody.description,
      content: { 'application/json': { schema: { type: 'object' } } },
    };
  }
  // An empty array means "no security", which is how the open probes are
  // distinguished from the key-protected /v1 surface.
  op.security = route.apiKey ? [{ apiKey: [] }] : [];
  return op;
}

export function buildSpec() {
  const paths = {};
  for (const route of ROUTES) {
    (paths[route.path] ??= {})[route.method.toLowerCase()] = operation(route);
  }
  return {
    openapi: '3.1.0',
    info: {
      title: 'SalesOS Grants API',
      version: pkg.version,
      description: [
        'Generated from the route table in `src/api/routes.ts` by `scripts/openapi.mjs`.',
        'Do not edit by hand: `npm run openapi:check` fails when this file and the table disagree.',
        '',
        'Response payload shapes are described by the typed library exports and by `GET /v1/contract`;',
        'this document is the transport contract (methods, paths, parameters, auth, status codes).',
      ].join('\n'),
      license: { name: pkg.license ?? 'UNLICENSED' },
    },
    servers: [{ url: '/', description: 'The deployment serving this document.' }],
    tags: [...new Set(ROUTES.map((r) => r.tag))].sort().map((name) => ({ name })),
    paths,
    components: {
      securitySchemes: {
        apiKey: {
          type: 'apiKey',
          in: 'header',
          name: 'x-api-key',
          description: 'Shared secret, enforced on /v1 routes when the deployment configures one.',
        },
      },
      schemas: {
        Error: {
          type: 'object',
          required: ['error'],
          properties: {
            error: { type: 'string', description: 'Human-readable reason.' },
            id: { type: 'string', description: 'The identifier that was not found, where applicable.' },
            retryAfterSeconds: { type: 'integer', description: 'Present on 429.' },
          },
        },
      },
    },
  };
}

const serialised = `${JSON.stringify(buildSpec(), null, 2)}\n`;
const check = process.argv.includes('--check');
const existing = fs.existsSync(OUTPUT) ? fs.readFileSync(OUTPUT, 'utf8') : null;

if (check) {
  if (existing === serialised) {
    console.log(`openapi: docs/openapi.json is in sync (${Object.keys(buildSpec().paths).length} paths)`);
    process.exit(0);
  }
  console.error('openapi: docs/openapi.json is stale — run `npm run openapi`');
  process.exit(1);
}

fs.writeFileSync(OUTPUT, serialised);
console.log(`openapi: wrote docs/openapi.json (${ROUTES.length} operations)`);
