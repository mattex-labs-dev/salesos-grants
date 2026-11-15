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
 *   host-contract [--verify]   – host adapter contract + capability flags (T-051)
 *   server [--port 3000] [--host 127.0.0.1] – run the HTTP API + agent console
 * Common flags: --lang sv|en (default sv), --out <file>, --days <n>
 */
import * as fs from 'fs';
import * as path from 'path';
import { CompanyProfile, Lang, pick } from './types';
import { loadGrants, getGrant } from './catalog';
import { CAPABILITY_ENV_VARS, describeCapabilities } from './capabilities';
import {
  HOST_CONTRACT_ID,
  HOST_CONTRACT_VERSION,
  buildHostContractDescriptor,
  checkContractVersion,
  contractDigest,
} from './host/contract';
import { createHostAdapter } from './host/adapter';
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
import { learnWeightsForCompany } from './engine/outcomes';
import { listApplications, loadSeedCompanies } from './persist';
import { requireProfileIdentity } from './profile';

/** A CLI-level problem with a message meant for the user, not a stack trace. */
class CliError extends Error {}

/**
 * Read a company profile argument the same way the API and the host adapter do.
 *
 * Every profile subcommand used to `JSON.parse(fs.readFileSync(pos[0]))`
 * directly: a missing argument produced a `TypeError` stack, a missing file an
 * `ENOENT` stack, and — worse — an out-of-shape profile (`"employees": "8"`)
 * was accepted and silently turned every dependent rule into `needs-review`
 * with no indication why. `requireProfileIdentity` is the one shared validator
 * (src/profile.ts), so the CLI boundary now behaves exactly like `POST /v1/match`.
 */
function readCompanyProfile(file: string | undefined, command: string): CompanyProfile {
  if (!file) throw new CliError(`${command} requires a company profile file (see \`salesos-grants help\`)`);
  let raw: string;
  try {
    raw = fs.readFileSync(file, 'utf8');
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code ?? 'I/O error';
    throw new CliError(`could not read company profile '${file}' (${code})`);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new CliError(`company profile '${file}' is not valid JSON: ${(error as Error).message}`);
  }
  try {
    return requireProfileIdentity(parsed);
  } catch (error) {
    throw new CliError(`company profile '${file}' is invalid: ${(error as Error).message}`);
  }
}

function parseArgs(argv: string[]): { cmd: string; pos: string[]; flags: Record<string, string> } {
  if (argv.length === 0 || argv.includes('--help') || argv.includes('-h')) {
    return { cmd: 'help', pos: [], flags: {} };
  }
  const cmd = argv[0];
  if (cmd.startsWith('-')) {
    throw new CliError(`unknown flag '${cmd}'`);
  }
  const pos: string[] = [];
  const flags: Record<string, string> = {};
  const takeValue = (flag: string, next: string | undefined): string => {
    if (next === undefined || next.startsWith('--')) {
      throw new CliError(`flag '${flag}' requires a value`);
    }
    return next;
  };
  for (let i = 1; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--lang') flags.lang = takeValue(a, argv[++i]);
    else if (a === '--out') flags.out = takeValue(a, argv[++i]);
    else if (a === '--port') flags.port = takeValue(a, argv[++i]);
    else if (a === '--host') flags.host = takeValue(a, argv[++i]);
    else if (a === '--days') flags.days = takeValue(a, argv[++i]);
    else if (a === '--verify') flags.verify = 'true';
    else if (a === '--json') flags.json = 'true';
    else if (a.startsWith('-')) throw new CliError(`unknown flag '${a}'`);
    else pos.push(a);
  }
  return { cmd, pos, flags };
}

function langOf(flags: Record<string, string>): Lang {
  if (flags.lang === undefined || flags.lang === 'sv') return 'sv';
  if (flags.lang === 'en') return 'en';
  throw new CliError(`--lang must be sv or en (got '${flags.lang}')`);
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
  salesos-grants host-contract [--verify] [--json]                        – host adapter contract (T-051)
  salesos-grants server [--port 3000] [--host 127.0.0.1]
  salesos-grants help
`);
}

/**
 * First bundled company profile, used by `host-contract --verify` to prove the
 * adapter port produces byte-stable results. A packaged install ships no
 * `data/companies` (HD-002), so absence is a reported skip, never a failure.
 */
function firstCompanyProfile(): CompanyProfile | null {
  const companies = loadSeedCompanies();
  return companies.find((company) => company.id === 'example-sme') ?? companies[0] ?? null;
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
      const company = readCompanyProfile(pos[0], 'match');
      const grants = loadGrants();
      const weights = learnWeightsForCompany(listApplications(), company.id, grants);
      const result = matchGrants(company, grants, lang, new Date(), weights);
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
      const company = readCompanyProfile(pos[0], 'draft');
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
      const company = readCompanyProfile(pos[0], 'briefing');
      const grants = loadGrants();
      const weights = learnWeightsForCompany(listApplications(), company.id, grants);
      const match = matchGrants(company, grants, lang, new Date(), weights);
      const briefing = generateBriefing(match, profileCompleteness(company), listDeadlines(grants, lang), lang);
      console.log(briefing.headline[lang]);
      console.log('');
      console.log(briefing.spokenText);
      break;
    }

    case 'strategy': {
      const company = readCompanyProfile(pos[0], 'strategy');
      const grants = loadGrants();
      const weights = learnWeightsForCompany(listApplications(), company.id, grants);
      const match = matchGrants(company, grants, lang, new Date(), weights);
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

    case 'host-contract': {
      const descriptor = buildHostContractDescriptor();
      const digest = contractDigest(descriptor);
      const caps = describeCapabilities();
      const adapterEnabled = caps.some((c) => c.name === 'hostAdapter' && c.enabled);

      if (flags.json === 'true') {
        console.log(JSON.stringify({ ...descriptor, digest, capabilities: caps }, null, 2));
        break;
      }

      console.log(`${HOST_CONTRACT_ID} v${HOST_CONTRACT_VERSION}`);
      console.log(`digest      sha256:${digest}`);
      console.log(`operations  ${descriptor.operations.map((o) => o.id).join(', ')}`);
      console.log(`guarantees  ${descriptor.guarantees.length} · rejected patterns ${descriptor.rejectedPatterns.length}`);
      console.log('\ncapabilities (all default OFF):');
      for (const c of caps) {
        console.log(`  ${c.enabled ? 'on ' : 'off'}  ${c.envVar.padEnd(42)} [${c.value}]`);
      }

      if (flags.verify !== 'true') break;

      // Post-install assertion a host can run before wiring: structure, version
      // guard, catalog, and (when enabled) byte-stable adapter output.
      const checks: Array<{ name: string; ok: boolean | 'skipped'; detail: string }> = [];
      checks.push({
        name: 'digest-stable',
        ok: contractDigest(buildHostContractDescriptor()) === digest,
        detail: `sha256:${digest.slice(0, 16)}…`,
      });
      const current = checkContractVersion(HOST_CONTRACT_VERSION);
      const breaking = checkContractVersion('2.0.0');
      checks.push({
        name: 'version-guard',
        ok: current.compatible && !breaking.compatible,
        detail: `${HOST_CONTRACT_VERSION} compatible; 2.0.0 rejected`,
      });
      const grants = loadGrants();
      checks.push({ name: 'catalog', ok: grants.length > 0, detail: `${grants.length} rows` });

      if (!adapterEnabled) {
        checks.push({
          name: 'adapter',
          ok: 'skipped',
          detail: `off by default; set ${CAPABILITY_ENV_VARS.hostAdapter}=1 to test`,
        });
      } else {
        const profile = firstCompanyProfile();
        if (!profile) {
          checks.push({ name: 'adapter', ok: 'skipped', detail: 'no bundled company profile' });
        } else {
          const adapter = createHostAdapter({ grants });
          const now = new Date('2026-01-01T00:00:00Z');
          const firstRun = JSON.stringify(adapter.match({ company: profile, now }));
          const secondRun = JSON.stringify(adapter.match({ company: profile, now }));
          checks.push({
            name: 'adapter',
            ok: firstRun === secondRun && firstRun.length > 0,
            detail: `${profile.id}: deterministic match, ${(JSON.parse(firstRun) as { matches: unknown[] }).matches.length} rows`,
          });
        }
      }

      let failed = false;
      console.log('\nverify:');
      for (const check of checks) {
        if (check.ok === false) failed = true;
        const label = check.ok === 'skipped' ? 'SKIP' : check.ok ? 'PASS' : 'FAIL';
        console.log(`  ${label}  ${check.name.padEnd(14)} ${check.detail}`);
      }
      if (failed) {
        console.error('host-contract verification failed');
        process.exitCode = 1;
      }
      break;
    }

    case 'server': {
      let port: number | undefined;
      if (flags.port !== undefined) {
        const parsedPort = Number(flags.port);
        if (!Number.isInteger(parsedPort) || parsedPort < 0 || parsedPort > 65535) {
          throw new CliError(`--port must be an integer between 0 and 65535 (got '${flags.port}')`);
        }
        port = parsedPort;
      }
      const host = flags.host ?? undefined;
      startServer({ port, host }).then((server) => {
        let shuttingDown = false;
        const shutdown = (signal: string): void => {
          if (shuttingDown) return;
          shuttingDown = true;
          console.log(`Received ${signal}; draining HTTP connections.`);
          // Stop accepting on idle keep-alive sockets immediately. Without
          // this, `server.close()` waits for every idle connection to time out
          // (or for the 10 s force path below), which turns a rolling deploy
          // into a ten-second pause per instance. In-flight requests are still
          // allowed to finish.
          server.closeIdleConnections();
          const force = setTimeout(() => {
            console.error('Graceful shutdown timed out; forcing exit.');
            process.exitCode = 1;
            process.exit();
          }, 10_000);
          force.unref();
          server.close((error) => {
            clearTimeout(force);
            if (error) {
              console.error('Graceful shutdown failed:', error.message);
              process.exitCode = 1;
            }
          });
        };
        process.once('SIGTERM', () => shutdown('SIGTERM'));
        process.once('SIGINT', () => shutdown('SIGINT'));

        const addr = server.address();
        const p = typeof addr === 'object' && addr ? addr.port : port;
        const h = typeof addr === 'object' && addr ? addr.address : host;
        console.log(`SalesOS Grants console listening on http://${h}:${p}`);
        console.log(`UI:  http://${h}:${p}/`);
        console.log('API: GET /health · /health/live · /health/ready · /v1/grants · /v1/match · /v1/draft · /v1/orchestrate · /v1/applications · /v1/reminders · /v1/contract');
      }).catch((err) => {
        console.error('Failed to start server:', err.message);
        process.exitCode = 1;
      });
      break;
    }

    case 'help':
      printUsage();
      break;

    default:
      console.error(`Unknown command: ${cmd}`);
      printUsage();
      process.exitCode = 1;
  }
}

/**
 * One place where a failure becomes a message. A broken catalog file, an
 * unreadable profile or an unwritable `--out` target is an operator mistake,
 * not a crash to be reported as a Node stack trace.
 */
try {
  main();
} catch (error) {
  console.error(error instanceof CliError ? error.message : `salesos-grants: ${(error as Error).message}`);
  process.exitCode = 1;
}
