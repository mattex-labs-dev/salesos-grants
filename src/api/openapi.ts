/**
 * OpenAPI 3.1 document builder (C-1 / DOC-002).
 *
 * The document is a projection of the route table in `./routes.ts`; nothing in
 * it is hand-maintained. This lives in `src/` (and therefore in `lib/`) so it
 * has exactly one implementation with two consumers:
 *
 *   - `scripts/openapi.mjs` imports `buildOpenApiSpec()` to write and check
 *     `docs/openapi.json`; `npm run openapi:check` fails on a stale commit.
 *   - `src/api/server.ts` serves the same object at `GET /v1/openapi.json`, so
 *     a running deployment always describes the surface it actually exposes —
 *     including in an installed package, where `docs/` is not shipped.
 *
 * The table documents the transport contract (method, path, auth, parameters,
 * status codes). Response payload shapes live in the typed library exports and
 * in `GET /v1/contract`; copying them here by hand would recreate the drift
 * problem one level down.
 */
import * as fs from 'fs';
import * as path from 'path';
import { COMMON_RESPONSES, ROUTES, RouteDefinition, RouteResponse } from './routes';

const ERROR_SCHEMA = { $ref: '#/components/schemas/Error' } as const;

/** Package identity for the `info` block, read once from `package.json`. */
function packageInfo(): { version: string; license: string } {
  // lib/api/openapi.js → ../../package.json (the package root). npm always ships
  // package.json in the tarball, so this resolves in an installed package too.
  try {
    const raw = fs.readFileSync(path.resolve(__dirname, '..', '..', 'package.json'), 'utf8');
    const pkg = JSON.parse(raw) as { version?: string; license?: string };
    return { version: pkg.version ?? '0.0.0', license: pkg.license ?? 'UNLICENSED' };
  } catch {
    return { version: '0.0.0', license: 'UNLICENSED' };
  }
}

/** Responses are JSON unless the route says otherwise; 4xx/5xx are the error shape. */
function responseObject(response: RouteResponse): unknown {
  const contentType = response.contentType ?? 'application/json';
  const schema = response.status >= 400
    ? ERROR_SCHEMA
    : contentType === 'application/json'
      ? {}
      : { type: 'string' };
  return { description: response.description, content: { [contentType]: { schema } } };
}

function operation(route: RouteDefinition): Record<string, unknown> {
  const responses: Record<string, unknown> = {};
  for (const response of [...route.responses, ...COMMON_RESPONSES]) {
    // A route that documents its own 400/403/404 wins over the generic text.
    responses[String(response.status)] ??= responseObject(response);
  }
  const op: Record<string, unknown> = {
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

/** Build the OpenAPI 3.1 document for the current route table. */
export function buildOpenApiSpec(): Record<string, unknown> {
  const { version, license } = packageInfo();
  const paths: Record<string, Record<string, unknown>> = {};
  for (const route of ROUTES) {
    (paths[route.path] ??= {})[route.method.toLowerCase()] = operation(route);
  }
  return {
    openapi: '3.1.0',
    info: {
      title: 'SalesOS Grants API',
      version,
      description: [
        'Generated from the route table in `src/api/routes.ts` by `scripts/openapi.mjs`.',
        'Do not edit by hand: `npm run openapi:check` fails when this file and the table disagree.',
        '',
        'Response payload shapes are described by the typed library exports and by `GET /v1/contract`;',
        'this document is the transport contract (methods, paths, parameters, auth, status codes).',
      ].join('\n'),
      license: { name: license },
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
