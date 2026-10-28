#!/usr/bin/env node
/** Classify official Vinnova application rounds without modifying the catalog. */
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dir = resolve(root, '.cache', 'official-sources');
const snapshot = JSON.parse(await readFile(resolve(dir,'vinnova-application-rounds.json'),'utf8'));
const today = new Date().toISOString().slice(0,10);
const records = snapshot.records;
if (!Array.isArray(records)) throw new Error('Invalid snapshot');
const result = {asOf:today,source:'Vinnova',total:records.length,open:[],upcoming:[],closed:[],unverified:[]};
for (const r of records) {
  if (!r || typeof r.Diarienummer !== 'string') continue;
  const opens = typeof r.Oppningsdatum === 'string' ? r.Oppningsdatum.slice(0,10) : null;
  const closes = typeof r.Stangningsdatum === 'string' ? r.Stangningsdatum.slice(0,10) : null;
  const dateValid = s => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
  const publicCall = Number(r.Publik) === 1 && Number(r.Webbsida) === 1;
  const status = !publicCall || !dateValid(opens) || !dateValid(closes) || opens > closes ? 'unverified' : closes < today ? 'closed' : opens > today ? 'upcoming' : 'open';
  result[status].push({id:r.Diarienummer,title:r.Titel,opens,closes,publicCall,sourceUrl:'https://data.vinnova.se/api/ansokningsomgangar/'+encodeURIComponent(r.Diarienummer)});
}
const summary = Object.fromEntries(['open','upcoming','closed','unverified'].map(k=>[k,result[k].length]));
await writeFile(resolve(dir,'vinnova-classified.json'),JSON.stringify(result,null,2),{mode:0o600});
console.log(JSON.stringify({total:result.total,...summary,output:resolve(dir,'vinnova-classified.json')}));
