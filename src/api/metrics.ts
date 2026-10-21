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
 * Route labels never contain identifiers: `routeLabel()` maps declared paths
 * to templates and buckets unknown paths without echoing arbitrary segments,
 * so a customer id in a URL cannot leak into logs or metrics.
 */

import { ROUTES } from './routes';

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

const ROUTE_TEMPLATES = [...new Set(ROUTES.map((route) => route.path))].map((route) =>
  route.split('/').filter(Boolean),
);
const STATIC_ROOT_PATHS = new Set(['/', '/app', '/console', '/index.html', '/app.js', '/styles.css']);

/**
 * Map a request path to its declared route template, replacing parameters with
 * `*`. Unknown paths are bucketed without echoing arbitrary segments, and
 * static assets share one label, so identifiers cannot enter logs or metrics.
 */
export function routeLabel(pathname: string): string {
  const pathOnly = pathname.split('?')[0] || '/';
  const segments = pathOnly.split('/').filter(Boolean);
  const template = ROUTE_TEMPLATES.find((candidate) =>
    candidate.length === segments.length && candidate.every((segment, index) =>
      /^\{[^{}]+\}$/.test(segment) || segment === segments[index],
    ),
  );
  if (template) {
    return `/${template.map((segment) => /^\{[^{}]+\}$/.test(segment) ? '*' : segment).join('/')}`;
  }
  if (STATIC_ROOT_PATHS.has(pathOnly)) return pathOnly;
  if (pathOnly === '/v1' || pathOnly.startsWith('/v1/')) return '/v1/*';
  if (pathOnly === '/assets' || pathOnly.startsWith('/assets/')) return '/assets/*';
  return '*';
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
