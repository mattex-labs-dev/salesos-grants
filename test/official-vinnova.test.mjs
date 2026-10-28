import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {validateGrant} from '../lib/catalog.js';

test('Vinnova staging data, when present, is schema-valid and has unique IDs',async t=>{
 const path=resolve(process.cwd(),'.cache/official-sources/vinnova-grants-staging.json');
 let snapshot;
 try {snapshot=JSON.parse(await readFile(path,'utf8'));}catch(e){if(e.code==='ENOENT'){t.skip('No local source snapshot; network not required in CI');return;}throw e;}
 assert.ok(Array.isArray(snapshot.grants));
 const ids=new Set();
 for(const grant of snapshot.grants){
   validateGrant(grant,'vinnova-staging');
   assert.ok(!ids.has(grant.id),'duplicate '+grant.id);
   ids.add(grant.id);
   assert.equal(grant.provider,'Vinnova');
   assert.match(grant.watchFor.sv,/inte verifierade/i);
 }
});
