"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import type {
  DashboardCounters,
  RuntimeEventType,
  StoredManifestDocument,
  ViolationRecord,
} from "@/lib/types";

export default function Dashboard() {
  const [manifest, setManifest] = useState<StoredManifestDocument | null>(null);
  const [violations, setViolations] = useState<ViolationRecord[]>([]);
  const [counters, setCounters] = useState<DashboardCounters>({
    manifestsCreated: 0,
    eventsEvaluated: 0,
    violationsBlocked: 0,
    violationsPromoted: 0,
  });

  // Intent form state
  const [promptInput, setPromptInput] = useState("");
  const [isCompiling, startCompileTransition] = useTransition();

  // Simulation form state
  const [simType, setSimType] = useState<RuntimeEventType>("file");
  const [simTarget, setSimTarget] = useState("/etc/shadow");
  const [isSimulating, setIsSimulating] = useState(false);
  const [simFeedback, setSimFeedback] = useState<{
    allowed: boolean;
    code: string;
    reason: string;
    matchedRule?: string;
  } | null>(null);

  // Promotion state
  const [promotingId, setPromotingId] = useState<string | null>(null);
  const [rePromptText, setRePromptText] = useState("");
  const [isPromoting, setIsPromoting] = useState(false);

  // Status banner state
  const [banner, setBanner] = useState<{
    type: "idle" | "loading" | "success" | "blocked" | "promoted";
    title: string;
    message: string;
  }>({
    type: "idle",
    title: "READY",
    message:
      "Kernvex policy engine active. Compile intent or evaluate runtime events.",
  });

  // Fetch live state from backend
  const refreshData = useCallback(async () => {
    try {
      const [manifestRes, violationsRes, countersRes] = await Promise.all([
        fetch("/api/manifest"),
        fetch("/api/violations"),
        fetch("/api/counters"),
      ]);

      if (manifestRes.ok) {
        const data = await manifestRes.json();
        if (data.latest) setManifest(data.latest);
      }

      if (violationsRes.ok) {
        const vData = await violationsRes.json();
        setViolations(vData);
      }

      if (countersRes.ok) {
        const cData = await countersRes.json();
        setCounters(cData);
      }
    } catch (err) {
      console.error("[Kernvex] Failed to refresh state:", err);
    }
  }, []);

  useEffect(() => {
    refreshData();
  }, [refreshData]);

  // Handle Intent Prompt Submission
  const handleCompileIntent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!promptInput.trim()) return;

    setBanner({
      type: "loading",
      title: "COMPILING INTENT",
      message:
        "Sending natural language intent to Gemini Flash with structured capability schema...",
    });

    startCompileTransition(async () => {
      try {
        const res = await fetch("/api/manifest", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prompt: promptInput }),
        });

        if (!res.ok) {
          const errData = await res.json();
          throw new Error(errData.error || "Compilation failed");
        }

        const newManifest: StoredManifestDocument = await res.json();
        setManifest(newManifest);
        setPromptInput("");

        setBanner({
          type: "success",
          title: "MANIFEST COMPILED",
          message: `Capability manifest v${newManifest.version} generated, validated with Zod, and persisted to MongoDB Atlas.`,
        });

        await refreshData();
      } catch (err) {
        setBanner({
          type: "blocked",
          title: "COMPILATION ERROR",
          message:
            err instanceof Error ? err.message : "Failed to compile intent",
        });
      }
    });
  };

  // Handle Runtime Event Simulation
  const handleSimulateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!simTarget.trim()) return;

    setIsSimulating(true);
    setSimFeedback(null);

    setBanner({
      type: "loading",
      title: "EVALUATING EVENT",
      message: `Evaluating ${simType} access to '${simTarget}' against capability manifest...`,
    });

    try {
      const res = await fetch("/api/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: simType,
          target: simTarget,
          manifestId: manifest?._id,
        }),
      });

      const result = await res.json();

      setSimFeedback({
        allowed: result.allowed,
        code: result.code,
        reason: result.reason,
        matchedRule: result.matchedRule,
      });

      if (!result.allowed) {
        setBanner({
          type: "blocked",
          title: "BLOCKED (EPERM)",
          message: `Operation not permitted: ${result.reason}. Audited to MongoDB Atlas.`,
        });
      } else {
        setBanner({
          type: "success",
          title: "ALLOWED (SUCCESS)",
          message: result.reason,
        });
      }

      await refreshData();
    } catch (err) {
      setBanner({
        type: "blocked",
        title: "SIMULATION ERROR",
        message: err instanceof Error ? err.message : "Request failed",
      });
    } finally {
      setIsSimulating(false);
    }
  };

  // Handle Violation Promotion
  const handlePromoteViolation = async (violationId: string) => {
    if (!rePromptText.trim()) return;

    setIsPromoting(true);
    setBanner({
      type: "loading",
      title: "PROMOTING POLICY",
      message:
        "Sending re-prompt to Gemini Flash to compile versioned delta manifest...",
    });

    try {
      const res = await fetch("/api/promote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          violationId,
          rePrompt: rePromptText,
        }),
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || "Promotion failed");
      }

      const data = await res.json();
      setManifest(data.manifest);
      setPromotingId(null);
      setRePromptText("");

      setBanner({
        type: "promoted",
        title: "PROMOTED",
        message: `Violation remediated! Capability manifest upgraded to v${data.manifest.version}.`,
      });

      await refreshData();
    } catch (err) {
      setBanner({
        type: "blocked",
        title: "PROMOTION ERROR",
        message:
          err instanceof Error ? err.message : "Failed to promote policy",
      });
    } finally {
      setIsPromoting(false);
    }
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col justify-between selection:bg-zinc-800">
      <div className="max-w-5xl mx-auto w-full px-6 py-12 space-y-10">
        {/* Header */}
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-800/80 pb-6">
          <div className="space-y-1">
            <div className="flex items-center gap-3">
              <h1 className="text-xl font-bold font-mono tracking-tight text-white">
                Kernvex
              </h1>
              <span className="text-xs font-mono px-2 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-zinc-400">
                eBPF Policy Engine
              </span>
            </div>
            <p className="text-xs text-zinc-400">
              Intent-to-Kernel Capability Manifest & eBPF Policy Enforcement
              Loop
            </p>
          </div>

          <div className="flex items-center gap-4 text-xs font-mono text-zinc-400">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
              Atlas Connected
            </span>
            <a
              href="/api/metrics"
              target="_blank"
              rel="noreferrer"
              className="text-zinc-400 hover:text-white underline underline-offset-4"
            >
              /api/metrics
            </a>
          </div>
        </header>

        {/* Small Counters Strip */}
        <section className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="p-4 rounded-lg bg-zinc-900/60 border border-zinc-800/80 flex flex-col">
            <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-500">
              Manifests Created
            </span>
            <span className="text-2xl font-mono font-bold text-white mt-1">
              {counters.manifestsCreated}
            </span>
          </div>

          <div className="p-4 rounded-lg bg-zinc-900/60 border border-zinc-800/80 flex flex-col">
            <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-500">
              Events Evaluated
            </span>
            <span className="text-2xl font-mono font-bold text-white mt-1">
              {counters.eventsEvaluated}
            </span>
          </div>

          <div className="p-4 rounded-lg bg-zinc-900/60 border border-zinc-800/80 flex flex-col">
            <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-500">
              Violations Blocked
            </span>
            <span className="text-2xl font-mono font-bold text-rose-400 mt-1">
              {counters.violationsBlocked}
            </span>
          </div>

          <div className="p-4 rounded-lg bg-zinc-900/60 border border-zinc-800/80 flex flex-col">
            <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-500">
              Violations Promoted
            </span>
            <span className="text-2xl font-mono font-bold text-emerald-400 mt-1">
              {counters.violationsPromoted}
            </span>
          </div>
        </section>

        {/* Calm Visual State Banner */}
        <section
          className={`p-4 rounded-lg border text-xs font-mono transition-colors flex items-start justify-between gap-4 ${
            banner.type === "blocked"
              ? "bg-rose-950/30 border-rose-900/80 text-rose-300"
              : banner.type === "promoted"
                ? "bg-emerald-950/30 border-emerald-900/80 text-emerald-300"
                : banner.type === "success"
                  ? "bg-zinc-900 border-emerald-800 text-emerald-300"
                  : banner.type === "loading"
                    ? "bg-zinc-900 border-zinc-700 text-zinc-300"
                    : "bg-zinc-900/40 border-zinc-800 text-zinc-400"
          }`}
        >
          <div className="space-y-1">
            <span className="font-bold uppercase tracking-wider">
              [{banner.title}]
            </span>
            <p className="font-sans text-xs text-zinc-300">{banner.message}</p>
          </div>
          <button
            type="button"
            onClick={() =>
              setBanner({
                type: "idle",
                title: "READY",
                message:
                  "Kernvex policy engine active. Compile intent or evaluate runtime events.",
              })
            }
            className="text-zinc-500 hover:text-zinc-300 text-[11px]"
          >
            Clear
          </button>
        </section>

        {/* Prompt Input Form */}
        <section className="p-6 rounded-lg bg-zinc-900/50 border border-zinc-800/80 space-y-4">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-white">
              Intent Formulation
            </h2>
            <p className="text-xs text-zinc-400">
              Describe application runtime privileges in natural language.
              Kernvex compiles this to a verified kernel capability manifest.
            </p>
          </div>

          <form onSubmit={handleCompileIntent} className="space-y-3">
            <textarea
              value={promptInput}
              onChange={(e) => setPromptInput(e.target.value)}
              placeholder="e.g. Microservice that reads /app/data, makes HTTPS calls to api.github.com:443, connects to MongoDB, and strictly forbids subprocess execution."
              rows={3}
              className="w-full rounded-md bg-zinc-950 border border-zinc-800 p-3 text-sm text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-zinc-600 font-sans resize-none"
            />

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={isCompiling || !promptInput.trim()}
                className="px-4 py-2 rounded text-xs font-medium bg-zinc-100 text-zinc-950 hover:bg-white disabled:bg-zinc-800 disabled:text-zinc-600 transition-colors font-mono"
              >
                {isCompiling
                  ? "Compiling via Gemini..."
                  : "Compile Capability Manifest"}
              </button>
            </div>
          </form>
        </section>

        {/* Live Capability Manifest Viewer */}
        <section className="p-6 rounded-lg bg-zinc-900/50 border border-zinc-800/80 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-zinc-800/60 pb-4">
            <div className="flex items-center gap-3">
              <h2 className="text-sm font-semibold text-white">
                Active Capability Manifest
              </h2>
              <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-zinc-800 text-emerald-400 border border-zinc-700">
                v{manifest?.version ?? 1}
              </span>
            </div>
            <div className="text-xs font-mono text-zinc-400">
              Commit:{" "}
              <code className="text-zinc-200">
                {manifest?.commitSha ?? "c0ffee7"}
              </code>
            </div>
          </div>

          {manifest?.prompt && (
            <div className="p-3 rounded bg-zinc-950/80 border border-zinc-800 text-xs">
              <span className="text-zinc-500 font-mono block mb-1">
                Originating Intent:
              </span>
              <p className="text-zinc-300">{manifest.prompt}</p>
            </div>
          )}

          {manifest ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Allowed Syscalls */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono uppercase text-zinc-400">
                    Allowed Syscalls
                  </span>
                  <span className="text-[11px] font-mono text-zinc-400">
                    {manifest.allowedSyscalls.length} syscalls
                  </span>
                </div>
                <div className="p-3 rounded bg-zinc-950 border border-zinc-800 min-h-[90px] flex flex-wrap gap-1.5 content-start">
                  {manifest.allowedSyscalls.map((sc) => (
                    <span
                      key={sc}
                      className="text-xs font-mono px-2 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-zinc-300"
                    >
                      {sc}
                    </span>
                  ))}
                </div>
              </div>

              {/* Filesystem Prefixes */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono uppercase text-zinc-400">
                    Filesystem Prefixes
                  </span>
                  <span className="text-[11px] font-mono text-zinc-400">
                    {manifest.filesystemPrefixes.length} paths
                  </span>
                </div>
                <div className="p-3 rounded bg-zinc-950 border border-zinc-800 min-h-[90px] flex flex-col gap-1.5">
                  {manifest.filesystemPrefixes.map((p) => (
                    <span
                      key={p}
                      className="text-xs font-mono text-emerald-400 px-2 py-0.5 rounded bg-zinc-900 border border-zinc-800 truncate"
                    >
                      {p}
                    </span>
                  ))}
                </div>
              </div>

              {/* Network Destinations */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono uppercase text-zinc-400">
                    Network Destinations
                  </span>
                  <span className="text-[11px] font-mono text-zinc-400">
                    {manifest.networkDestinations.length} endpoints
                  </span>
                </div>
                <div className="p-3 rounded bg-zinc-950 border border-zinc-800 min-h-[80px] flex flex-col gap-1.5">
                  {manifest.networkDestinations.length > 0 ? (
                    manifest.networkDestinations.map((dest) => (
                      <span
                        key={dest}
                        className="text-xs font-mono text-cyan-400 px-2 py-0.5 rounded bg-zinc-900 border border-zinc-800 truncate"
                      >
                        {dest}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs font-mono text-zinc-400 italic">
                      No network egress permitted (isolated)
                    </span>
                  )}
                </div>
              </div>

              {/* Process Spawn */}
              <div className="space-y-2">
                <span className="text-xs font-mono uppercase text-zinc-400 block">
                  Process Spawn Allowed
                </span>
                <div className="p-4 rounded bg-zinc-950 border border-zinc-800 flex items-center gap-3">
                  <span
                    className={`w-2.5 h-2.5 rounded-full ${
                      manifest.allowProcessSpawn
                        ? "bg-amber-400"
                        : "bg-emerald-500"
                    }`}
                  ></span>
                  <span
                    className={`text-sm font-mono font-bold ${
                      manifest.allowProcessSpawn
                        ? "text-amber-400"
                        : "text-emerald-400"
                    }`}
                  >
                    {manifest.allowProcessSpawn
                      ? "Yes (Subprocess execution permitted)"
                      : "No (Subprocess execution blocked)"}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="p-8 text-center text-xs font-mono text-zinc-500">
              No active manifest loaded.
            </div>
          )}
        </section>

        {/* Runtime Event Simulator */}
        <section className="p-6 rounded-lg bg-zinc-900/50 border border-zinc-800/80 space-y-4">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-white">
              Runtime Event Simulator
            </h2>
            <p className="text-xs text-zinc-400">
              Test eBPF enforcement by dispatching synthetic runtime events
              against the active manifest.
            </p>
          </div>

          <form onSubmit={handleSimulateEvent} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <span className="text-xs font-mono text-zinc-400 block mb-1">
                  Event Type
                </span>
                <div className="grid grid-cols-4 gap-1">
                  {(
                    [
                      "file",
                      "network",
                      "syscall",
                      "process",
                    ] as RuntimeEventType[]
                  ).map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => {
                        setSimType(type);
                        if (type === "file") setSimTarget("/etc/shadow");
                        if (type === "network")
                          setSimTarget("169.254.169.254:80");
                        if (type === "syscall") setSimTarget("ptrace");
                        if (type === "process") setSimTarget("/bin/bash");
                      }}
                      className={`text-xs py-1.5 font-mono uppercase rounded border text-center transition-colors ${
                        simType === type
                          ? "bg-zinc-800 text-white border-zinc-600 font-semibold"
                          : "bg-zinc-950 text-zinc-400 border-zinc-800 hover:border-zinc-700"
                      }`}
                    >
                      {type}
                    </button>
                  ))}
                </div>
              </div>

              <div className="sm:col-span-3">
                <label
                  htmlFor="simTargetInput"
                  className="text-xs font-mono text-zinc-400 block mb-1"
                >
                  Target Resource / Operation
                </label>
                <div className="flex gap-2">
                  <input
                    id="simTargetInput"
                    type="text"
                    value={simTarget}
                    onChange={(e) => setSimTarget(e.target.value)}
                    placeholder="e.g. /etc/shadow or 10.0.0.1:443"
                    className="flex-1 rounded-md bg-zinc-950 border border-zinc-800 px-3 py-1.5 text-xs font-mono text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-zinc-600"
                  />
                  <button
                    type="submit"
                    disabled={isSimulating || !simTarget.trim()}
                    className="px-4 py-1.5 rounded text-xs font-medium bg-zinc-800 hover:bg-zinc-700 text-white border border-zinc-700 transition-colors font-mono"
                  >
                    {isSimulating ? "Evaluating..." : "Evaluate Event"}
                  </button>
                </div>
              </div>
            </div>
          </form>

          {simFeedback && (
            <div
              className={`p-3 rounded border text-xs font-mono ${
                simFeedback.allowed
                  ? "bg-emerald-950/20 border-emerald-900/60 text-emerald-300"
                  : "bg-rose-950/20 border-rose-900/60 text-rose-300"
              }`}
            >
              <div className="flex items-center justify-between font-bold mb-1">
                <span>
                  Result: {simFeedback.code} (
                  {simFeedback.allowed ? "PERMITTED" : "DENIED"})
                </span>
                <span className="uppercase text-zinc-400">[{simType}]</span>
              </div>
              <p className="font-sans text-xs text-zinc-300">
                {simFeedback.reason}
              </p>
            </div>
          )}
        </section>

        {/* Violation Timeline & Promotion Loop */}
        <section className="p-6 rounded-lg bg-zinc-900/50 border border-zinc-800/80 space-y-4">
          <div className="flex items-center justify-between border-b border-zinc-800/60 pb-4">
            <div className="space-y-1">
              <h2 className="text-sm font-semibold text-white">
                Violation Timeline
              </h2>
              <p className="text-xs text-zinc-400">
                Audited blocked events with inline promotion to remediate kernel
                capability policies.
              </p>
            </div>
            <span className="text-xs font-mono text-zinc-400">
              {violations.length} recorded
            </span>
          </div>

          {violations.length === 0 ? (
            <div className="p-8 border border-dashed border-zinc-800/80 rounded-lg text-center text-xs font-mono text-zinc-400">
              No violations recorded yet. Run an event simulation above to test
              kernel enforcement.
            </div>
          ) : (
            <div className="space-y-3">
              {violations.map((v) => (
                <div
                  key={v._id}
                  className="p-4 rounded-lg bg-zinc-950 border border-zinc-800 space-y-2.5"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-mono uppercase px-2 py-0.5 rounded bg-rose-950 border border-rose-800 text-rose-300 font-bold">
                        EPERM BLOCKED
                      </span>
                      <span className="text-xs font-mono text-zinc-400 uppercase">
                        [{v.event.type}]
                      </span>
                      <code className="text-xs font-mono text-white font-semibold">
                        {v.event.target}
                      </code>
                    </div>

                    <div>
                      {v.promoted ? (
                        <span className="text-xs font-mono px-2 py-0.5 rounded bg-emerald-950 border border-emerald-800 text-emerald-300">
                          PROMOTED
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setPromotingId(
                              promotingId === v._id ? null : v._id,
                            );
                            setRePromptText(
                              `Allow ${v.event.type} access to ${v.event.target} for legitimate application operation`,
                            );
                          }}
                          className="text-xs font-sans px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 transition-colors"
                        >
                          {promotingId === v._id
                            ? "Cancel"
                            : "Promote Violation"}
                        </button>
                      )}
                    </div>
                  </div>

                  <p className="text-xs text-zinc-400 font-sans">
                    <span className="text-zinc-400 font-mono">Reason: </span>
                    {v.reason}
                  </p>

                  <div className="flex flex-wrap items-center justify-between text-[11px] text-zinc-400 font-mono pt-2 border-t border-zinc-900">
                    <div>
                      Prompt: <span className="text-zinc-300">{v.prompt}</span>
                    </div>
                    <div>
                      Commit:{" "}
                      <span className="text-zinc-300">{v.commitSha}</span> •{" "}
                      {new Date(v.blockedAt).toLocaleTimeString()}
                    </div>
                  </div>

                  {/* Inline Re-prompt Promotion Box */}
                  {promotingId === v._id && (
                    <div className="mt-3 p-3 rounded bg-zinc-900 border border-zinc-700 space-y-2">
                      <label
                        htmlFor={`rePromptInput-${v._id}`}
                        className="text-xs font-medium text-white block"
                      >
                        Re-prompt to Authorize Capability:
                      </label>
                      <textarea
                        id={`rePromptInput-${v._id}`}
                        value={rePromptText}
                        onChange={(e) => setRePromptText(e.target.value)}
                        rows={2}
                        className="w-full rounded bg-zinc-950 border border-zinc-800 p-2 text-xs text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-zinc-600 font-sans"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setPromotingId(null)}
                          className="px-3 py-1 text-xs text-zinc-400 hover:text-white"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={isPromoting || !rePromptText.trim()}
                          onClick={() => handlePromoteViolation(v._id)}
                          className="px-3 py-1 text-xs rounded bg-emerald-600 hover:bg-emerald-500 text-white font-medium disabled:opacity-50 font-mono"
                        >
                          {isPromoting
                            ? "Compiling Delta..."
                            : "Compile Delta Manifest & Promote"}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Footer */}
      <footer className="border-t border-zinc-900 py-6 text-center text-xs font-mono text-zinc-600">
        Kernvex • Intent-to-Kernel Capability Manifest & eBPF Policy Engine Loop
      </footer>
    </div>
  );
}
