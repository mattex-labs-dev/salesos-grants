import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const script = fileURLToPath(new URL('../scripts/runtime-snapshot.cjs', import.meta.url));
function fixture(run) {
  const base=fs.mkdtempSync(path.join(os.tmpdir(),'grants-snapshot-test-'));
  fs.chmodSync(base,0o700);
  const runtime=path.join(base,'runtime');
  fs.mkdirSync(runtime,{mode:0o700});
  const file=path.join(base,'backup.enc.json');
  const keyFile=path.join(base,'snapshot.key');
  fs.writeFileSync(keyFile,crypto.randomBytes(32),{mode:0o600,flag:'wx'});
  const invoke=(...args)=>spawnSync(process.execPath,[script,...args,'--key-file',keyFile],{encoding:'utf8'});
  try {return run({base,runtime,file,keyFile,invoke});}
  finally {fs.rmSync(base,{recursive:true,force:true});}
}
const filled={
  version:1,companies:[{id:'example-sme',name:'Example AB',country:'SE'}],
  applications:[{id:'app-1',companyId:'example-sme',grantId:'grant-1',
    status:'drafting',lang:'sv',createdAt:'2026-10-21T00:00:00.000Z',
    updatedAt:'2026-10-21T00:00:00.000Z'}],
  webhooks:[{id:'hook-1',url:'https://example.invalid/hook',createdAt:'2026-10-21T00:00:00.000Z',thresholdDays:3}],
  dispatchLog:[{key:'hook-1/grant-1',hookId:'hook-1',sentAt:'2026-10-21T00:00:00.000Z'}]
};
test('runtime snapshot preserves populated state and verifies identical recovery',()=>fixture(({base,runtime,file,invoke})=>{
  const raw=JSON.stringify(filled);
  fs.writeFileSync(path.join(runtime,'state.json'),raw,{mode:0o600});
  const create=invoke('create','--runtime-dir',runtime,'--file',file);
  assert.equal(create.status,0,create.stderr);
  assert.match(create.stdout,/SNAPSHOT_PASS/);
  assert.equal(fs.statSync(file).mode & 0o777,0o600);
  assert.ok(!fs.readFileSync(file,'utf8').includes('Example AB'),'no plaintext customer data');
  const verify=invoke('verify','--file',file);
  assert.equal(verify.status,0,verify.stderr);
  const dest=path.join(base,'restored');
  const restore=invoke('restore','--file',file,'--destination',dest);
  assert.equal(restore.status,0,restore.stderr);
  assert.equal(fs.readFileSync(path.join(dest,'state.json'),'utf8'),raw);
  assert.equal(fs.statSync(dest).mode & 0o777,0o700);
  assert.equal(fs.statSync(path.join(dest,'state.json')).mode & 0o777,0o600);
  assert.notEqual(invoke('restore','--file',file,'--destination',dest).status,0,'no overwrite');
}));
test('empty runtime must be explicitly opted in for backup and restore',()=>fixture(({base,runtime,file,invoke})=>{
  assert.notEqual(invoke('create','--runtime-dir',runtime,'--file',file).status,0);
  assert.equal(invoke('create','--runtime-dir',runtime,'--file',file,'--allow-empty').status,0);
  assert.notEqual(invoke('verify','--file',file).status,0);
  assert.equal(invoke('verify','--file',file,'--allow-empty').status,0);
  assert.notEqual(invoke('restore','--file',file,'--destination',path.join(base,'restored')).status,0);
  assert.equal(invoke('restore','--file',file,'--destination',path.join(base,'restored'),'--allow-empty').status,0);
}));
test('corruption, lock and backup-only state are fail-closed',()=>fixture(({runtime,file,invoke})=>{
  const primary=path.join(runtime,'state.json');
  fs.writeFileSync(primary,'{invalid', {mode:0o600});
  assert.notEqual(invoke('create','--runtime-dir',runtime,'--file',file).status,0);
  fs.writeFileSync(primary,JSON.stringify(filled),{mode:0o600});
  fs.writeFileSync(primary+'.lock','locked',{mode:0o600});
  assert.notEqual(invoke('create','--runtime-dir',runtime,'--file',file).status,0);
  fs.rmSync(primary+'.lock');
  fs.renameSync(primary,primary+'.bak');
  assert.notEqual(invoke('create','--runtime-dir',runtime,'--file',file).status,0);
}));
test('detects tampered snapshot hash, unsafe state file and symlink',()=>fixture(({runtime,file,invoke})=>{
  const primary=path.join(runtime,'state.json');
  fs.writeFileSync(primary,JSON.stringify(filled),{mode:0o600});
  assert.equal(invoke('create','--runtime-dir',runtime,'--file',file).status,0);
  const payload=JSON.parse(fs.readFileSync(file,'utf8'));
  payload.ciphertext=payload.ciphertext.replace(/^./,payload.ciphertext[0]==='A'?'B':'A');
  fs.writeFileSync(file,JSON.stringify(payload),{mode:0o600});
  assert.notEqual(invoke('verify','--file',file).status,0);
  fs.rmSync(file);
  fs.chmodSync(primary,0o644);
  assert.notEqual(invoke('create','--runtime-dir',runtime,'--file',file).status,0);
  fs.rmSync(primary);
  fs.symlinkSync('/etc/passwd',primary);
  assert.notEqual(invoke('create','--runtime-dir',runtime,'--file',file).status,0);
}));

test('missing, wrong, insecure or linked key must fail closed',()=>fixture(({base,runtime,file,keyFile,invoke})=>{
  const primary=path.join(runtime,'state.json');
  fs.writeFileSync(primary,JSON.stringify(filled),{mode:0o600});
  assert.equal(invoke('create','--runtime-dir',runtime,'--file',file).status,0);
  const wrong=path.join(base,'wrong.key');
  fs.writeFileSync(wrong,crypto.randomBytes(32),{mode:0o600});
  const raw=(...args)=>spawnSync(process.execPath,[script,...args],{encoding:'utf8'});
  assert.notEqual(raw('verify','--file',file,'--key-file',wrong).status,0);
  fs.chmodSync(keyFile,0o644);
  assert.notEqual(invoke('verify','--file',file).status,0);
  fs.chmodSync(keyFile,0o600);
  fs.unlinkSync(keyFile);
  fs.symlinkSync(wrong,keyFile);
  assert.notEqual(invoke('verify','--file',file).status,0);
  fs.unlinkSync(keyFile);
  assert.notEqual(invoke('verify','--file',file).status,0);
}));

test('authenticated snapshot metadata must not be editable',()=>fixture(({runtime,file,invoke})=>{
  const primary=path.join(runtime,'state.json');
  fs.writeFileSync(primary,JSON.stringify(filled),{mode:0o600});
  assert.equal(invoke('create','--runtime-dir',runtime,'--file',file).status,0);
  const envelope=JSON.parse(fs.readFileSync(file,'utf8'));
  envelope.createdAt='2010-01-01T00:00:00.000Z';
  fs.writeFileSync(file,JSON.stringify(envelope),{mode:0o600});
  assert.notEqual(invoke('verify','--file',file).status,0);
}));


test('atomic publication preserves existing backup and cleans partial files',()=>fixture(({base,runtime,file,invoke})=>{
  fs.writeFileSync(path.join(runtime,'state.json'),JSON.stringify(filled),{mode:0o600});
  assert.equal(invoke('create','--runtime-dir',runtime,'--file',file).status,0);
  const first=fs.readFileSync(file);
  assert.doesNotThrow(()=>JSON.parse(first.toString('utf8')));
  assert.equal(fs.statSync(file).mode & 0o777,0o600);
  assert.equal(invoke('verify','--file',file).status,0);
  assert.notEqual(invoke('create','--runtime-dir',runtime,'--file',file).status,0);
  assert.deepEqual(fs.readFileSync(file),first);
  assert.deepEqual(fs.readdirSync(base).filter(x=>x.startsWith('.grants-snapshot-partial-')),[]);
  const link=path.join(base,'link-backup.enc.json');
  fs.symlinkSync(file,link);
  assert.notEqual(invoke('create','--runtime-dir',runtime,'--file',link).status,0);
  assert.equal(fs.readlinkSync(link),file);
  assert.deepEqual(fs.readdirSync(base).filter(x=>x.startsWith('.grants-snapshot-partial-')),[]);
}));
