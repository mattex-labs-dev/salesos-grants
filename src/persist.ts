import * as fs from 'fs';
import * as path from 'path';
import { ApplicationRecord, CompanyProfile, WebhookSubscription } from './types';
import { loadDataDir } from './catalog';

export interface RuntimeState {
  companies: CompanyProfile[];
  applications: ApplicationRecord[];
  webhooks: WebhookSubscription[];
}

const EMPTY: RuntimeState = { companies: [], applications: [], webhooks: [] };

export function runtimeDir(): string {
  const override = process.env.SALESOS_GRANTS_RUNTIME_DIR;
  if (override) return override;
  return path.join(loadDataDir(), 'runtime');
}

function runtimeFile(): string {
  return path.join(runtimeDir(), 'state.json');
}

export function loadRuntime(): RuntimeState {
  const file = runtimeFile();
  if (!fs.existsSync(file)) return { companies: [], applications: [], webhooks: [] };
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8')) as Partial<RuntimeState>;
    return {
      companies: Array.isArray(raw.companies) ? raw.companies : [],
      applications: Array.isArray(raw.applications) ? raw.applications : [],
      webhooks: Array.isArray(raw.webhooks) ? raw.webhooks : [],
    };
  } catch {
    return { companies: [], applications: [], webhooks: [] };
  }
}

export function saveRuntime(state: RuntimeState): void {
  const dir = runtimeDir();
  fs.mkdirSync(dir, { recursive: true });
  const file = runtimeFile();
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}

/** Load seed company profiles shipped under data/companies/*.json. */
export function loadSeedCompanies(dataDir?: string): CompanyProfile[] {
  const dir = path.join(dataDir ?? loadDataDir(), 'companies');
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) as CompanyProfile);
}

/** Seed companies overlaid by runtime edits (runtime wins on id). */
export function listCompanies(): CompanyProfile[] {
  const map = new Map<string, CompanyProfile>();
  for (const c of loadSeedCompanies()) map.set(c.id, c);
  for (const c of loadRuntime().companies) map.set(c.id, c);
  return [...map.values()];
}

export function getCompany(id: string): CompanyProfile | undefined {
  return listCompanies().find((c) => c.id === id);
}

export function upsertCompany(company: CompanyProfile): CompanyProfile {
  if (!company.id || !company.name || !company.country) {
    throw new Error('company must have id, name and country');
  }
  const rt = loadRuntime();
  const i = rt.companies.findIndex((c) => c.id === company.id);
  if (i >= 0) rt.companies[i] = company;
  else rt.companies.push(company);
  saveRuntime(rt);
  return company;
}

export function listApplications(): ApplicationRecord[] {
  return loadRuntime().applications.slice().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function getApplication(id: string): ApplicationRecord | undefined {
  return loadRuntime().applications.find((a) => a.id === id);
}

export function upsertApplication(app: ApplicationRecord): ApplicationRecord {
  const rt = loadRuntime();
  const i = rt.applications.findIndex((a) => a.id === app.id);
  if (i >= 0) rt.applications[i] = app;
  else rt.applications.push(app);
  saveRuntime(rt);
  return app;
}

export function deleteApplication(id: string): boolean {
  const rt = loadRuntime();
  const next = rt.applications.filter((a) => a.id !== id);
  const changed = next.length !== rt.applications.length;
  if (changed) {
    rt.applications = next;
    saveRuntime(rt);
  }
  return changed;
}

export function listWebhooks(): WebhookSubscription[] {
  return loadRuntime().webhooks;
}

export function upsertWebhook(hook: WebhookSubscription): WebhookSubscription {
  const rt = loadRuntime();
  const i = rt.webhooks.findIndex((h) => h.id === hook.id);
  if (i >= 0) rt.webhooks[i] = hook;
  else rt.webhooks.push(hook);
  saveRuntime(rt);
  return hook;
}

export function deleteWebhook(id: string): boolean {
  const rt = loadRuntime();
  const next = rt.webhooks.filter((h) => h.id !== id);
  const changed = next.length !== rt.webhooks.length;
  if (changed) {
    rt.webhooks = next;
    saveRuntime(rt);
  }
  return changed;
}

export function newId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export { EMPTY };
