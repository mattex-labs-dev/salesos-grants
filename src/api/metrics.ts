/**
 * In-process request metrics (T-046).
 *
 * Deliberately small: no dependency, no persistence, no histograms on disk. The
 * correlation id (T-041) answers "what happened to this request", and `/health`
 * answers "is the service able to run"; this answers the only question left —
 * "is it slow, and where". Percentiles are computed over a bounded reservoir of
 * the most recent samples per route, so memory use is constant no matter how
 * long the process runs.
 *
 * Route labels never contain identifiers: `routeLabel()` collapses everything
 * after the second path segment, so a customer id in a URL cannot leak into
 * metrics.
 */

/** Samples kept per route. Higher = more accurate percentiles, more memory. */
export const RESERVOIR_SIZE = 200;

/**
 * Distinct route labels tracked before everything else is bucketed as `*`.
 * Labels are already coarse (`/v1/<resource>` or `/v1/<resource>/*`), but a
 * flood of unknown two-segment paths must not grow this map without bound.
 */
export const MAX_TRACKED_ROUTES = 100;
const OVERFLOW_ROUTE = '*';

export interface RouteMetrics {
  route: string;
  count: number;
  errorCount: number;
  avgMs: number;
  maxMs: number;
  p50Ms: number;
  p95Ms: number;
  /** Number of samples the percentiles were computed from (capped by the reservoir). */
  samples: number;
}

export interface MetricsSnapshot {
  service: string;
  uptimeSeconds: number;
  requests: number;
  /** Requests that answered 5xx since the process started. */
  errors: number;
  routes: RouteMetrics[];
}

interface RouteState {
  count: number;
  errorCount: number;
  totalMs: number;
  maxMs: number;
  samples: number[];
}

/**
 * `/v1/applications/app-123` -> `/v1/applications/*`, `/v1/grants` -> `/v1/grants`,
 * `/some/deep/path` -> `/some/*`. Bounded cardinality, no identifiers in labels.
 */
export function routeLabel(pathname: string): string {
  const segments = pathname.split('/').filter(Boolean);
  if (segments.length <= 1) return `/${segments[0] ?? ''}`;
  if (segments.length === 2) return `/${segments[0]}/${segments[1]}`;
  // Keep the first two segments so `/v1/*` routes stay distinguishable, and
  // collapse the rest — which is exactly where ids live.
  return `/${segments[0]}/${segments[1]}/*`;
}

export function percentile(sorted: number[], fraction: number): number {
  if (!sorted.length) return 0;
  const rank = Math.ceil(fraction * sorted.length);
  const index = Math.min(Math.max(rank - 1, 0), sorted.length - 1);
  return sorted[index];
}

export interface Metrics {
  record(route: string, durationMs: number, status: number): void;
  snapshot(): MetricsSnapshot;
}

export function createMetrics(service = 'salesos-grants'): Metrics {
  const startedAt = Date.now();
  const routes = new Map<string, RouteState>();

  return {
    record(route, durationMs, status) {
      const duration = Number.isFinite(durationMs) && durationMs >= 0 ? durationMs : 0;
      const known = routes.has(route);
      const label = known || routes.size < MAX_TRACKED_ROUTES ? route : OVERFLOW_ROUTE;
      let state = routes.get(label);
      if (!state) {
        state = { count: 0, errorCount: 0, totalMs: 0, maxMs: 0, samples: [] };
        routes.set(label, state);
      }
      state.count += 1;
      state.totalMs += duration;
      if (status >= 500) state.errorCount += 1;
      if (duration > state.maxMs) state.maxMs = duration;
      state.samples.push(duration);
      if (state.samples.length > RESERVOIR_SIZE) state.samples.shift();
    },

    snapshot() {
      const entries: RouteMetrics[] = [...routes.entries()]
        .map(([route, state]) => {
          const sorted = state.samples.slice().sort((a, b) => a - b);
          return {
            route,
            count: state.count,
            errorCount: state.errorCount,
            avgMs: state.count ? Math.round((state.totalMs / state.count) * 100) / 100 : 0,
            maxMs: state.maxMs,
            p50Ms: percentile(sorted, 0.5),
            p95Ms: percentile(sorted, 0.95),
            samples: sorted.length,
          };
        })
        .sort((a, b) => b.count - a.count || a.route.localeCompare(b.route));

      return {
        service,
        uptimeSeconds: Math.round(((Date.now() - startedAt) / 1000) * 100) / 100,
        requests: entries.reduce((sum, e) => sum + e.count, 0),
        errors: entries.reduce((sum, e) => sum + e.errorCount, 0),
        routes: entries,
      };
    },
  };
}
