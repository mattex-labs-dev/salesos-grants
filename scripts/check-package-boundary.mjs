#!/usr/bin/env node
/**
 * Package boundary check (T-065).
 *
 * The HD-002 decision keeps `web/` out of the npm package, and the tarball should
 * never carry the private surface (`docs/`, `test/`, `src/`, example company
 * profiles, or this audit's `reports/`). Before this script existed the boundary
 * was only checked by `scripts/ci-local.sh`, which CI never runs - so a packaging
 * regression could reach a published tarball with every gate green.
 *
 * One implementation, called from both `.github/workflows/ci.yml` and
 * `scripts/ci-local.sh`, because two copies of a rule is how the rule drifts.
 *
 * Usage: node scripts/check-package-boundary.mjs [--pack-json FILE]
 *   Without --pack-json it runs `npm pack --dry-run --json` itself.
 *
 * Exit codes: 0 = boundary intact; 1 = leak or missing entry point; 2 = cannot check.
 */
import { execFileSync } from 'node:child_process';
import fs, { readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/** Prefixes that must never appear in the published tarball. */
const FORBIDDEN_PREFIXES = ['web/', 'docs/', 'test/', 'src/', 'data/companies/', 'reports/'];
/** Files the package must contain for a consumer to be able to import it. */
const REQUIRED_FILES = ['lib/index.js', 'lib/index.d.ts', 'package.json'];

function fail(message) {
  console.error(`PACKAGE_BOUNDARY_FAIL: ${message}`);
  process.exit(1);
}

function readPackJson(argument) {
  if (argument) {
    try {
      return JSON.parse(readFileSync(argument, 'utf8'));
    } catch (error) {
      console.error(`PACKAGE_BOUNDARY_FAIL: cannot read ${argument}: ${error.message}`);
      process.exit(2);
    }
  }
  let raw;
  const cwd = process.cwd();
  // Stage into a private temp directory before running `npm pack --dry-run --json`:
  // npm 10 unconditionally runs `"prepare": "npm run build"` (`tsc`) during `npm pack`,
  // which otherwise truncates and rewrites `lib/**/*.js` in place while parallel
  // `node --test` workers are importing `lib/*`.
  const stageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'grants-pack-stage-'));
  try {
    const skipTop = new Set(['.git', 'node_modules', '.ci-local']);
    for (const entry of fs.readdirSync(cwd)) {
      if (skipTop.has(entry)) continue;
      fs.cpSync(path.join(cwd, entry), path.join(stageDir, entry), { recursive: true });
    }
    const nm = path.join(cwd, 'node_modules');
    if (fs.existsSync(nm)) {
      fs.symlinkSync(nm, path.join(stageDir, 'node_modules'), 'dir');
    }
    raw = execFileSync('npm', ['pack', '--dry-run', '--json'], {
      cwd: stageDir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (error) {
    // npm prints the tarball summary on stderr; a non-zero exit here means the
    // package cannot be produced at all, which is a harder failure than a leak.
    console.error(`PACKAGE_BOUNDARY_FAIL: npm pack --dry-run failed: ${(error.stderr || error.message || '').trim()}`);
    process.exit(2);
  } finally {
    fs.rmSync(stageDir, { recursive: true, force: true });
  }
  try {
    return JSON.parse(raw);
  } catch {
    console.error('PACKAGE_BOUNDARY_FAIL: npm pack --dry-run did not return JSON');
    process.exit(2);
  }
}

const args = process.argv.slice(2);
let packJsonArg;
for (let i = 0; i < args.length; i += 1) {
  if (args[i] === '--pack-json') {
    packJsonArg = args[++i];
    if (!packJsonArg) fail('--pack-json requires a value');
  } else if (args[i] === '--help' || args[i] === '-h') {
    console.log('usage: check-package-boundary.mjs [--pack-json FILE]');
    process.exit(0);
  } else {
    fail(`unknown option ${args[i]}`);
  }
}

const pack = readPackJson(packJsonArg);
if (!Array.isArray(pack) || !pack[0] || !Array.isArray(pack[0].files)) {
  console.error('PACKAGE_BOUNDARY_FAIL: unexpected npm pack output shape');
  process.exit(2);
}

const files = pack[0].files.map((entry) => entry.path);
const leaked = files.filter((file) => FORBIDDEN_PREFIXES.some((prefix) => file.startsWith(prefix)));
if (leaked.length) {
  fail(`tarball leaks private paths: ${leaked.slice(0, 10).join(', ')}${leaked.length > 10 ? ` (+${leaked.length - 10} more)` : ''}`);
}

const missing = REQUIRED_FILES.filter((file) => !files.includes(file));
if (missing.length) fail(`tarball is missing required files: ${missing.join(', ')}`);

// A build that silently produced no output would otherwise pass the check above
// with an almost-empty tarball.
if (files.length < 10) fail(`tarball contains only ${files.length} files, which suggests a failed build`);

console.log(`PACKAGE_BOUNDARY_PASS files=${files.length} size=${pack[0].size ?? '?'}B`);
