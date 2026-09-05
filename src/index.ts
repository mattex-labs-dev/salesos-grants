/**
 * @salesos/grants – public API
 *
 * Embed as a library in SalesOS, run as a standalone HTTP service,
 * or use the CLI. All content is available in Swedish and English.
 */
export * from './types';
export * from './i18n';
export { loadDataDir, listGrantFiles, loadGrants, getGrant, validateGrant } from './catalog';
export { matchGrant, matchGrants } from './engine/match';
export { computeUrgency } from './engine/deadlines';
export { generateDraft } from './application/draft';
export { profileCompleteness } from './engine/completeness';
export { listDeadlines, closingSoonCount } from './engine/reminders';
export { generateBriefing } from './engine/briefing';
export { AGENTS, PIPELINE_STATUSES, catalogStats, orchestrate } from './agents';
export {
  listCompanies,
  getCompany,
  upsertCompany,
  listApplications,
  upsertApplication,
  deleteApplication,
  loadRuntime,
  newId,
} from './persist';
export { createServer, startServer, ServerOptions } from './api/server';
