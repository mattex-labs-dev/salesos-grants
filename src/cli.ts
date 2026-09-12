#!/usr/bin/env node
/**
 * SalesOS Grants CLI
 *   list                       – list all grants
 *   show <grantId>             – show one grant in full
 *   match <company.json>       – match a company against the catalog
 *   draft <company.json> <id>  – generate an application draft (markdown)
 *   briefing <company.json>    – spoken/written agent briefing
 *   strategy <company.json>    – phase plan 1–3 + de minimis (markdown)
 *   reminders                  – upcoming application windows
 *   calendar                   – iCalendar (.ics) of upcoming deadlines
 *   freshness                  – catalog rows to re-verify
 *   server [--port 3000] [--host 127.0.0.1] – run the HTTP API + agent console
 * Common flags: --lang sv|en (default sv), --out <file>, --days <n>
 */
import * as fs from 'fs';
import { Lang, pick } from './types';
import { loadGrants, getGrant } from './catalog';
import { matchGrants } from './engine/match';
import { computeUrgency } from './engine/deadlines';
import { generateDraft } from './application/draft';
import { startServer } from './api/server';
import { t } from './i18n';
import { listDeadlines } from './engine/reminders';
import { DEFAULT_STALE_AFTER_DAYS, catalogFreshness } from './engine/freshness';
import { generateBriefing } from './engine/briefing';
import { profileCompleteness } from './engine/completeness';
import { aidHeadroom } from './engine/aid';
import { buildStrategy } from './engine/strategy';
import { toIcs } from './engine/ics';
import { listApplications } from './persist';

function parseArgs(argv: string[]): { cmd: string; pos: string[]; flags: Record<string, string> } {
  const cmd = argv[0] ?? 'help';
  const pos: string[] = [];
  const flags: Record<string, string> = {};
  for (let i = 1; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--lang') flags.lang = argv[++i];
    else if (a === '--out') flags.out = argv[++i];
    else if (a === '--port') flags.port = argv[++i];
    else if (a === '--host') flags.host = argv[++i];
    else if (a === '--days') flags.days = argv[++i];
    else pos.push(a);
  }
  return { cmd, pos, flags };
}

function langOf(flags: Record<string, string>): Lang {
  return flags.lang === 'en' ? 'en' : 'sv';
}

/**
 * Read and validate a `--days` flag (same contract as the API routes, T-039).
 * A typo must fail loudly, never silently degrade into "no deadlines".
 * Returns the count, or null after setting `process.exitCode = 1`.
 */
function daysFlag(flags: Record<string, string>, fallback: number): number | null {
  const days = flags.days ? Number(flags.days) : fallback;
  if (!Number.isInteger(days) || days < 1 || days > 3650) {
    console.error(`--days must be an integer between 1 and 3650 (got '${flags.days}')`);
    process.exitCode = 1;
    return null;
  }
  return days;
}

function printUsage(): void {
  console.log(`salesos-grants – grant catalog, matching and application drafts (SV/EN)

Usage:
  salesos-grants list [--lang sv|en]
  salesos-grants show <grantId> [--lang sv|en]
  salesos-grants match <company.json> [--lang sv|en]
  salesos-grants draft <company.json> <grantId> [--lang sv|en] [--out file.md]
  salesos-grants briefing <company.json> [--lang sv|en]
  salesos-grants strategy <company.json> [--lang sv|en] [--out file.md]   – phase plan 1–3 + de minimis
  salesos-grants reminders [--days 45]
  salesos-grants calendar [--days 45] [--out file.ics]                    – iCalendar of upcoming deadlines
  salesos-grants freshness [--days 90]                                    – catalog rows to re-verify
  salesos-grants server [--port 3000] [--host 127.0.0.1]
  salesos-grants help
`);
}

function main(): void {
  const { cmd, pos, flags } = parseArgs(process.argv.slice(2));
  const lang = langOf(flags);

  switch (cmd) {
    case 'list': {
      const grants = loadGrants();
      for (const g of grants) {
        const window = g.applicationWindow?.closes ? ` · ${g.applicationWindow.closes}` : '';
        console.log(`${g.id.padEnd(38)} p${g.phase}  ${g.type.padEnd(9)} ${pick(g.name, lang)}${window}`);
      }
      console.log(`\n${grants.length} grants in catalog. Use "show <id>" for details.`);
      break;
    }

    case 'show': {
      const grants = loadGrants();
      const g = getGrant(grants, pos[0]);
      if (!g) {
        console.error(`Grant not found: ${pos[0]}`);
        process.exitCode = 1;
        break;
      }
      const urgency = computeUrgency(g, lang);
      console.log(JSON.stringify({ ...g, urgency }, null, 2));
      break;
    }

    case 'match': {
      const company = JSON.parse(fs.readFileSync(pos[0], 'utf8'));
      const grants = loadGrants();
      const result = matchGrants(company, grants, lang);
      console.log(`\n=== ${result.companyName} – ${result.matches.length} grants evaluated (lang: ${lang}) ===\n`);
      const icon: Record<string, string> = {
        eligible: '✅', conditional: '🟡', 'needs-review': '🔵', ineligible: '❌',
      };
      for (const m of result.matches) {
        console.log(`${icon[m.status]} [p${m.phase}] ${m.score.toString().padStart(3)}  ${m.grantId.padEnd(38)} ${t(`status.${m.status}` as 'status.eligible', lang)}`);
        console.log(`     ${m.recommendation[lang] ?? m.recommendation.sv}`);
      }
      if (result.followUpQuestions.length) {
        console.log(`\n${t('followup.header', lang)}:`);
        for (const q of result.followUpQuestions) console.log(` - ${q[lang] ?? q.sv}`);
      }
      break;
    }

    case 'draft': {
      const company = JSON.parse(fs.readFileSync(pos[0], 'utf8'));
      const grants = loadGrants();
      const g = getGrant(grants, pos[1]);
      if (!g) {
        console.error(`Grant not found: ${pos[1]}`);
        process.exitCode = 1;
        break;
      }
      const md = generateDraft(company, g, lang);
      if (flags.out) {
        fs.writeFileSync(flags.out, md, 'utf8');
        console.log(`Wrote ${flags.out}`);
      } else {
        console.log(md);
      }
      break;
    }

    case 'briefing': {
      const company = JSON.parse(fs.readFileSync(pos[0], 'utf8'));
      const grants = loadGrants();
      const match = matchGrants(company, grants, lang);
      const briefing = generateBriefing(match, profileCompleteness(company), listDeadlines(grants, lang), lang);
      console.log(briefing.headline[lang]);
      console.log('');
      console.log(briefing.spokenText);
      break;
    }

    case 'strategy': {
      const company = JSON.parse(fs.readFileSync(pos[0], 'utf8'));
      const grants = loadGrants();
      const match = matchGrants(company, grants, lang);
      const plan = buildStrategy(match, profileCompleteness(company), aidHeadroom(company, listApplications()), lang);
      if (flags.out) {
        fs.writeFileSync(flags.out, plan.reportMarkdown, 'utf8');
        console.log(`Wrote ${flags.out}`);
      } else {
        console.log(plan.reportMarkdown);
      }
      break;
    }

    case 'calendar': {
      const days = daysFlag(flags, 45);
      if (days === null) break;
      const grants = loadGrants();
      const ics = toIcs(listDeadlines(grants, lang, { maxDays: days }), lang);
      if (flags.out) {
        fs.writeFileSync(flags.out, ics, 'utf8');
        console.log(`Wrote ${flags.out}`);
      } else {
        console.log(ics);
      }
      break;
    }

    case 'reminders': {
      const days = daysFlag(flags, 45);
      if (days === null) break;
      const grants = loadGrants();
      const list = listDeadlines(grants, lang, { maxDays: days });
      if (!list.length) {
        console.log(lang === 'sv' ? 'Inga öppna fönster inom valt intervall.' : 'No open windows in the selected range.');
        break;
      }
      for (const r of list) {
        console.log(`${String(r.daysToClose ?? '–').padStart(4)}d  ${r.grantId.padEnd(38)} ${r.grantName[lang]}`);
      }
      break;
    }

    case 'freshness': {
      const days = daysFlag(flags, DEFAULT_STALE_AFTER_DAYS);
      if (days === null) break;
      const grants = loadGrants();
      const report = catalogFreshness(grants, new Date(), days);
      console.log(`${pick(report.summary, lang)}\n`);
      if (!report.rows.length) {
        console.log(lang === 'sv' ? 'Ingen post behöver granskas.' : 'No entry needs review.');
        break;
      }
      for (const r of report.rows) {
        const flag = r.dead ? 'DEAD   ' : r.windowClosed ? 'CLOSED ' : 'STALE  ';
        const closed = r.closesOn ? ` closes ${r.closesOn}` : '';
        console.log(
          `${flag}${r.grantId.padEnd(38)} ${pick(r.name, lang).padEnd(34)} checkedOn ${r.checkedOn} (${r.ageDays}d)${closed}`,
        );
      }
      break;
    }

    case 'server': {
      const port = flags.port ? Number(flags.port) : undefined;
      const host = flags.host ?? undefined;
      startServer({ port, host }).then((server) => {
        const addr = server.address();
        const p = typeof addr === 'object' && addr ? addr.port : port;
        const h = typeof addr === 'object' && addr ? addr.address : host;
        console.log(`SalesOS Grants console listening on http://${h}:${p}`);
        console.log(`UI:  http://${h}:${p}/`);
        console.log('API: GET /health · /v1/grants · /v1/match · /v1/draft · /v1/orchestrate · /v1/applications · /v1/reminders');
      }).catch((err) => {
        console.error('Failed to start server:', err.message);
        process.exitCode = 1;
      });
      break;
    }

    default:
      printUsage();
  }
}

main();
