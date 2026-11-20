import * as fs from 'fs';
import * as path from 'path';
import { ApplicationRecord, CompanyProfile, DispatchRecord, WebhookSubscription } from './types';
import { loadDataDir } from './catalog';
import { requireProfileIdentity, stripNullProfileFields } from './profile';

export const RUNTIME_STATE_VERSION = 1 as const;

export interface RuntimeState {
  /** Absent legacy files are accepted and normalized to version 1 on load. */
  version: typeof RUNTIME_STATE_VERSION;
  companies: CompanyProfile[];
  applications: ApplicationRecord[];
  webhooks: WebhookSubscription[];
  /** Delivered webhook reminders, so a repeated dispatch does not resend them (T-044). */
  dispatchLog: DispatchRecord[];
}

/**
 * Bound on the dedup log: one entry per (hook, grant, closing date), so a few
 * thousand entries cover years of dispatches. Oldest entries are dropped first.
 */
export const MAX_DISPATCH_LOG_ENTRIES = 2_000;

export type RuntimeStateErrorCode =
  | 'RUNTIME_STATE_CORRUPT'
  | 'RUNTIME_STATE_UNSUPPORTED'
  | 'RUNTIME_STATE_LOCKED'
  | 'RUNTIME_STATE_RECOVERY_REQUIRED'
  | 'RUNTIME_STATE_RECOVERY_UNAVAILABLE'
  | 'RUNTIME_STATE_RECOVERY_NOT_NEEDED';

export class RuntimeStateError extends Error {
  readonly code: RuntimeStateErrorCode;
  readonly recoveryAvailable: boolean;

  constructor(code: RuntimeStateErrorCode, message: string, recoveryAvailable = false) {
    super(message);
    this.name = 'RuntimeStateError';
    this.code = code;
    this.recoveryAvailable = recoveryAvailable;
  }
}

const EMPTY: RuntimeState = {
  version: RUNTIME_STATE_VERSION,
  companies: [],
  applications: [],
  webhooks: [],
  dispatchLog: [],
};

const PIPELINE_STATUSES = new Set([
  'identified',
  'reviewing',
  'drafting',
  'submitted',
  'awarded',
  'rejected',
  'withdrawn',
]);
const LANGS = new Set(['sv', 'en']);
const LOCK_TIMEOUT_MS = 5_000;
const LOCK_STALE_MS = 120_000;
const WAIT_BUFFER = new Int32Array(new SharedArrayBuffer(4));
let tempSequence = 0;

type UnknownRecord = Record<string, unknown>;

function emptyRuntime(): RuntimeState {
  return { ...EMPTY, companies: [], applications: [], webhooks: [], dispatchLog: [] };
}

function isRecord(value: unknown): value is UnknownRecord {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function validationError(problem: string): never {
  throw new RuntimeStateError('RUNTIME_STATE_CORRUPT', `invalid runtime state: ${problem}`);
}

function validateUniqueIds(items: unknown[], collection: string): void {
  const seen = new Set<string>();
  items.forEach((item, index) => {
    if (!isRecord(item) || !isNonEmptyString(item.id)) {
      validationError(`${collection}[${index}].id must be a non-empty string`);
    }
    if (seen.has(item.id)) validationError(`${collection} contains duplicate id '${item.id}'`);
    seen.add(item.id);
  });
}

function validateCompany(value: unknown, index: number): void {
  if (!isRecord(value)) validationError(`companies[${index}] must be an object`);
  for (const field of ['id', 'name', 'country']) {
    if (!isNonEmptyString(value[field])) validationError(`companies[${index}].${field} must be a non-empty string`);
  }
  try {
    requireProfileIdentity(value);
  } catch (error) {
    validationError(`companies[${index}] is invalid: ${(error as Error).message}`);
  }
}

function validateApplication(value: unknown, index: number): void {
  if (!isRecord(value)) validationError(`applications[${index}] must be an object`);
  for (const field of ['id', 'companyId', 'grantId', 'createdAt', 'updatedAt']) {
    if (!isNonEmptyString(value[field])) validationError(`applications[${index}].${field} must be a non-empty string`);
  }
  if (!PIPELINE_STATUSES.has(String(value.status))) {
    validationError(`applications[${index}].status is unsupported`);
  }
  if (!LANGS.has(String(value.lang))) validationError(`applications[${index}].lang must be sv or en`);
  if (value.requestedSEK !== undefined && (typeof value.requestedSEK !== 'number' || !Number.isFinite(value.requestedSEK) || value.requestedSEK < 0)) {
    validationError(`applications[${index}].requestedSEK must be a finite non-negative number`);
  }
  if (value.checklist !== undefined) {
    if (!Array.isArray(value.checklist)) validationError(`applications[${index}].checklist must be an array`);
    const seenChecklistIds = new Set<string>();
    value.checklist.forEach((item, checklistIndex) => {
      if (!isRecord(item) || !isNonEmptyString(item.id) || typeof item.done !== 'boolean' || !isRecord(item.label)) {
        validationError(`applications[${index}].checklist[${checklistIndex}] is invalid`);
      }
      if (seenChecklistIds.has(item.id)) {
        validationError(`applications[${index}].checklist[${checklistIndex}].id duplicates an earlier checklist item id`);
      }
      seenChecklistIds.add(item.id);
      if (!isNonEmptyString(item.label.sv) || !isNonEmptyString(item.label.en)) {
        validationError(`applications[${index}].checklist[${checklistIndex}].label must have sv and en`);
      }
    });
  }
}

function validateWebhook(value: unknown, index: number): void {
  if (!isRecord(value)) validationError(`webhooks[${index}] must be an object`);
  for (const field of ['id', 'url', 'createdAt']) {
    if (!isNonEmptyString(value[field])) validationError(`webhooks[${index}].${field} must be a non-empty string`);
  }
  const rawUrl = value.url;
  if (!isNonEmptyString(rawUrl)) validationError(`webhooks[${index}].url must be a non-empty string`);
  if (rawUrl.length > 2_048) validationError(`webhooks[${index}].url exceeds 2048 characters`);
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    validationError(`webhooks[${index}].url must be an absolute http(s) URL`);
  }
  if (
    (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') ||
    !parsed.hostname ||
    parsed.username ||
    parsed.password
  ) {
    validationError(`webhooks[${index}].url must be an absolute http(s) URL without credentials`);
  }
  if (typeof value.thresholdDays !== 'number' || !Number.isInteger(value.thresholdDays) || value.thresholdDays < 1 || value.thresholdDays > 365) {
    validationError(`webhooks[${index}].thresholdDays must be an integer between 1 and 365`);
  }
}

/** Validate and normalize a parsed v1 state or the unversioned legacy envelope. */
function normalizeRuntimeState(value: unknown): RuntimeState {
  if (!isRecord(value)) validationError('root must be an object');
  if (value.version !== undefined && value.version !== RUNTIME_STATE_VERSION) {
    throw new RuntimeStateError(
      'RUNTIME_STATE_UNSUPPORTED',
      `unsupported runtime state version ${JSON.stringify(value.version)} (expected ${RUNTIME_STATE_VERSION})`,
    );
  }
  for (const collection of ['companies', 'applications', 'webhooks']) {
    if (!Array.isArray(value[collection])) validationError(`${collection} must be an array`);
  }

  const companies = value.companies as unknown[];
  const applications = value.applications as unknown[];
  const webhooks = value.webhooks as unknown[];
  // Optional: added in T-044, so states written by older builds normalize to [].
  const rawDispatchLog = value.dispatchLog as unknown[] | undefined;
  if (rawDispatchLog !== undefined && !Array.isArray(rawDispatchLog)) {
    validationError('dispatchLog must be an array');
  }
  const dispatchLog = (rawDispatchLog ?? []) as unknown[];
  dispatchLog.forEach(validateDispatchRecord);
  validateUniqueIds(companies, 'companies');
  validateUniqueIds(applications, 'applications');
  validateUniqueIds(webhooks, 'webhooks');
  companies.forEach(validateCompany);
  applications.forEach(validateApplication);
  webhooks.forEach(validateWebhook);

  const applicationKeys = new Set<string>();
  applications.forEach((value, index) => {
    const application = value as UnknownRecord;
    const key = `${application.companyId as string}\u0000${application.grantId as string}`;
    if (applicationKeys.has(key)) {
      validationError(`applications[${index}] duplicates companyId + grantId`);
    }
    applicationKeys.add(key);
  });

  return {
    version: RUNTIME_STATE_VERSION,
    companies: (companies as CompanyProfile[]).map((company) => stripNullProfileFields(company)),
    applications: applications as ApplicationRecord[],
    webhooks: webhooks as WebhookSubscription[],
    dispatchLog: pruneDispatchLog(dispatchLog as DispatchRecord[]),
  };
}

function validateDispatchRecord(value: unknown, index: number): void {
  if (!isRecord(value)) validationError(`dispatchLog[${index}] must be an object`);
  if (typeof value.key !== 'string' || value.key.length === 0) {
    validationError(`dispatchLog[${index}].key must be a non-empty string`);
  }
  if (typeof value.hookId !== 'string' || value.hookId.length === 0) {
    validationError(`dispatchLog[${index}].hookId must be a non-empty string`);
  }
  if (typeof value.sentAt !== 'string' || value.sentAt.length === 0) {
    validationError(`dispatchLog[${index}].sentAt must be a non-empty string`);
  }
}

/** Keep the newest entries; the log is a dedup cache, not an audit trail. */
function pruneDispatchLog(entries: DispatchRecord[]): DispatchRecord[] {
  if (entries.length <= MAX_DISPATCH_LOG_ENTRIES) return entries;
  return entries.slice(entries.length - MAX_DISPATCH_LOG_ENTRIES);
}

export function runtimeDir(): string {
  const override = process.env.SALESOS_GRANTS_RUNTIME_DIR;
  if (override) return override;
  return path.join(loadDataDir(), 'runtime');
}

/**
 * Runtime state can contain customer profile, pipeline and webhook data. Keep
 * the directory private as well as the files: a 0600 state file is not enough
 * if another local user can replace/read the containing path.
 */
function ensureRuntimeDir(): string {
  const dir = runtimeDir();
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  // mkdir's mode is ignored when the directory already exists. Tighten an
  // existing directory on every write so a permissive umask or pre-created
  // volume cannot silently widen the local data boundary.
  fs.chmodSync(dir, 0o700);
  return dir;
}

function runtimeFile(): string {
  return path.join(runtimeDir(), 'state.json');
}

function backupFile(): string {
  return `${runtimeFile()}.bak`;
}

function readStateDocument(file: string): { state: RuntimeState; serialized: string } {
  let serialized: string;
  try {
    serialized = fs.readFileSync(file, 'utf8');
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code ?? 'I/O error';
    throw new RuntimeStateError('RUNTIME_STATE_CORRUPT', `runtime state could not be read (${code})`);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(serialized);
  } catch {
    throw new RuntimeStateError('RUNTIME_STATE_CORRUPT', 'runtime state contains malformed JSON');
  }
  return { state: normalizeRuntimeState(parsed), serialized };
}

function validatedBackupAvailable(): boolean {
  const backup = backupFile();
  if (!fs.existsSync(backup)) return false;
  try {
    readStateDocument(backup);
    return true;
  } catch {
    return false;
  }
}

function loadRuntimeUnlocked(): RuntimeState {
  const file = runtimeFile();
  if (!fs.existsSync(file)) {
    if (fs.existsSync(backupFile())) {
      const recoveryAvailable = validatedBackupAvailable();
      if (recoveryAvailable) {
        throw new RuntimeStateError(
          'RUNTIME_STATE_RECOVERY_REQUIRED',
          'runtime state is missing; a validated backup is available via recoverRuntime()',
          true,
        );
      }
      throw new RuntimeStateError(
        'RUNTIME_STATE_CORRUPT',
        'runtime state is missing and its backup is invalid',
      );
    }
    return emptyRuntime();
  }

  try {
    return readStateDocument(file).state;
  } catch (error) {
    const known = error instanceof RuntimeStateError
      ? error
      : new RuntimeStateError('RUNTIME_STATE_CORRUPT', 'runtime state is invalid');
    const recoveryAvailable = validatedBackupAvailable();
    const suffix = recoveryAvailable ? '; a validated backup is available via recoverRuntime()' : '';
    throw new RuntimeStateError(known.code, `${known.message}${suffix}`, recoveryAvailable);
  }
}

export function loadRuntime(): RuntimeState {
  // Primary replacement is atomic, so readers see either the previous or next
  // complete document. Do not create a lock/directory on read: installed packages
  // may intentionally expose a read-only data tree.
  return loadRuntimeUnlocked();
}

function temporaryPath(target: string): string {
  tempSequence += 1;
  return `${target}.tmp-${process.pid}-${tempSequence}`;
}

function syncDirectoryBestEffort(dir: string): void {
  let fd: number | undefined;
  try {
    fd = fs.openSync(dir, 'r');
    fs.fsyncSync(fd);
  } catch {
    // Directory fsync is unsupported on some platforms. File fsync + atomic rename
    // still provides the strongest portable zero-dependency behavior available.
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

function atomicWrite(target: string, serialized: string): void {
  const tmp = temporaryPath(target);
  let fd: number | undefined;
  try {
    fd = fs.openSync(tmp, 'wx', 0o600);
    fs.writeFileSync(fd, serialized, 'utf8');
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = undefined;
    fs.renameSync(tmp, target);
    syncDirectoryBestEffort(path.dirname(target));
  } catch (error) {
    if (fd !== undefined) fs.closeSync(fd);
    try {
      fs.unlinkSync(tmp);
    } catch {
      // Nothing to clean up if creation/rename never left a temp file.
    }
    throw error;
  }
}

interface LockSnapshot {
  /** Identity of the exact lock file instance a steal proof was made against. */
  dev: number;
  ino: number;
  mtimeMs: number;
  size: number;
  pid: number | undefined;
  ageMs: number;
}

function readLockSnapshot(lock: string): LockSnapshot | undefined {
  let stats: fs.Stats;
  try {
    stats = fs.statSync(lock);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw error;
  }
  let pid: number | undefined;
  try {
    const owner = JSON.parse(fs.readFileSync(lock, 'utf8')) as unknown;
    if (isRecord(owner) && typeof owner.pid === 'number' && Number.isInteger(owner.pid) && owner.pid > 0) {
      pid = owner.pid;
    }
  } catch {
    // Empty or partial content: the creator may still be mid-write. Only the age
    // fallback in lockOwnerIsGone can mark such a lock stealable.
  }
  return {
    dev: stats.dev,
    ino: stats.ino,
    mtimeMs: stats.mtimeMs,
    size: stats.size,
    pid,
    ageMs: Date.now() - stats.mtimeMs,
  };
}

/** A lock may only be stolen when its recorded owner is provably gone. */
function lockOwnerIsGone(snapshot: LockSnapshot): boolean {
  if (snapshot.pid === undefined) return snapshot.ageMs > LOCK_STALE_MS;
  try {
    process.kill(snapshot.pid, 0);
    return false; // Never steal a lock from a live owner, regardless of age.
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'ESRCH';
  }
}

/** True when both snapshots describe the exact same lock file instance. */
function isSameLockInstance(a: LockSnapshot, b: LockSnapshot): boolean {
  return a.dev === b.dev && a.ino === b.ino && a.mtimeMs === b.mtimeMs
    && a.size === b.size && a.pid === b.pid;
}

/** True while the lock path still refers to the file opened as `fd`. */
function lockPathRefersTo(fd: number, lock: string): boolean {
  try {
    const mine = fs.fstatSync(fd);
    const named = fs.statSync(lock);
    return mine.dev === named.dev && mine.ino === named.ino;
  } catch {
    return false;
  }
}

/**
 * Remove the lock only while it still names this process as its owner. A holder
 * whose lock was stolen must not delete the newer owner's lock at release.
 */
function releaseLockIfStillOwned(lock: string): void {
  let owned = false;
  try {
    const owner = JSON.parse(fs.readFileSync(lock, 'utf8')) as unknown;
    owned = isRecord(owner) && owner.pid === process.pid;
  } catch {
    // Unreadable or already removed: leave the path alone either way.
  }
  if (!owned) return;
  try {
    fs.unlinkSync(lock);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
}

/**
 * Serialize a critical section across processes with one exclusive lock file.
 *
 * Protocol (portable POSIX files only; a zero-dependency package has no kernel
 * lock primitive):
 *  1. create the lock exclusively ('wx') and record {pid, acquiredAt};
 *  2. verify the path still refers to the created instance — a waiter whose
 *     steal proof targeted the previous instance may have removed it;
 *  3. steal only the exact file instance whose recorded owner was proven dead,
 *     re-verifying identity immediately before the unlink so a lock that was
 *     released and reacquired by a live owner is never removed;
 *  4. release only a lock that still names this process as owner.
 *
 * Residual exposure is limited to preemption between the final identity check
 * and an unlink, which no portable file operation can close.
 */
function withRuntimeLock<T>(operation: () => T): T {
  const dir = ensureRuntimeDir();
  const lock = `${runtimeFile()}.lock`;
  const deadline = Date.now() + LOCK_TIMEOUT_MS;
  let fd: number | undefined;

  while (fd === undefined) {
    if (Date.now() >= deadline) {
      throw new RuntimeStateError('RUNTIME_STATE_LOCKED', 'runtime state is busy; retry the operation');
    }
    try {
      const opened = fs.openSync(lock, 'wx', 0o600);
      let verified = false;
      try {
        fs.writeFileSync(opened, JSON.stringify({ pid: process.pid, acquiredAt: new Date().toISOString() }), 'utf8');
        fs.fsyncSync(opened);
        verified = lockPathRefersTo(opened, lock);
      } catch (error) {
        // This call created the file, so clean it up unless the path already
        // points at a different instance.
        try {
          if (lockPathRefersTo(opened, lock)) fs.unlinkSync(lock);
        } catch {
          /* preserve the acquisition error */
        }
        throw error;
      } finally {
        if (!verified) fs.closeSync(opened);
      }
      if (!verified) {
        // The just-created lock was removed between creation and verification.
        // No critical section has started, so retrying is safe.
        continue;
      }
      fd = opened;
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code !== 'EEXIST') throw error;
      const stale = readLockSnapshot(lock);
      if (stale === undefined) continue; // Released between open and stat; retry now.
      if (lockOwnerIsGone(stale)) {
        // The proof is only valid for the exact instance it was made against.
        // A released-and-reacquired lock is a different instance owned by a
        // live process; removing it would corrupt that critical section.
        const current = readLockSnapshot(lock);
        if (current !== undefined && isSameLockInstance(stale, current)) {
          try {
            fs.unlinkSync(lock);
          } catch (unlinkError) {
            if ((unlinkError as NodeJS.ErrnoException).code !== 'ENOENT') throw unlinkError;
          }
        }
        continue;
      }
      Atomics.wait(WAIT_BUFFER, 0, 0, 10);
    }
  }

  try {
    return operation();
  } finally {
    try {
      fs.closeSync(fd);
    } finally {
      releaseLockIfStillOwned(lock);
    }
  }
}

function saveRuntimeUnlocked(input: RuntimeState): RuntimeState {
  const state = normalizeRuntimeState(input);
  const dir = ensureRuntimeDir();
  const file = runtimeFile();
  const backup = backupFile();
  const serialized = `${JSON.stringify(state, null, 2)}\n`;

  let backupContents = serialized;
  if (fs.existsSync(file)) {
    // Never rotate malformed bytes into the recovery file or overwrite a state
    // that changed/corrupted outside this transaction.
    backupContents = readStateDocument(file).serialized;
  } else if (fs.existsSync(backup)) {
    throw new RuntimeStateError(
      'RUNTIME_STATE_RECOVERY_REQUIRED',
      'runtime state is missing while a backup exists; recover before writing',
      validatedBackupAvailable(),
    );
  }

  // The backup is written first. Any failure before the final rename leaves the
  // current primary file untouched; a first-ever write still has a recovery copy.
  atomicWrite(backup, backupContents);
  atomicWrite(file, serialized);
  return state;
}

export function saveRuntime(state: RuntimeState): void {
  withRuntimeLock(() => {
    saveRuntimeUnlocked(state);
  });
}

/**
 * Explicitly replace a missing/corrupt/unsupported primary with its validated
 * backup. A valid primary is never overwritten accidentally.
 */
export function recoverRuntime(): RuntimeState {
  return withRuntimeLock(() => {
    const file = runtimeFile();
    if (fs.existsSync(file)) {
      let valid = false;
      try {
        readStateDocument(file);
        valid = true;
      } catch {
        valid = false;
      }
      if (valid) {
        throw new RuntimeStateError(
          'RUNTIME_STATE_RECOVERY_NOT_NEEDED',
          'runtime state is valid; recovery was not performed',
        );
      }
    }

    const backup = backupFile();
    if (!fs.existsSync(backup)) {
      throw new RuntimeStateError(
        'RUNTIME_STATE_RECOVERY_UNAVAILABLE',
        'no runtime state backup is available',
      );
    }
    const recovered = readStateDocument(backup).state;
    atomicWrite(file, `${JSON.stringify(recovered, null, 2)}\n`);
    return recovered;
  });
}

interface Mutation<T> {
  value: T;
  changed: boolean;
}

function mutateRuntime<T>(mutator: (state: RuntimeState) => Mutation<T>): T {
  return withRuntimeLock(() => {
    const state = loadRuntimeUnlocked();
    const mutation = mutator(state);
    if (mutation.changed) saveRuntimeUnlocked(state);
    return mutation.value;
  });
}

/** Load seed company profiles shipped under data/companies/*.json. */
export function loadSeedCompanies(dataDir?: string): CompanyProfile[] {
  const dir = path.join(dataDir ?? loadDataDir(), 'companies');
  if (!fs.existsSync(dir)) return [];
  const seen = new Map<string, string>();
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => {
      const file = path.join(dir, f);
      let value: unknown;
      try {
        value = JSON.parse(fs.readFileSync(file, 'utf8'));
      } catch (error) {
        throw new RuntimeStateError(
          'RUNTIME_STATE_CORRUPT',
          `invalid seed company ${f}: malformed JSON (${(error as Error).message})`,
        );
      }
      try {
        const company = requireProfileIdentity(value);
        const previous = seen.get(company.id);
        if (previous) {
          throw new Error(`duplicate company id '${company.id}' also defined in ${previous}`);
        }
        seen.set(company.id, f);
        return company;
      } catch (error) {
        throw new RuntimeStateError(
          'RUNTIME_STATE_CORRUPT',
          `invalid seed company ${f}: ${(error as Error).message}`,
        );
      }
    });
}

/** Seed companies overlaid by runtime edits (runtime wins on id). */
export function listCompanies(): CompanyProfile[] {
  const map = new Map<string, CompanyProfile>();
  for (const c of loadSeedCompanies()) map.set(c.id, c);
  for (const c of loadRuntime().companies) map.set(c.id, c);
  return [...map.values()];
}

export function getCompany(id: string): CompanyProfile | undefined {
  return listCompanies().find((c) => c.id === id);
}

/** Merge one company against the latest runtime (or seed) value under the lock. */
export function updateCompany(
  id: string,
  updater: (current: CompanyProfile | undefined) => CompanyProfile,
): CompanyProfile {
  return mutateRuntime((state) => {
    const index = state.companies.findIndex((candidate) => candidate.id === id);
    const current = index >= 0
      ? state.companies[index]
      : loadSeedCompanies().find((candidate) => candidate.id === id);
    const company = updater(current);
    if (company.id !== id) throw new Error('company updater must preserve id');
    const normalized = requireProfileIdentity(company);
    if (index >= 0) state.companies[index] = normalized;
    else state.companies.push(normalized);
    return { value: normalized, changed: true };
  });
}

export function upsertCompany(company: CompanyProfile): CompanyProfile {
  const normalized = requireProfileIdentity(company);
  return mutateRuntime((state) => {
    const index = state.companies.findIndex((candidate) => candidate.id === normalized.id);
    if (index >= 0) state.companies[index] = normalized;
    else state.companies.push(normalized);
    return { value: normalized, changed: true };
  });
}

export function listApplications(): ApplicationRecord[] {
  return loadRuntime().applications.slice().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function getApplication(id: string): ApplicationRecord | undefined {
  return loadRuntime().applications.find((a) => a.id === id);
}

export function upsertApplication(app: ApplicationRecord): ApplicationRecord {
  // Public library callers bypass the HTTP transport, so persistence repeats the
  // same invariant before a malformed record can reach the runtime document.
  validateApplication(app, 0);
  return mutateRuntime((state) => {
    const index = state.applications.findIndex((candidate) => candidate.id === app.id);
    if (index >= 0) state.applications[index] = app;
    else state.applications.push(app);
    return { value: app, changed: true };
  });
}

export interface ApplicationUpsertResult {
  application: ApplicationRecord;
  created: boolean;
}

/** Atomically create/update the unique company × grant pipeline row. */
export function upsertApplicationForGrant(
  companyId: string,
  grantId: string,
  updater: (current: ApplicationRecord | undefined) => ApplicationRecord,
): ApplicationUpsertResult {
  return mutateRuntime((state) => {
    const index = state.applications.findIndex(
      (candidate) => candidate.companyId === companyId && candidate.grantId === grantId,
    );
    const current = index >= 0 ? state.applications[index] : undefined;
    const application = updater(current);
    if (application.companyId !== companyId || application.grantId !== grantId) {
      throw new Error('application updater must preserve companyId and grantId');
    }
    validateApplication(application, 0);
    if (index >= 0) state.applications[index] = application;
    else state.applications.push(application);
    return { value: { application, created: index < 0 }, changed: true };
  });
}

/** Read and replace one application inside the same locked transaction. */
export function updateApplication(
  id: string,
  updater: (current: ApplicationRecord) => ApplicationRecord,
): ApplicationRecord | undefined {
  return mutateRuntime((state) => {
    const index = state.applications.findIndex((candidate) => candidate.id === id);
    if (index < 0) return { value: undefined, changed: false };
    const updated = updater(state.applications[index]);
    if (updated.id !== id) throw new Error('application updater must preserve id');
    validateApplication(updated, 0);
    state.applications[index] = updated;
    return { value: updated, changed: true };
  });
}

export function deleteApplication(id: string): boolean {
  return mutateRuntime((state) => {
    const next = state.applications.filter((app) => app.id !== id);
    const changed = next.length !== state.applications.length;
    if (changed) state.applications = next;
    return { value: changed, changed };
  });
}

export function listWebhooks(): WebhookSubscription[] {
  return loadRuntime().webhooks.slice();
}

export function upsertWebhook(hook: WebhookSubscription): WebhookSubscription {
  validateWebhook(hook, 0);
  return mutateRuntime((state) => {
    const index = state.webhooks.findIndex((candidate) => candidate.id === hook.id);
    if (index >= 0) state.webhooks[index] = hook;
    else state.webhooks.push(hook);
    return { value: hook, changed: true };
  });
}

export function deleteWebhook(id: string): boolean {
  return mutateRuntime((state) => {
    const next = state.webhooks.filter((hook) => hook.id !== id);
    const changed = next.length !== state.webhooks.length;
    if (changed) state.webhooks = next;
    return { value: changed, changed };
  });
}

export function listDispatchLog(): DispatchRecord[] {
  return loadRuntime().dispatchLog.slice();
}

/**
 * Record delivered dedup keys. Returns the pruned log. Keys are recorded only
 * after a successful POST (see `fireDispatch`), so a failed target is retried
 * on the next run instead of being marked as delivered.
 */
export function recordDispatch(keys: string[], hookId: string, sentAt = new Date()): DispatchRecord[] {
  if (!keys.length) return listDispatchLog();
  const stamped = sentAt.toISOString();
  return mutateRuntime((state) => {
    const known = new Set(state.dispatchLog.map((entry) => entry.key));
    for (const key of keys) {
      if (known.has(key)) continue;
      known.add(key);
      state.dispatchLog.push({ key, hookId, sentAt: stamped });
    }
    state.dispatchLog = pruneDispatchLog(state.dispatchLog);
    return { value: state.dispatchLog.slice(), changed: true };
  });
}

export function newId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
