#!/usr/bin/env node
/** Stage-only transformation of Vinnova public open rounds to Grants schema. */
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const cache=resolve(root,'.cache','official-sources');
const input=JSON.parse(await readFile(resolve(cache,'vinnova-classified.json'),'utf8'));
const snapshot=JSON.parse(await readFile(resolve(cache,'vinnova-application-rounds.json'),'utf8'));
const open=new Set(input.open.map(r=>r.id));
const date=input.asOf;
const grants=snapshot.records.filter(r=>open.has(r.Diarienummer)).map(r=>{
 const sv=(r.Titel||'').trim(), en=(r.TitelEngelska||'').trim()||sv;
 const desc=(r.Beskrivning||sv).trim(), descEn=(r.BeskrivningEngelska||'').trim()||desc;
 const link=Array.isArray(r.LankLista)?r.LankLista.find(x=>typeof x.URL==='string'&&x.URL.startsWith('https://'))?.URL:null;
 const source='https://data.vinnova.se/api/ansokningsomgangar/'+encodeURIComponent(r.Diarienummer);
 return {id:'vinnova-round-'+r.Diarienummer,provider:'Vinnova',name:{sv,en},summary:{sv:desc,en:descEn},type:'national',geography:['SE'],applicationWindow:{opens:r.Oppningsdatum.slice(0,10),closes:r.Stangningsdatum.slice(0,10),timeZone:'Europe/Stockholm'},eligibility:[],bestFor:{sv:'Kräver individuell bedömning av utlysningens villkor.',en:'Requires individual eligibility review.'},watchFor:{sv:'Automatiskt importerad från Vinnovas öppna data. Behörighet och villkor är inte verifierade.',en:'Automatically imported from Vinnova open data. Eligibility and conditions are not verified.'},fitTags:['innovation'],phase:1,url:link||source,sources:[source],checkedOn:date};
});
const out=resolve(cache,'vinnova-grants-staging.json');
await writeFile(out,JSON.stringify({grants},null,2),{mode:0o600});
console.log(JSON.stringify({staged:grants.length,output:out,warning:'Not published; eligibility unverified'}));
