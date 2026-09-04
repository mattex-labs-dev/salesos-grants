import * as http from 'http';
import { URL } from 'url';
import { Lang, CompanyProfile, pick } from '../types';
import { loadGrants, getGrant } from '../catalog';
import { matchGrants, matchGrant } from '../engine/match';
import { generateDraft } from '../application/draft';

export interface ServerOptions {
  port?: number;
  host?: string;
}

function json(res: http.ServerResponse, status: number, body: unknown): void {
  const data = JSON.stringify(body, null, 2);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(data);
}

function readBody(req: http.IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => (data += chunk));
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}

function parseLang(url: URL): Lang {
  const q = url.searchParams.get('lang');
  return q === 'en' ? 'en' : 'sv';
}

/** Create (but do not start) the standalone HTTP API server. */
export function createServer(options: ServerOptions = {}): http.Server {
  const grants = loadGrants();

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
    const lang = parseLang(url);

    try {
      if (req.method === 'OPTIONS') {
        res.writeHead(204, {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type',
        });
        res.end();
        return;
      }

      if (req.method === 'GET' && url.pathname === '/health') {
        json(res, 200, { ok: true, service: 'salesos-grants', grants: grants.length });
        return;
      }

      if (req.method === 'GET' && url.pathname === '/v1/grants') {
        const type = url.searchParams.get('type');
        const filtered = type ? grants.filter((g) => g.type === type) : grants;
        json(res, 200, filtered.map((g) => ({
          id: g.id,
          provider: g.provider,
          name: pick(g.name, lang),
          summary: pick(g.summary, lang),
          type: g.type,
          amount: g.amount,
          applicationWindow: g.applicationWindow,
          phase: g.phase,
          url: g.url,
        })));
        return;
      }

      const grantMatch = url.pathname.match(/^\/v1\/grants\/([\w-]+)$/);
      if (req.method === 'GET' && grantMatch) {
        const g = getGrant(grants, grantMatch[1]);
        if (!g) json(res, 404, { error: 'grant not found', id: grantMatch[1] });
        else json(res, 200, g);
        return;
      }

      if (req.method === 'POST' && url.pathname === '/v1/match') {
        const body = JSON.parse(await readBody(req)) as { company: CompanyProfile; lang?: Lang };
        const l: Lang = body.lang ?? lang;
        if (!body.company) {
          json(res, 400, { error: 'body must contain a company profile' });
          return;
        }
        json(res, 200, matchGrants(body.company, grants, l));
        return;
      }

      if (req.method === 'POST' && url.pathname === '/v1/draft') {
        const body = JSON.parse(await readBody(req)) as { company: CompanyProfile; grantId: string; lang?: Lang };
        const l: Lang = body.lang ?? lang;
        if (!body.company || !body.grantId) {
          json(res, 400, { error: 'body must contain company and grantId' });
          return;
        }
        const g = getGrant(grants, body.grantId);
        if (!g) {
          json(res, 404, { error: 'grant not found', id: body.grantId });
          return;
        }
        json(res, 200, { grantId: g.id, lang: l, markdown: generateDraft(body.company, g, l) });
        return;
      }

      json(res, 404, { error: 'not found', path: url.pathname });
    } catch (err) {
      json(res, 500, { error: (err as Error).message });
    }
  });

  return server;
}

/** Start the API server; resolves when listening. */
export function startServer(options: ServerOptions = {}): Promise<http.Server> {
  const port = options.port ?? Number(process.env.PORT ?? 3000);
  const host = options.host ?? '0.0.0.0';
  const server = createServer(options);
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => resolve(server));
  });
}

// exported for tests
export { matchGrant };
