#!/usr/bin/env node
/**
 * Dependency-free repository lint gate.
 *
 * TypeScript correctness belongs to `npm run typecheck`; this gate covers the
 * source invariants that are easy to regress without a formatter/ESLint stack:
 * browser markup must remain CSP-compatible, the hand-authored console must
 * parse, and catalog JSON must remain syntactically valid. Keeping this small
 * is intentional: the package has no runtime dependencies and the checks run in
 * CI before the expensive test matrix.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const root = process.cwd();
const failures = [];

function read(file) {
  return fs.readFileSync(path.join(root, file), 'utf8');
}

function walk(dir) {
  const result = [];
  if (!fs.existsSync(path.join(root, dir))) return result;
  for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const relative = path.join(dir, entry.name);
    if (entry.isDirectory()) result.push(...walk(relative));
    else result.push(relative);
  }
  return result;
}

const webFiles = walk('web').filter((file) => /\.(html?|js)$/.test(file));
for (const file of webFiles) {
  const source = read(file);
  if (/\sstyle\s*=\s*['"]|<style\b/i.test(source)) {
    failures.push(`${file}: inline styling is forbidden; use web/styles.css`);
  }
  if (/\son[a-z]+\s*=\s*['"]/i.test(source)) {
    failures.push(`${file}: inline event handlers are forbidden`);
  }
}

const appCheck = spawnSync(process.execPath, ['--check', path.join(root, 'web/app.js')], { encoding: 'utf8' });
if (appCheck.status !== 0) failures.push(`web/app.js: ${appCheck.stderr.trim() || 'syntax check failed'}`);

for (const file of walk('data/grants').filter((entry) => entry.endsWith('.json'))) {
  try {
    JSON.parse(read(file));
  } catch (error) {
    failures.push(`${file}: invalid JSON (${error.message})`);
  }
}

if (failures.length) {
  console.error('lint failed:');
  for (const failure of failures) console.error(`- ${failure}`);
  process.exitCode = 1;
} else {
  console.log(`lint passed (${webFiles.length} web files, ${walk('data/grants').filter((f) => f.endsWith('.json')).length} catalog files)`);
}
