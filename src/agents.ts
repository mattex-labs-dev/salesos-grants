import {
  AgentDescriptor,
  CatalogStats,
  CompanyProfile,
  Grant,
  Lang,
  NextAction,
  OrchestrationResult,
  PipelineStatus,
} from './types';
import { countNoun } from './i18n';
import { matchGrants } from './engine/match';
import { profileCompleteness } from './engine/completeness';
import { closingSoonCount, listDeadlines } from './engine/reminders';
import { generateBriefing } from './engine/briefing';
import { computeUrgency, isWindowClosed } from './engine/deadlines';
import { aidHeadroom } from './engine/aid';
import { learnWeights } from './engine/outcomes';
import { buildStrategy } from './engine/strategy';
import { listApplications, listCompanies } from './persist';

export const AGENTS: AgentDescriptor[] = [
  {
    id: 'command',
    name: { sv: 'Översikten', en: 'Command' },
    mission: {
      sv: 'Samlar de andra agenterna: läge, nästa steg och briefing.',
      en: 'Orchestrates the other agents: status, next steps and briefing.',
    },
  },
  {
    id: 'catalog',
    name: { sv: 'Kartläggaren', en: 'Mapper' },
    mission: {
      sv: 'Håller den kvalitetssäkrade katalogen – nationellt, EU, regionalt, skatt, råd.',
      en: 'Holds the curated catalog – national, EU, regional, tax, advisory.',
    },
  },
  {
    id: 'match',
    name: { sv: 'Matcharen', en: 'Matcher' },
    mission: {
      sv: 'Utvärderar hard/soft-regler mot företagsprofilen. Okänt ≠ godkänt.',
      en: 'Evaluates hard/soft rules against the company profile. Unknown ≠ eligible.',
    },
  },
  {
    id: 'draft',
    name: { sv: 'Skrivaren', en: 'Writer' },
    mission: {
      sv: 'Genererar ansökningsutkast (masterstruktur) på svenska eller engelska.',
      en: 'Generates application drafts (master structure) in Swedish or English.',
    },
  },
  {
    id: 'strategy',
    name: { sv: 'Strategen', en: 'Strategist' },
    mission: {
      sv: 'Lägger matchningarna i fas 1–3 och håller de minimis-utrymmet.',
      en: 'Sequences matches into phases 1–3 and tracks de minimis headroom.',
    },
  },
  {
    id: 'watch',
    name: { sv: 'Bevakaren', en: 'Watcher' },
    mission: {
      sv: 'Håller koll på ansökningsfönster och flaggar när daysToClose sjunker.',
      en: 'Watches application windows and flags when daysToClose drops.',
    },
  },
  {
    id: 'pipeline',
    name: { sv: 'Pipen', en: 'Pipeline' },
    mission: {
      sv: 'Spårar ansökningar från identifierad till beviljad eller avslag.',
      en: 'Tracks applications from identified to awarded or rejected.',
    },
  },
];

export function catalogStats(grants: Grant[], now: Date = new Date()): CatalogStats {
  const byType: Record<string, number> = {};
  const byPhase: Record<string, number> = {};
  let openWindows = 0;
  for (const g of grants) {
    byType[g.type] = (byType[g.type] ?? 0) + 1;
    byPhase[String(g.phase)] = (byPhase[String(g.phase)] ?? 0) + 1;
    if (computeUrgency(g, 'sv', now).windowOpen) openWindows += 1;
  }
  const applications = listApplications();
  const byPipeline: Record<string, number> = {};
  for (const a of applications) {
    byPipeline[a.status] = (byPipeline[a.status] ?? 0) + 1;
  }
  return {
    grants: grants.length,
    byType,
    byPhase,
    openWindows,
    closingSoon: closingSoonCount(grants, now, 30),
    companies: listCompanies().length,
    applications: applications.length,
    byPipeline,
  };
}

function suggestNext(
  company: CompanyProfile,
  match: ReturnType<typeof matchGrants>,
  completeness: ReturnType<typeof profileCompleteness>,
  reminders: ReturnType<typeof listDeadlines>,
  now: Date = new Date(),
): NextAction[] {
  const actions: NextAction[] = [];
  if (completeness.score < 80) {
    const gap = completeness.missing.find((m) => m.impact === 'hard') ?? completeness.missing[0];
    actions.push({
      agent: 'command',
      title: { sv: 'Komplettera företagsprofilen', en: 'Complete the company profile' },
      detail: gap
        ? { sv: `Saknas: ${gap.label.sv}`, en: `Missing: ${gap.label.en}` }
        : { sv: 'Nyckeltal saknas för hard-regler.', en: 'Key figures missing for hard rules.' },
      href: '#/company',
      priority: 1,
    });
  }
  const urgent = reminders.find((r) => r.daysToClose !== undefined && r.daysToClose <= 14);
  if (urgent) {
    actions.push({
      agent: 'watch',
      title: { sv: 'Deadline inom två veckor', en: 'Deadline within two weeks' },
      detail: {
        sv: `${urgent.grantName.sv} · ${countNoun(urgent.daysToClose!, 'dag', 'dagar')}`,
        en: `${urgent.grantName.en} · ${countNoun(urgent.daysToClose!, 'day', 'days')}`,
      },
      href: `#/catalog/${urgent.grantId}`,
      priority: 1,
    });
  }
  // Never propose drafting (or tracking) a call whose window has already closed:
  // the customer cannot submit it, so the action would be a dead end.
  const actionable = match.matches.filter((m) => !isWindowClosed(m.grant, now));
  const ready = actionable.find((m) => m.status === 'eligible' && m.phase === 1);
  if (ready) {
    actions.push({
      agent: 'draft',
      title: { sv: 'Skriv utkast för fas 1', en: 'Draft a phase-1 application' },
      detail: { sv: ready.grant.name.sv, en: ready.grant.name.en },
      href: `#/draft/${ready.grantId}`,
      priority: 2,
    });
  }
  if (match.followUpQuestions.length) {
    actions.push({
      agent: 'match',
      title: { sv: 'Ställ följdfrågorna', en: 'Ask the follow-up questions' },
      detail: {
        sv: `${countNoun(match.followUpQuestions.length, 'fråga', 'frågor')} innan ni söker`,
        en: `${countNoun(match.followUpQuestions.length, 'question', 'questions')} before applying`,
      },
      href: '#/match',
      priority: 2,
    });
  }
  const trackable = actionable.find((m) => m.status === 'eligible' || m.status === 'conditional');
  if (trackable) {
    actions.push({
      agent: 'pipeline',
      title: { sv: 'Lägg behöriga i pipen', en: 'Put eligible grants on the pipeline' },
      detail: { sv: trackable.grant.name.sv, en: trackable.grant.name.en },
      href: '#/pipeline',
      priority: 3,
    });
  }
  void company;
  return actions.slice(0, 4);
}

const PIPELINE_STATUSES: PipelineStatus[] = [
  'identified', 'reviewing', 'drafting', 'submitted', 'awarded', 'rejected', 'withdrawn',
];

export { PIPELINE_STATUSES };

/** Run every specialist agent against one company and the catalog. */
export function orchestrate(
  company: CompanyProfile,
  grants: Grant[],
  lang: Lang,
  now: Date = new Date(),
): OrchestrationResult {
  // Outcome calibration is customer-specific. Feeding every company's
  // awarded/rejected applications into this view lets one company's history
  // change another company's ranking, which is a cross-company data leak even
  // in the local single-process store.
  const apps = listApplications().filter((application) => application.companyId === company.id);
  const weights = learnWeights(apps, grants);
  const match = matchGrants(company, grants, lang, now, weights);
  const completeness = profileCompleteness(company);
  const reminders = listDeadlines(grants, lang, { maxDays: 45, now });
  const briefing = generateBriefing(match, completeness, reminders, lang);
  const aid = aidHeadroom(company, apps);
  const strategy = buildStrategy(match, completeness, aid, lang, now);
  return {
    generatedAt: now.toISOString(),
    lang,
    company,
    agents: AGENTS,
    stats: catalogStats(grants, now),
    match,
    completeness,
    reminders,
    briefing,
    next: suggestNext(company, match, completeness, reminders, now),
    strategy,
    aid,
    weights,
  };
}
