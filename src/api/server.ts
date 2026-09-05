import * as http from 'http';
import { URL } from 'url';
import {
  ApplicationRecord,
  CompanyProfile,
  Lang,
  PipelineStatus,
  pick,
} from '../types';
import { loadGrants, getGrant } from '../catalog';
import { matchGrants } from '../engine/match';
import { computeUrgency } from '../engine/deadlines';
import { generateDraft } from '../application/draft';
import { profileCompleteness } from '../engine/completeness';
import { listDeadlines } from '../engine/reminders';
import { generateBriefing } from '../engine/briefing';
import { aidHeadroom } from '../engine/aid';
import { learnWeights } from '../engine/outcomes';
import { toIcs } from '../engine/ics';
import { defaultChecklist } from '../engine/checklist';
import { previewDispatch, fireDispatch } from '../engine/dispatch';
import { AGENTS, PIPELINE_STATUSES, catalogStats, orchestrate } from '../agents';
import {
  deleteApplication,
  deleteWebhook,
  getCompany,
  listApplications,
  listCompanies,
  listWebhooks,
  newId,
  upsertApplication,
  upsertCompany,
  upsertWebhook,
} from '../persist';
import { resolveStatic, sendFile } from './static';

export interface ServerOptions {
  port?: number;
  host?: string;
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

function json(res: http.ServerResponse, status: number, body: unknown): void {
  const data = JSON.stringify(body, null, 2);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    ...CORS,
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

async function readJson<T>(req: http.IncomingMessage): Promise<T> {
  const raw = await readBody(req);
  if (!raw) return {} as T;
  return JSON.parse(raw) as T;
}

function parseLang(url: URL): Lang {
  const q = url.searchParams.get('lang');
  return q === 'en' ? 'en' : 'sv';
}

function parseNow(url: URL): Date {
  const q = url.searchParams.get('now');
  if (q) {
    const d = new Date(q);
    if (!Number.isNaN(d.getTime())) return d;
  }
  return new Date();
}

function requireCompany(id: string | undefined): CompanyProfile {
  if (!id) throw Object.assign(new Error('companyId required'), { status: 400 });
  const c = getCompany(id);
  if (!c) throw Object.assign(new Error(`company not found: ${id}`), { status: 404 });
  return c;
}

const PIPELINE_SET = new Set<string>(PIPELINE_STATUSES);

/** Create (but do not start) the standalone HTTP API + console server. */
export function createServer(_options: ServerOptions = {}): http.Server {
  const grants = loadGrants();

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
    const lang = parseLang(url);
    const now = parseNow(url);
    const method = req.method ?? 'GET';
    const p = url.pathname;

    try {
      if (method === 'OPTIONS') {
        res.writeHead(204, CORS);
        res.end();
        return;
      }

      if (method === 'GET' && p === '/health') {
        json(res, 200, {
          ok: true,
          service: 'salesos-grants',
          grants: grants.length,
          companies: listCompanies().length,
          applications: listApplications().length,
          agents: AGENTS.map((a) => a.id),
        });
        return;
      }

      if (method === 'GET' && p === '/v1/stats') {
        json(res, 200, catalogStats(grants, now));
        return;
      }

      if (method === 'GET' && p === '/v1/agents') {
        json(res, 200, AGENTS.map((a) => ({ id: a.id, name: pick(a.name, lang), mission: pick(a.mission, lang) })));
        return;
      }

      if (method === 'GET' && p === '/v1/grants') {
        const type = url.searchParams.get('type');
        const q = (url.searchParams.get('q') ?? '').toLowerCase();
        const filtered = grants.filter((g) => {
          if (type && g.type !== type) return false;
          if (!q) return true;
          const hay = `${g.id} ${g.provider} ${g.name.sv} ${g.name.en} ${g.summary.sv} ${g.summary.en} ${g.fitTags.join(' ')}`.toLowerCase();
          return hay.includes(q);
        });
        json(res, 200, filtered.map((g) => ({
          id: g.id,
          provider: g.provider,
          name: pick(g.name, lang),
          nameLocalized: g.name,
          summary: pick(g.summary, lang),
          type: g.type,
          amount: g.amount,
          fundingRate: g.fundingRate,
          applicationWindow: g.applicationWindow,
          phase: g.phase,
          url: g.url,
          fitTags: g.fitTags,
          geography: g.geography,
          urgency: computeUrgency(g, lang, now),
        })));
        return;
      }

      const grantMatch = p.match(/^\/v1\/grants\/([\w-]+)$/);
      if (method === 'GET' && grantMatch) {
        const g = getGrant(grants, grantMatch[1]);
        if (!g) json(res, 404, { error: 'grant not found', id: grantMatch[1] });
        else json(res, 200, { ...g, urgency: computeUrgency(g, lang, now) });
        return;
      }

      if (method === 'GET' && p === '/v1/companies') {
        json(res, 200, listCompanies().map((c) => ({
          id: c.id,
          name: c.name,
          country: c.country,
          region: c.region,
          employees: c.employees,
          completeness: profileCompleteness(c).score,
        })));
        return;
      }

      const companyMatch = p.match(/^\/v1\/companies\/([\w-]+)$/);
      if (method === 'GET' && companyMatch) {
        const c = getCompany(companyMatch[1]);
        if (!c) json(res, 404, { error: 'company not found', id: companyMatch[1] });
        else json(res, 200, { ...c, completeness: profileCompleteness(c) });
        return;
      }
      if ((method === 'PUT' || method === 'POST') && companyMatch) {
        const body = await readJson<CompanyProfile>(req);
        const existing = getCompany(companyMatch[1]);
        const merged: CompanyProfile = { ...(existing ?? { id: companyMatch[1], name: body.name, country: body.country ?? 'SE' }), ...body, id: companyMatch[1] };
        json(res, 200, upsertCompany(merged));
        return;
      }
      if (method === 'POST' && p === '/v1/companies') {
        const body = await readJson<CompanyProfile>(req);
        if (!body.id || !body.name || !body.country) {
          json(res, 400, { error: 'id, name and country are required' });
          return;
        }
        json(res, 201, upsertCompany(body));
        return;
      }

      const completenessMatch = p.match(/^\/v1\/companies\/([\w-]+)\/completeness$/);
      if (method === 'GET' && completenessMatch) {
        json(res, 200, profileCompleteness(requireCompany(completenessMatch[1])));
        return;
      }

      if (method === 'GET' && p === '/v1/match') {
        const company = requireCompany(url.searchParams.get('companyId') ?? undefined);
        const weights = learnWeights(listApplications(), grants);
        json(res, 200, matchGrants(company, grants, lang, now, weights));
        return;
      }
      if (method === 'POST' && p === '/v1/match') {
        const body = await readJson<{ company?: CompanyProfile; companyId?: string; lang?: Lang }>(req);
        const l: Lang = body.lang ?? lang;
        const company = body.company ?? requireCompany(body.companyId);
        if (!company) {
          json(res, 400, { error: 'body must contain a company profile or companyId' });
          return;
        }
        const weights = learnWeights(listApplications(), grants);
        json(res, 200, matchGrants(company, grants, l, now, weights));
        return;
      }

      if (method === 'GET' && p === '/v1/draft') {
        const company = requireCompany(url.searchParams.get('companyId') ?? undefined);
        const grantId = url.searchParams.get('grantId') ?? '';
        const g = getGrant(grants, grantId);
        if (!g) {
          json(res, 404, { error: 'grant not found', id: grantId });
          return;
        }
        json(res, 200, { grantId: g.id, lang, markdown: generateDraft(company, g, lang) });
        return;
      }
      if (method === 'POST' && p === '/v1/draft') {
        const body = await readJson<{ company?: CompanyProfile; companyId?: string; grantId: string; lang?: Lang }>(req);
        const l: Lang = body.lang ?? lang;
        if (!body.grantId) {
          json(res, 400, { error: 'body must contain company and grantId' });
          return;
        }
        const company = body.company ?? requireCompany(body.companyId);
        const g = getGrant(grants, body.grantId);
        if (!g) {
          json(res, 404, { error: 'grant not found', id: body.grantId });
          return;
        }
        json(res, 200, { grantId: g.id, lang: l, markdown: generateDraft(company, g, l) });
        return;
      }

      if (method === 'GET' && p === '/v1/orchestrate') {
        const company = requireCompany(url.searchParams.get('companyId') ?? undefined);
        json(res, 200, orchestrate(company, grants, lang, now));
        return;
      }
      if (method === 'POST' && p === '/v1/orchestrate') {
        const body = await readJson<{ company?: CompanyProfile; companyId?: string; lang?: Lang }>(req);
        const l: Lang = body.lang ?? lang;
        const company = body.company ?? requireCompany(body.companyId);
        json(res, 200, orchestrate(company, grants, l, now));
        return;
      }

      if (method === 'GET' && p === '/v1/briefing') {
        const company = requireCompany(url.searchParams.get('companyId') ?? undefined);
        const match = matchGrants(company, grants, lang, now);
        const completeness = profileCompleteness(company);
        const reminders = listDeadlines(grants, lang, { maxDays: 45, now });
        json(res, 200, generateBriefing(match, completeness, reminders, lang));
        return;
      }

      if (method === 'GET' && p === '/v1/reminders') {
        const maxDays = Number(url.searchParams.get('days') ?? 45);
        const includeClosed = url.searchParams.get('closed') === '1';
        json(res, 200, listDeadlines(grants, lang, { maxDays, includeClosed, now }));
        return;
      }

      if (method === 'GET' && p === '/v1/applications') {
        const companyId = url.searchParams.get('companyId');
        const rows = listApplications().filter((a) => !companyId || a.companyId === companyId);
        json(res, 200, rows.map((a) => {
          const g = getGrant(grants, a.grantId);
          return {
            ...a,
            grantName: g ? pick(g.name, lang) : a.grantId,
            provider: g?.provider,
            phase: g?.phase,
          };
        }));
        return;
      }
      if (method === 'POST' && p === '/v1/applications') {
        const body = await readJson<Partial<ApplicationRecord>>(req);
        if (!body.companyId || !body.grantId) {
          json(res, 400, { error: 'companyId and grantId are required' });
          return;
        }
        if (!getCompany(body.companyId)) {
          json(res, 404, { error: 'company not found', id: body.companyId });
          return;
        }
        if (!getGrant(grants, body.grantId)) {
          json(res, 404, { error: 'grant not found', id: body.grantId });
          return;
        }
        const existing = listApplications().find((a) => a.companyId === body.companyId && a.grantId === body.grantId);
        const stamp = new Date().toISOString();
        const status = (body.status && PIPELINE_SET.has(body.status) ? body.status : 'identified') as PipelineStatus;
        const g = getGrant(grants, body.grantId)!;
        const co = getCompany(body.companyId);
        if (existing) {
          const updated: ApplicationRecord = {
            ...existing,
            status,
            notes: body.notes ?? existing.notes,
            lang: body.lang ?? existing.lang,
            requestedSEK: body.requestedSEK ?? existing.requestedSEK,
            checklist: body.checklist ?? existing.checklist,
            updatedAt: stamp,
            submittedAt: status === 'submitted' ? (existing.submittedAt ?? stamp) : existing.submittedAt,
          };
          json(res, 200, upsertApplication(updated));
          return;
        }
        const created: ApplicationRecord = {
          id: newId('app'),
          companyId: body.companyId,
          grantId: body.grantId,
          status,
          notes: body.notes,
          lang: body.lang ?? lang,
          createdAt: stamp,
          updatedAt: stamp,
          submittedAt: status === 'submitted' ? stamp : undefined,
          requestedSEK: body.requestedSEK ?? co?.budget?.requestedSEK,
          checklist: body.checklist ?? defaultChecklist(g),
        };
        json(res, 201, upsertApplication(created));
        return;
      }

      const appMatch = p.match(/^\/v1\/applications\/([\w-]+)$/);
      if (method === 'PATCH' && appMatch) {
        const current = listApplications().find((a) => a.id === appMatch[1]);
        if (!current) {
          json(res, 404, { error: 'application not found', id: appMatch[1] });
          return;
        }
        const body = await readJson<Partial<ApplicationRecord>>(req);
        const stamp = new Date().toISOString();
        const status = (body.status && PIPELINE_SET.has(body.status) ? body.status : current.status) as PipelineStatus;
        const updated: ApplicationRecord = {
          ...current,
          status,
          notes: body.notes ?? current.notes,
          requestedSEK: body.requestedSEK ?? current.requestedSEK,
          checklist: body.checklist ?? current.checklist,
          updatedAt: stamp,
          submittedAt: status === 'submitted' ? (current.submittedAt ?? stamp) : current.submittedAt,
        };
        json(res, 200, upsertApplication(updated));
        return;
      }
      if (method === 'DELETE' && appMatch) {
        if (!deleteApplication(appMatch[1])) json(res, 404, { error: 'application not found', id: appMatch[1] });
        else json(res, 200, { ok: true, id: appMatch[1] });
        return;
      }

      if (method === 'GET' && p === '/v1/webhooks') {
        json(res, 200, listWebhooks());
        return;
      }
      if (method === 'POST' && p === '/v1/webhooks') {
        const body = await readJson<{ url?: string; thresholdDays?: number }>(req);
        if (!body.url) {
          json(res, 400, { error: 'url is required' });
          return;
        }
        json(res, 201, upsertWebhook({
          id: newId('hook'),
          url: body.url,
          thresholdDays: body.thresholdDays ?? 14,
          createdAt: new Date().toISOString(),
        }));
        return;
      }
      const hookMatch = p.match(/^\/v1\/webhooks\/([\w-]+)$/);
      if (method === 'DELETE' && hookMatch) {
        if (!deleteWebhook(hookMatch[1])) json(res, 404, { error: 'webhook not found' });
        else json(res, 200, { ok: true });
        return;
      }

      if (method === 'GET' && p === '/v1/strategy') {
        const company = requireCompany(url.searchParams.get('companyId') ?? undefined);
        json(res, 200, orchestrate(company, grants, lang, now).strategy);
        return;
      }
      if (method === 'GET' && p === '/v1/aid') {
        const company = requireCompany(url.searchParams.get('companyId') ?? undefined);
        json(res, 200, aidHeadroom(company, listApplications()));
        return;
      }
      if (method === 'GET' && (p === '/v1/calendar.ics' || p === '/v1/calendar')) {
        const maxDays = Number(url.searchParams.get('days') ?? 45);
        const body = toIcs(listDeadlines(grants, lang, { maxDays, now }), lang, now);
        res.writeHead(200, {
          'Content-Type': 'text/calendar; charset=utf-8',
          'Content-Disposition': 'attachment; filename="salesos-grants-deadlines.ics"',
          ...CORS,
        });
        res.end(body);
        return;
      }
      if (method === 'GET' && p === '/v1/report') {
        const company = requireCompany(url.searchParams.get('companyId') ?? undefined);
        res.writeHead(200, {
          'Content-Type': 'text/markdown; charset=utf-8',
          'Content-Disposition': `attachment; filename="${company.id}-strategy.md"`,
          ...CORS,
        });
        res.end(orchestrate(company, grants, lang, now).strategy.reportMarkdown);
        return;
      }
      if (method === 'GET' && p === '/v1/compare') {
        const company = requireCompany(url.searchParams.get('companyId') ?? undefined);
        const ids = (url.searchParams.get('ids') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
        const weights = learnWeights(listApplications(), grants);
        const selected = matchGrants(company, grants, lang, now, weights).matches.filter((m) => ids.includes(m.grantId));
        json(res, 200, { companyId: company.id, lang, matches: selected });
        return;
      }
      if (method === 'GET' && p === '/v1/reminders/dispatch') {
        json(res, 200, { dryRun: true, payloads: previewDispatch(grants, listWebhooks(), lang, now) });
        return;
      }
      if (method === 'POST' && p === '/v1/reminders/dispatch') {
        const body = await readJson<{ dryRun?: boolean }>(req);
        const payloads = previewDispatch(grants, listWebhooks(), lang, now);
        if (body.dryRun !== false) {
          json(res, 200, { dryRun: true, payloads });
          return;
        }
        json(res, 200, { dryRun: false, payloads, sent: await fireDispatch(payloads) });
        return;
      }

      if (method === 'GET') {
        const file = resolveStatic(p);
        if (file) {
          sendFile(res, file);
          return;
        }
      }

      json(res, 404, { error: 'not found', path: p });
    } catch (err) {
      const status = (err as { status?: number }).status ?? 500;
      json(res, status, { error: (err as Error).message });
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

export { matchGrants as matchGrantAll };
