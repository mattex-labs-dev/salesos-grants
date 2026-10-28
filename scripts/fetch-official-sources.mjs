#!/usr/bin/env node
/** Read-only Vinnova snapshot. No catalog or production writes. */
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const since = process.env.GRANTS_VINNOVA_SINCE ?? '2026-01-01';
if (!/^\d{4}-\d{2}-\d{2}$/.test(since) || new Date(since).toISOString().slice(0,10) !== since) throw new Error('Invalid date');
const endpoint = 'https://data.vinnova.se/api/ansokningsomgangar/' + since;
const controller = new AbortController();
const timeout = setTimeout(() => controller.abort(), 30000);
try {
  const response = await fetch(endpoint, {signal:controller.signal, headers:{Accept:'application/json'}});
  if (!response.ok) throw new Error('Vinnova HTTP '+response.status);
  const payload = await response.json();
  if (!Array.isArray(payload)) throw new Error('Expected array of application rounds');
  const valid = payload.filter(x => x && typeof x === 'object' && typeof x.Diarienummer === 'string');
  const dir = resolve(root, '.cache', 'official-sources');
  await mkdir(dir,{recursive:true,mode:0o700});
  await writeFile(resolve(dir,'vinnova-application-rounds.json'),JSON.stringify({source:'Vinnova',endpoint,retrievedAt:new Date().toISOString(),total:payload.length,valid:valid.length,records:payload},null,2),{mode:0o600});
  console.log(JSON.stringify({status:'snapshot-only',total:payload.length,valid:valid.length,output:resolve(dir,'vinnova-application-rounds.json')}));
} finally { clearTimeout(timeout); }
