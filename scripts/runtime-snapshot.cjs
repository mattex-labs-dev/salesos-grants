#!/usr/bin/env node
'use strict';
// Offline-only, fail-closed snapshot of Grants runtime JSON; never contacts a service.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { loadRuntime } = require('../lib/persist.js');
const FORMAT = 'salesos-grants-runtime-snapshot/v2';
function stop(msg) { throw new Error(msg); }
function hash(text) { return crypto.createHash('sha256').update(text).digest('hex'); }
function regularOrMissing(p) {
  try {
    const st = fs.lstatSync(p);
    if (!st.isFile() || st.isSymbolicLink()) stop('not a regular file: ' + p);
    if ((st.mode & 0o077) !== 0) stop('insecure file permissions: ' + p);
    return true;
  } catch (e) {
    if (e.code === 'ENOENT') return false;
    throw e;
  }
}
function safeDirectory(p, mustExist) {
  if (!fs.existsSync(p)) {
    if (mustExist) stop('directory does not exist: ' + p);
    fs.mkdirSync(p, { recursive: true, mode: 0o700 });
  }
  const st = fs.lstatSync(p);
  if (!st.isDirectory() || st.isSymbolicLink()) stop('unsafe directory: ' + p);
  if ((st.mode & 0o077) !== 0) stop('directory must have mode 0700: ' + p);
}
// The encryption key is supplied in a 0600 regular file under a 0700
// directory, outside of Git and offsite snapshot artifacts. Never print it.
function readKey(file) {
  if (!file || !regularOrMissing(file)) stop('snapshot requires an existing --key-file');
  safeDirectory(path.dirname(file),true);
  const key=fs.readFileSync(file);
  if(key.length!==32) stop('snapshot key must be exactly 32 binary bytes');
  return key;
}
function encrypt(data,key) {
  const nonce=crypto.randomBytes(12);
  const createdAt=new Date().toISOString();
  const cipher=crypto.createCipheriv('aes-256-gcm',key,nonce);
  cipher.setAAD(Buffer.from(JSON.stringify([FORMAT,2,createdAt]),'utf8'));
  const ciphertext=Buffer.concat([cipher.update(JSON.stringify(data),'utf8'),cipher.final()]);
  return {format:FORMAT,version:2,createdAt,
    nonce:nonce.toString('hex'),tag:cipher.getAuthTag().toString('hex'),
    ciphertext:ciphertext.toString('base64')};
}
function decrypt(envelope,key) {
  if (!envelope || envelope.format!==FORMAT || envelope.version!==2 ||
      !/^[0-9a-f]{24}$/.test(envelope.nonce) ||
      !/^[0-9a-f]{32}$/.test(envelope.tag) ||
      typeof envelope.ciphertext!=='string' ||
      typeof envelope.createdAt!=='string') stop('unsupported or damaged encrypted snapshot');
  try {
    const decipher=crypto.createDecipheriv('aes-256-gcm',key,Buffer.from(envelope.nonce,'hex'));
    decipher.setAAD(Buffer.from(JSON.stringify([FORMAT,2,envelope.createdAt]),'utf8'));
    decipher.setAuthTag(Buffer.from(envelope.tag,'hex'));
    const clear=Buffer.concat([decipher.update(Buffer.from(envelope.ciphertext,'base64')),decipher.final()]);
    return JSON.parse(clear.toString('utf8'));
  } catch (_) {
    stop('snapshot authentication failed (wrong key or tampered ciphertext)');
  }
}
function validateTexts(stateText, backupText, allowEmpty) {
  if (stateText === null && backupText !== null) stop('missing primary with recovery file: manual recovery required');
  if (stateText === null && !allowEmpty) stop('empty runtime requires --allow-empty');
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'grants-snapshot-'));
  fs.chmodSync(scratch, 0o700);
  const previous = process.env.SALESOS_GRANTS_RUNTIME_DIR;
  try {
    for (const [name, text] of [['state.json', stateText], ['state.json.bak', backupText]]) {
      if (text !== null) fs.writeFileSync(path.join(scratch,name), text, {mode:0o600,flag:'wx'});
    }
    process.env.SALESOS_GRANTS_RUNTIME_DIR = scratch;
    const state = loadRuntime();
    if (backupText !== null) {
      // Validate the backup independently rather than trusting only its JSON syntax.
      const other = fs.mkdtempSync(path.join(os.tmpdir(), 'grants-backup-check-'));
      try {
        fs.chmodSync(other,0o700);
        fs.writeFileSync(path.join(other,'state.json'), backupText, {mode:0o600,flag:'wx'});
        process.env.SALESOS_GRANTS_RUNTIME_DIR = other;
        loadRuntime();
      } finally {
        fs.rmSync(other,{recursive:true,force:true});
        process.env.SALESOS_GRANTS_RUNTIME_DIR = scratch;
      }
    }
    return {
      companies: state.companies.length,
      applications: state.applications.length,
      webhooks: state.webhooks.length,
      dispatchLog: state.dispatchLog.length
    };
  } finally {
    if (previous === undefined) delete process.env.SALESOS_GRANTS_RUNTIME_DIR;
    else process.env.SALESOS_GRANTS_RUNTIME_DIR = previous;
    fs.rmSync(scratch,{recursive:true,force:true});
  }
}
function snapshotValid(obj, allowEmpty) {
  if (!obj || obj.version !== 1) stop('unsupported snapshot payload version');
  if (typeof obj.stateText !== 'string' && obj.stateText !== null) stop('invalid state text');
  if (typeof obj.backupText !== 'string' && obj.backupText !== null) stop('invalid backup text');
  if (obj.stateSHA256 !== (obj.stateText === null ? null : hash(obj.stateText))) stop('primary SHA256 mismatch');
  if (obj.backupSHA256 !== (obj.backupText === null ? null : hash(obj.backupText))) stop('backup SHA256 mismatch');
  const counts = validateTexts(obj.stateText,obj.backupText,allowEmpty);
  if (JSON.stringify(counts) !== JSON.stringify(obj.counts)) stop('snapshot metadata counts mismatch');
  return counts;
}
// Publish a complete, fsync'd snapshot under a new name, without ever
// overwriting existing data. The hardlink is an atomic no-clobber step on
// the same filesystem; a crash before it leaves only a private temp file.
function publishSnapshot(file, raw) {
  const parent=path.dirname(file);
  const temporary=path.join(parent,'.grants-snapshot-partial-'+
    process.pid+'-'+crypto.randomBytes(12).toString('hex'));
  let fd;
  try {
    fd=fs.openSync(temporary,'wx',0o600);
    fs.writeFileSync(fd,raw,{encoding:'utf8'});
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd=undefined;
    fs.linkSync(temporary,file);
    fs.unlinkSync(temporary);
    const dirfd=fs.openSync(parent,'r');
    try { fs.fsyncSync(dirfd); } finally { fs.closeSync(dirfd); }
  } finally {
    if(fd!==undefined) fs.closeSync(fd);
    if(fs.existsSync(temporary)) fs.unlinkSync(temporary);
  }
}
function readSnapshot(file,allowEmpty,key) {
  if (!regularOrMissing(file)) stop('snapshot does not exist');
  if (fs.statSync(file).size > 100_000_000) stop('snapshot exceeds size limit');
  const envelope=JSON.parse(fs.readFileSync(file,'utf8'));
  const obj=decrypt(envelope,key);
  const counts=snapshotValid(obj,allowEmpty);
  return {obj,counts};
}
function parse(argv) {
  const [command,...rest]=argv;
  const opts={};
  for(let i=0;i<rest.length;i++) {
    if(rest[i]==='--allow-empty') opts.allowEmpty=true;
    else if(['--runtime-dir','--file','--destination','--key-file'].includes(rest[i])) {
      if (!rest[i+1]) stop('missing argument: '+rest[i]);
      opts[rest[i].slice(2)]=path.resolve(rest[++i]);
    } else stop('unknown option '+rest[i]);
  }
  return {command,opts};
}
function main() {
  process.umask(0o077);
  const {command,opts}=parse(process.argv.slice(2));
  const key=readKey(opts['key-file'] || process.env.SALESOS_GRANTS_SNAPSHOT_KEY_FILE);
  if (command==='create') {
    if(!opts['runtime-dir'] || !opts.file) stop('create requires --runtime-dir and --file');
    const dir=opts['runtime-dir'], out=opts.file;
    safeDirectory(dir,true);
    if(fs.existsSync(path.join(dir,'state.json.lock'))) stop('runtime lock present, retry later');
    const paths=['state.json','state.json.bak'];
    const texts=paths.map(x=>regularOrMissing(path.join(dir,x))?fs.readFileSync(path.join(dir,x),'utf8'):null);
    const counts=validateTexts(texts[0],texts[1],!!opts.allowEmpty);
    if(fs.existsSync(path.join(dir,'state.json.lock'))) stop('runtime changed: lock appeared');
    for(let i=0;i<paths.length;i++) {
      const p=path.join(dir,paths[i]);
      const newText=regularOrMissing(p)?fs.readFileSync(p,'utf8'):null;
      if(newText!==texts[i]) stop('runtime changed while snapshotting');
    }
    safeDirectory(path.dirname(out),true);
    const obj={format:FORMAT,version:1,createdAt:new Date().toISOString(),
      stateText:texts[0],backupText:texts[1],
      stateSHA256:texts[0]===null?null:hash(texts[0]),
      backupSHA256:texts[1]===null?null:hash(texts[1]),counts};
    const envelope=encrypt(obj,key);
    const raw=JSON.stringify(envelope)+'\n';
    // Publish atomically with O_EXCL+hardlink and fsync; never replace live data.
    publishSnapshot(out,raw);
    console.log('SNAPSHOT_PASS', JSON.stringify(counts),'SHA256='+hash(raw));
  } else if(command==='verify') {
    if(!opts.file) stop('verify requires --file');
    const {counts}=readSnapshot(opts.file,!!opts.allowEmpty,key);
    console.log('SNAPSHOT_VERIFY_PASS',JSON.stringify(counts));
  } else if(command==='restore') {
    if(!opts.file || !opts.destination) stop('restore requires --file and --destination');
    const {obj,counts}=readSnapshot(opts.file,!!opts.allowEmpty,key);
    const dir=opts.destination;
    // Do not accept an existing live directory. Even an empty one could be a mount.
    if(fs.existsSync(dir)) stop('destination already exists; restore only into a new path');
    safeDirectory(path.dirname(dir),true);
    fs.mkdirSync(dir,{mode:0o700});
    try {
      if(obj.stateText!==null) fs.writeFileSync(path.join(dir,'state.json'),obj.stateText,{flag:'wx',mode:0o600});
      if(obj.backupText!==null) fs.writeFileSync(path.join(dir,'state.json.bak'),obj.backupText,{flag:'wx',mode:0o600});
      const actual=validateTexts(obj.stateText,obj.backupText,!!opts.allowEmpty);
      if(JSON.stringify(actual)!==JSON.stringify(counts)) stop('restored counts mismatch');
    } catch(e) { fs.rmSync(dir,{recursive:true,force:true}); throw e; }
    console.log('SNAPSHOT_RESTORE_PASS',JSON.stringify(counts));
  } else stop('usage: create --runtime-dir DIR --file FILE --key-file KEY | verify --file FILE --key-file KEY | restore --file FILE --destination NEWDIR --key-file KEY [--allow-empty]');
}
try { main(); } catch(e) { console.error('SNAPSHOT_FAIL:',e.message); process.exitCode=1; }
