/**
 * Outbound webhook target policy (T-032b).
 *
 * `POST /v1/webhooks` accepts any absolute `http(s)` URL, and `fireDispatch()`
 * then makes the server POST to it. Inside a host network that is a server-side
 * request forgery primitive: a target that resolves to `127.0.0.1`, an RFC1918
 * address or a cloud metadata endpoint (`169.254.169.254`) turns the sidecar
 * into a proxy for whoever can register a subscription.
 *
 * The Human decision on T-032/D-03 (2026-09-11) was: ship the host allowlist
 * (done, T-041), and leave IP-range blocking until the deployment model is
 * known. This module is the code half of that second part, wired through the
 * one deployment-switch mechanism the repository has (`src/capabilities.ts`)
 * and **OFF by default**, so no existing deployment changes behaviour and no
 * deployment assumption is baked in — the operator turns it on with
 * `SALESOS_GRANTS_WEBHOOK_IP_POLICY=block-private` when the host answer exists.
 *
 * What it does and does not do:
 *
 * - Classification is a pure function of an IP literal: no I/O, fully testable.
 * - Resolution happens through an injectable resolver, so checks/tests need no
 *   external network. On dispatch, the allowed addresses are passed to Node's
 *   `http(s).request` lookup hook: the socket is pinned to the checked address
 *   while the original hostname remains the HTTP Host/TLS validation name.
 * - A host that is explicitly listed in `SALESOS_GRANTS_WEBHOOK_HOSTS` is
 *   exempt: an operator who named an internal hook has said it is intended
 *   (D-03's "private targets are legitimate, but opt-in" reasoning). That
 *   exception has no classified address to pin, but redirects are still refused.
 * - Rejection fails closed: an unresolvable host is refused while the policy is
 *   on, instead of quietly allowing a send.
 */

// The switch vocabulary lives in `src/capabilities.ts` (the repository's single
// deployment-switch mechanism) and is re-exported here for callers that only
// need the webhook policy type.
import { WebhookIpPolicy } from '../capabilities';

export { WEBHOOK_IP_POLICIES, WEBHOOK_IP_POLICY_ENV_VAR } from '../capabilities';
export type { WebhookIpPolicy } from '../capabilities';

/** Where a resolved target falls. Categories exist for the operator message. */
export type AddressCategory =
  | 'public'
  | 'loopback'
  | 'private'
  | 'link-local'
  | 'metadata'
  | 'cgnat'
  | 'unique-local'
  | 'unspecified'
  | 'multicast'
  | 'reserved'
  | 'documentation'
  | 'benchmarking'
  | 'invalid';

export interface AddressVerdict {
  address: string;
  blocked: boolean;
  category: AddressCategory;
  reason: string;
}

/** Resolve a hostname to every address it currently maps to. */
export type WebhookResolver = (hostname: string) => Promise<string[]>;

export interface TargetPolicyOptions {
  policy: WebhookIpPolicy;
  /** Hosts that are allowed even when they resolve into a blocked range. */
  allowlist?: readonly string[];
  resolver?: WebhookResolver;
  /** Bound on resolution when the policy is on. */
  timeoutMs?: number;
}

export type TargetCheck =
  | { allowed: true; addresses?: string[] }
  | { allowed: false; reason: string; blocked: AddressVerdict[] };

export const WEBHOOK_RESOLVE_TIMEOUT_MS = 3_000;

// --------------------------------------------------------------- classification

function parseIpv4(text: string): number[] | null {
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(text);
  if (!match) return null;
  const octets = match.slice(1).map((part) => Number(part));
  if (octets.some((value) => !Number.isInteger(value) || value < 0 || value > 255)) return null;
  // Reject leading zeros ("010.0.0.1"): some resolvers read them as octal, which
  // would let a blocked address be written in a form this classifier misses.
  if (match.slice(1).some((part) => part.length > 1 && part.startsWith('0'))) return null;
  return octets;
}

function ipv4FromNumber(value: number): string {
  return [24, 16, 8, 0].map((shift) => (value >>> shift) & 0xff).join('.');
}

/** Groups of 16 bits for an IPv6 literal, or null when it is not one. */
function parseIpv6(text: string): number[] | null {
  const withoutZone = text.split('%')[0].toLowerCase();
  if (!withoutZone.includes(':')) return null;

  // A trailing dotted quad (`::ffff:192.168.0.1`, `64:ff9b::1.2.3.4`) becomes two
  // hex groups *in place*, so the compression marker and the group count stay
  // exactly as written. Substituting rather than slicing keeps `X::a.b.c.d`
  // parseable — the naive "strip one colon" version silently lost the `::` and
  // reported a NAT64 metadata target as `invalid`.
  let body = withoutZone;
  const dotted = /^(.*:)(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/.exec(withoutZone);
  if (dotted) {
    const octets = parseIpv4(dotted[2]);
    if (!octets) return null;
    const groups = [(octets[0] << 8) | octets[1], (octets[2] << 8) | octets[3]]
      .map((group) => group.toString(16))
      .join(':');
    body = dotted[1] + groups;
  }

  const halves = body.split('::');
  if (halves.length > 2) return null;
  const toGroups = (part: string): number[] | null => {
    if (part === '') return [];
    const groups: number[] = [];
    for (const piece of part.split(':')) {
      if (!/^[0-9a-f]{1,4}$/.test(piece)) return null;
      groups.push(Number.parseInt(piece, 16));
    }
    return groups;
  };
  const left = toGroups(halves[0]);
  const right = toGroups(halves.length === 2 ? halves[1] : '');
  if (!left || !right) return null;

  const explicit = left.length + right.length;
  if (explicit > 8) return null;
  if (halves.length === 1 && explicit !== 8) return null;
  const zeros = new Array(8 - explicit).fill(0);
  return halves.length === 2 ? [...left, ...zeros, ...right] : left;
}

function classifyNumber(octets: number[], address: string): AddressVerdict {
  const [a, b, c, d] = octets;
  const verdict = (blocked: boolean, category: AddressCategory, reason: string): AddressVerdict =>
    ({ address, blocked, category, reason });

  if (a === 0) return verdict(true, 'unspecified', 'this-network block 0.0.0.0/8');
  if (a === 10) return verdict(true, 'private', 'RFC1918 10.0.0.0/8');
  if (a === 100 && b >= 64 && b <= 127) return verdict(true, 'cgnat', 'carrier-grade NAT 100.64.0.0/10');
  if (a === 127) return verdict(true, 'loopback', 'loopback 127.0.0.0/8');
  if (a === 169 && b === 254) {
    return `${a}.${b}.${c}.${d}` === '169.254.169.254'
      ? verdict(true, 'metadata', 'cloud metadata endpoint 169.254.169.254')
      : verdict(true, 'link-local', 'link-local 169.254.0.0/16');
  }
  if (a === 172 && b >= 16 && b <= 31) return verdict(true, 'private', 'RFC1918 172.16.0.0/12');
  if (a === 192 && b === 0 && c === 0) return verdict(true, 'reserved', 'IETF protocol assignments 192.0.0.0/24');
  if (a === 192 && b === 0 && c === 2) return verdict(true, 'documentation', 'TEST-NET-1 192.0.2.0/24');
  if (a === 192 && b === 88 && c === 99) return verdict(true, 'reserved', '6to4 relay anycast 192.88.99.0/24');
  if (a === 192 && b === 168) return verdict(true, 'private', 'RFC1918 192.168.0.0/16');
  if (a === 198 && (b === 18 || b === 19)) return verdict(true, 'benchmarking', 'benchmarking 198.18.0.0/15');
  if (a === 198 && b === 51 && c === 100) return verdict(true, 'documentation', 'TEST-NET-2 198.51.100.0/24');
  if (a === 203 && b === 0 && c === 113) return verdict(true, 'documentation', 'TEST-NET-3 203.0.113.0/24');
  if (a >= 224 && a <= 239) return verdict(true, 'multicast', 'multicast 224.0.0.0/4');
  if (a >= 240) return verdict(true, 'reserved', 'reserved 240.0.0.0/4 (incl. broadcast)');
  return verdict(false, 'public', 'public address');
}

function classifyGroups(groups: number[], address: string): AddressVerdict {
  const verdict = (blocked: boolean, category: AddressCategory, reason: string): AddressVerdict =>
    ({ address, blocked, category, reason });

  const embeddedIpv4 = (offset: number): string =>
    `${groups[offset] >> 8}.${groups[offset] & 0xff}.${groups[offset + 1] >> 8}.${groups[offset + 1] & 0xff}`;

  const isZero = (from: number, to: number): boolean => {
    for (let i = from; i < to; i++) if (groups[i] !== 0) return false;
    return true;
  };
  const isZeroExceptLast = (last: number): boolean => {
    for (let i = 0; i < 8; i++) if (i !== last && groups[i] !== 0) return false;
    return true;
  };

  // IPv4-mapped ::ffff:0:0/96 and NAT64 64:ff9b::/96 / 6to4 2002::/16 carry an
  // IPv4 address; classifying the embedded value is what closes the obvious
  // "reach a private host through an IPv6 literal" bypass.
  if (isZero(0, 5) && groups[5] === 0xffff) {
    return classifyNumber(parseIpv4(embeddedIpv4(6))!, `${address} (IPv4-mapped)`);
  }
  if (isZero(0, 6) && groups[6] === 0 && groups[7] === 0) return verdict(true, 'unspecified', 'unspecified ::');
  if (isZeroExceptLast(7) && groups[7] === 1) return verdict(true, 'loopback', 'loopback ::1');
  if (isZero(0, 6)) return verdict(true, 'reserved', 'deprecated IPv4-compatible IPv6 address ::/96');
  if (groups[0] === 0x64 && groups[1] === 0xff9b && groups[2] === 1) {
    return verdict(true, 'reserved', 'local-use translation 64:ff9b:1::/48');
  }
  if (groups[0] === 0x64 && groups[1] === 0xff9b && isZero(2, 6)) {
    return classifyNumber(parseIpv4(embeddedIpv4(6))!, `${address} (NAT64)`);
  }
  if (groups[0] === 0x2001 && groups[1] <= 0x01ff) {
    return verdict(true, 'reserved', 'IETF protocol assignments 2001::/23');
  }
  if (groups[0] === 0x2002) {
    const inner = parseIpv4(embeddedIpv4(1))!;
    const innerVerdict = classifyNumber(inner, `${address} (6to4)`);
    if (innerVerdict.blocked) return innerVerdict;
  }
  if (groups[0] === 0x0100 && groups[1] === 0 && groups[2] === 0 && groups[3] === 1) {
    return verdict(true, 'reserved', 'dummy IPv6 prefix 100:0:0:1::/64');
  }
  if (groups[0] === 0x0100 && isZero(1, 4)) return verdict(true, 'reserved', 'discard-only 100::/64');
  if (groups[0] === 0x2001 && groups[1] === 0x0db8) return verdict(true, 'documentation', 'documentation 2001:db8::/32');
  if (groups[0] === 0x3fff && (groups[1] & 0xf000) === 0) {
    return verdict(true, 'documentation', 'documentation 3fff::/20');
  }
  if (groups[0] === 0x5f00) return verdict(true, 'reserved', 'segment-routing identifiers 5f00::/16');
  if ((groups[0] & 0xfe00) === 0xfc00) {
    const isMetadata = groups[0] === 0xfd00 && groups[1] === 0x0ec2 && isZero(2, 7) && groups[7] === 0x0254;
    return isMetadata
      ? verdict(true, 'metadata', 'cloud metadata endpoint fd00:ec2::254')
      : verdict(true, 'unique-local', 'unique local fc00::/7');
  }
  if ((groups[0] & 0xffc0) === 0xfe80) return verdict(true, 'link-local', 'link-local fe80::/10');
  if ((groups[0] & 0xff00) === 0xff00) return verdict(true, 'multicast', 'multicast ff00::/8');
  return verdict(false, 'public', 'public address');
}

/** Classify one IP literal. Pure: no DNS, no network, no environment. */
export function classifyAddress(address: string): AddressVerdict {
  const text = address.trim();
  const ipv4 = parseIpv4(text);
  if (ipv4) return classifyNumber(ipv4, ipv4FromNumber((ipv4[0] << 24 | ipv4[1] << 16 | ipv4[2] << 8 | ipv4[3]) >>> 0));
  const ipv6 = parseIpv6(text);
  if (ipv6) return classifyGroups(ipv6, text);
  return { address: text, blocked: true, category: 'invalid', reason: 'not an IP address' };
}

/** True when the literal looks like an IPv4/IPv6 address (so no DNS is needed). */
export function isIpLiteral(host: string): boolean {
  return parseIpv4(host.trim()) !== null || parseIpv6(host.trim()) !== null;
}

// ------------------------------------------------------------------ the policy

/**
 * Decide whether one webhook URL may be contacted.
 *
 * Order matters: an explicit allowlist entry wins (the operator named the host),
 * then the policy. With `policy: 'off'` nothing is resolved and nothing changes.
 */
export async function checkWebhookTarget(
  url: string,
  options: TargetPolicyOptions,
): Promise<TargetCheck> {
  if (options.policy === 'off') return { allowed: true };

  let hostname: string;
  try {
    hostname = new URL(url).hostname.replace(/^\[|\]$/g, '');
  } catch {
    return { allowed: false, reason: 'not an absolute URL', blocked: [] };
  }
  const host = hostname.toLowerCase();
  if ((options.allowlist ?? []).map((h) => h.toLowerCase()).includes(host)) {
    return { allowed: true };
  }

  let addresses: string[];
  if (isIpLiteral(host)) {
    addresses = [host];
  } else {
    const resolver = options.resolver ?? defaultResolver;
    try {
      addresses = await withTimeout(resolver(host), options.timeoutMs ?? WEBHOOK_RESOLVE_TIMEOUT_MS);
    } catch (err) {
      // Fail closed: while the policy is on, a target we cannot resolve is not sent to.
      return { allowed: false, reason: `could not resolve ${host}: ${(err as Error).message}`, blocked: [] };
    }
  }
  if (!addresses.length) {
    return { allowed: false, reason: `${host} resolved to no address`, blocked: [] };
  }

  const verdicts = addresses.map((address) => classifyAddress(address));
  const blocked = verdicts.filter((verdict) => verdict.blocked);
  if (blocked.length) {
    const summary = blocked.map((v) => `${v.address} (${v.reason})`).join(', ');
    return {
      allowed: false,
      // Any blocked address is enough: the connection may pick it.
      reason: `${host} resolves to a blocked address: ${summary}; set SALESOS_GRANTS_WEBHOOK_HOSTS to allow it explicitly`,
      blocked,
    };
  }
  return { allowed: true, addresses };
}

async function defaultResolver(hostname: string): Promise<string[]> {
  const dns = await import('dns');
  const records = await dns.promises.lookup(hostname, { all: true, verbatim: true });
  return records.map((record) => record.address);
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`resolution timed out after ${ms} ms`)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}
