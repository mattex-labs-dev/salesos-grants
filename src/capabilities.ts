/**
 * Capability flags (T-051) — the reservation HD-014 asked for before any live
 * host wiring.
 *
 * `docs/HD-014-reservations-v1.md` decided on 2026-09-16 that host-facing
 * behaviour is reserved behind `SALESOS_GRANTS_*_ENABLED` flags, **OFF by
 * default**, and that no flag infrastructure existed yet. This module is that
 * infrastructure — one system, one parsing rule, no second mechanism.
 *
 * Rules that matter, and why:
 *
 * - **Default OFF.** Absent, empty or unrecognised values mean "disabled"; a
 *   typo can never silently enable a host-facing path.
 * - **Fail closed and say so.** `assertCapability`/`requireCapability` throw a
 *   `CapabilityDisabledError` that names the exact environment variable, so the
 *   operator sees how to enable it instead of a bare 403.
 * - **Observable, never secret.** Flags carry no secrets; the effective state
 *   and any invalid values are reported by `/health` and the contract endpoint.
 * - **No implicit inheritance.** `runtimeWrites`/`liveDispatch` describe what a
 *   host deployment *allows*; they do not turn `hostAdapter` on by themselves.
 */

/** Every capability this module knows. New names must be additive. */
export const CAPABILITY_NAMES = ['hostAdapter', 'runtimeWrites', 'liveDispatch'] as const;

export type CapabilityName = (typeof CAPABILITY_NAMES)[number];

/** Effective capability state. */
export interface Capabilities {
  /**
   * `salesos-grants` runs embedded in a SalesOS host. Enables the stateless
   * host-adapter port and the host-mode guards on the local demo surface.
   */
  hostAdapter: boolean;
  /**
   * While in host mode, the local runtime write routes (`/v1/companies`,
   * `/v1/applications`, `/v1/webhooks`) stay available. Off by default because
   * the host is the system of record (host contract §4.4/§8 row 4).
   */
  runtimeWrites: boolean;
  /**
   * While in host mode, `POST /v1/reminders/dispatch` may send (not only
   * preview). Off by default: the design document keeps dispatch dry-run until
   * a target, idempotency policy and secret injection path are approved.
   */
  liveDispatch: boolean;
}

/** Environment variable per capability. Stable names — hosts document these. */
export const CAPABILITY_ENV_VARS: Readonly<Record<CapabilityName, string>> = Object.freeze({
  hostAdapter: 'SALESOS_GRANTS_HOST_ADAPTER_ENABLED',
  runtimeWrites: 'SALESOS_GRANTS_RUNTIME_WRITES_ENABLED',
  liveDispatch: 'SALESOS_GRANTS_LIVE_DISPATCH_ENABLED',
});

/** Parsed state of one flag value. `invalid` is disabled, never enabled. */
export type CapabilityValue = 'unset' | 'enabled' | 'disabled' | 'invalid';

const TRUTHY = new Set(['1', 'true', 'yes']);
const FALSY = new Set(['0', 'false', 'no']);

/** Parse one raw flag value. Unrecognised values are `invalid` (→ disabled). */
export function parseCapabilityValue(raw: string | undefined): CapabilityValue {
  if (raw === undefined) return 'unset';
  const value = raw.trim().toLowerCase();
  if (value === '') return 'unset';
  if (TRUTHY.has(value)) return 'enabled';
  if (FALSY.has(value)) return 'disabled';
  return 'invalid';
}

/** One capability with its source, for reporting (no secrets involved). */
export interface CapabilityState {
  name: CapabilityName;
  envVar: string;
  enabled: boolean;
  value: CapabilityValue;
  /** The raw value when it was set; omitted when the variable is absent. */
  raw?: string;
}

/** Parse one capability from an environment-like object. */
export function capabilityState(
  name: CapabilityName,
  env: Record<string, string | undefined> = process.env,
): CapabilityState {
  const envVar = CAPABILITY_ENV_VARS[name];
  const raw = env[envVar];
  const value = parseCapabilityValue(raw);
  return {
    name,
    envVar,
    enabled: value === 'enabled',
    value,
    ...(raw === undefined ? {} : { raw }),
  };
}

/** Resolve every capability. Absent/invalid ⇒ `false` (default OFF). */
export function resolveCapabilities(
  env: Record<string, string | undefined> = process.env,
): Capabilities {
  const state = describeCapabilities(env);
  const enabled = (name: CapabilityName): boolean =>
    state.some((s) => s.name === name && s.enabled);
  return {
    hostAdapter: enabled('hostAdapter'),
    runtimeWrites: enabled('runtimeWrites'),
    liveDispatch: enabled('liveDispatch'),
  };
}

/** Report every capability, in registry order, for `/health` and the CLI. */
export function describeCapabilities(
  env: Record<string, string | undefined> = process.env,
): CapabilityState[] {
  return CAPABILITY_NAMES.map((name) => capabilityState(name, env));
}

/**
 * Flags that are set but unreadable. A deployment that wrote
 * `SALESOS_GRANTS_HOST_ADAPTER_ENABLED=maybe` is disabled *and* told about it
 * rather than left guessing why the adapter refuses to start.
 */
export function invalidCapabilityValues(
  env: Record<string, string | undefined> = process.env,
): Array<{ name: CapabilityName; envVar: string; raw?: string }> {
  return describeCapabilities(env)
    .filter((s) => s.value === 'invalid')
    .map((s) => ({ name: s.name, envVar: s.envVar, raw: s.raw }));
}

/** True when the module is embedded in a host (`hostAdapter` capability). */
export function isHostMode(capabilities: Capabilities): boolean {
  return capabilities.hostAdapter;
}

/**
 * Thrown when a host-facing path is used without its capability.
 *
 * `status: 403` keeps the HTTP layer honest without duplicating a mapping table
 * (the server already maps `err.status` onto the response).
 */
export class CapabilityDisabledError extends Error {
  readonly code = 'CAPABILITY_DISABLED';
  readonly capability: CapabilityName;
  readonly envVar: string;
  readonly status = 403;

  constructor(name: CapabilityName) {
    const envVar = CAPABILITY_ENV_VARS[name];
    super(
      `capability '${name}' is disabled: set ${envVar}=1 in the host environment ` +
        '(flags default to OFF; see docs/design/salesos-host-adapter.v1.md)',
    );
    this.name = 'CapabilityDisabledError';
    this.capability = name;
    this.envVar = envVar;
  }
}

/** Throw unless `name` is enabled in `capabilities`. */
export function assertCapability(name: CapabilityName, capabilities: Capabilities): void {
  if (!capabilities[name]) throw new CapabilityDisabledError(name);
}

/** Resolve the environment and throw unless `name` is enabled there. */
export function requireCapability(
  name: CapabilityName,
  env: Record<string, string | undefined> = process.env,
): void {
  assertCapability(name, resolveCapabilities(env));
}
