/**
 * Kernvex Prometheus Metrics Store
 * Tracks telemetry counters for the intent-to-enforcement loop
 * and formats output according to the Prometheus text exposition standard.
 */

interface MetricsStore {
  manifestsCreated: number;
  eventsEvaluated: number;
  violationsBlocked: number;
  violationsPromoted: number;
}

// In-memory global store to preserve metrics across hot module reloads
const globalForMetrics = globalThis as unknown as {
  kernvexMetricsStore?: MetricsStore;
};

const store: MetricsStore = globalForMetrics.kernvexMetricsStore || {
  manifestsCreated: 1, // Initialized with 1 for the seeded demo manifest
  eventsEvaluated: 0,
  violationsBlocked: 0,
  violationsPromoted: 0,
};

if (process.env.NODE_ENV !== "production") {
  globalForMetrics.kernvexMetricsStore = store;
}

export const metricsStore = {
  incrementManifestsCreated: (count = 1) => {
    store.manifestsCreated += count;
  },
  incrementEventsEvaluated: (count = 1) => {
    store.eventsEvaluated += count;
  },
  incrementViolationsBlocked: (count = 1) => {
    store.violationsBlocked += count;
  },
  incrementViolationsPromoted: (count = 1) => {
    store.violationsPromoted += count;
  },
  getSnapshot: (): MetricsStore => ({
    ...store,
  }),
  renderPrometheusMetrics: (): string => {
    const timestamp = Date.now();
    return [
      "# HELP kernvex_manifests_created_total Total capability manifests generated from intent",
      "# TYPE kernvex_manifests_created_total counter",
      `kernvex_manifests_created_total ${store.manifestsCreated} ${timestamp}`,
      "",
      "# HELP kernvex_events_evaluated_total Total runtime events evaluated by the eBPF policy engine",
      "# TYPE kernvex_events_evaluated_total counter",
      `kernvex_events_evaluated_total ${store.eventsEvaluated} ${timestamp}`,
      "",
      "# HELP kernvex_violations_blocked_total Total runtime policy violations blocked with EPERM",
      "# TYPE kernvex_violations_blocked_total counter",
      `kernvex_violations_blocked_total ${store.violationsBlocked} ${timestamp}`,
      "",
      "# HELP kernvex_violations_promoted_total Total violations resolved via manifest promotion",
      "# TYPE kernvex_violations_promoted_total counter",
      `kernvex_violations_promoted_total ${store.violationsPromoted} ${timestamp}`,
      "",
      "# HELP kernvex_uptime_seconds Time since node process startup",
      "# TYPE kernvex_uptime_seconds gauge",
      `kernvex_uptime_seconds ${Math.floor(process.uptime())}`,
      "",
    ].join("\n");
  },
};
