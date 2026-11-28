import {
  DiagConsoleLogger,
  DiagLogLevel,
  diag,
  metrics,
  trace,
} from "@opentelemetry/api";

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    // Configure diagnostic logger
    diag.setLogger(new DiagConsoleLogger(), DiagLogLevel.INFO);

    const tracer = trace.getTracer("kernvex-enforcement-tracer", "1.0.0");
    const meter = metrics.getMeter("kernvex-enforcement-meter", "1.0.0");

    // Initialize core telemetry instruments
    meter.createCounter("kernvex.manifests.created", {
      description:
        "Total capability manifests compiled from natural language intent",
    });

    meter.createCounter("kernvex.events.evaluated", {
      description: "Total runtime events evaluated by the eBPF policy engine",
    });

    meter.createCounter("kernvex.violations.blocked", {
      description:
        "Total security policy violations blocked with EPERM semantics",
    });

    meter.createCounter("kernvex.violations.promoted", {
      description:
        "Total violations remediated through manifest policy promotion",
    });

    const initSpan = tracer.startSpan("kernvex.runtime.initialized");
    initSpan.setAttribute("kernvex.version", "1.0.0");
    initSpan.setAttribute("kernvex.engine", "PureTypeScriptEbpfAdapter");
    initSpan.end();

    console.log(
      "[Kernvex] OpenTelemetry instrumentation initialized successfully.",
    );
  }
}
