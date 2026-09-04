#!/usr/bin/env node
/**
 * SalesOS Grants CLI
 *   list                       – list all grants
 *   show <grantId>             – show one grant in full
 *   match <company.json>       – match a company against the catalog
 *   draft <company.json> <id>  – generate an application draft (markdown)
 *   server [--port 3000]       – run the standalone HTTP API
 * Common flags: --lang sv|en (default sv), --out <file>
 */
import * as fs from 'fs';
import { Lang, pick } from './types';
import { loadGrants, getGrant } from './catalog';
import { matchGrants, matchGrant } from './engine/match';
import { generateDraft } from './application/draft';
import { startServer } from './api/server';
import { t } from './i18n';

function parseArgs(argv: string[]): { cmd: string; pos: string[]; flags: Record<string, string> } {
  const cmd = argv[0] ?? 'help';
  const pos: string[] = [];
  const flags: Record<string, string> = {};
  for (let i = 1; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--lang') flags.lang = argv[++i];
    else if (a === '--out') flags.out = argv[++i];
    else if (a === '--port') flags.port = argv[++i];
    else pos.push(a);
  }
  return { cmd, pos, flags };
}

function langOf(flags: Record<string, string>): Lang {
  return flags.lang === 'en' ? 'en' : 'sv';
}

function printUsage(): void {
  console.log(`salesos-grants – ${'grant catalog, matching and application drafts (SV/EN)'}

Usage:
  salesos-grants list [--lang sv|en]
  salesos-grants show <grantId> [--lang sv|en]
  salesos-grants match <company.json> [--lang sv|en]
  salesos-grants draft <company.json> <grantId> [--lang sv|en] [--out file.md]
  salesos-grants server [--port 3000]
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
      const m = matchGrant(g, { id: 'x', name: 'x', country: 'SE' }, lang); // urgency only
      console.log(JSON.stringify({ ...g, urgency: m.urgency }, null, 2));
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

    case 'server': {
      const port = flags.port ? Number(flags.port) : undefined;
      startServer({ port }).then((server) => {
        const addr = server.address();
        const p = typeof addr === 'object' && addr ? addr.port : port;
        console.log(`SalesOS Grants API listening on http://0.0.0.0:${p}`);
        console.log('Endpoints: GET /health · GET /v1/grants · GET /v1/grants/:id · POST /v1/match · POST /v1/draft');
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
