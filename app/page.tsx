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
  const [manifestHistory, setManifestHistory] = useState<
    StoredManifestDocument[]
  >([]);
  const [violations, setViolations] = useState<ViolationRecord[]>([]);
  const [counters, setCounters] = useState<DashboardCounters>({
    manifestsCreated: 0,
    eventsEvaluated: 0,
    violationsBlocked: 0,
    violationsPromoted: 0,
  });

  // Intent form state
  const [promptInput, setPromptInput] = useState("");
  const [repoInput, setRepoInput] = useState("kernvex/runtime-app");
  const [isCompiling, startCompileTransition] = useTransition();

  // Simulation form state
  const [simType, setSimType] = useState<RuntimeEventType>("file");
  const [simTarget, setSimTarget] = useState("/etc/shadow");
  const [isSimulating, setIsSimulating] = useState(false);
  const [simResult, setSimResult] = useState<{
    allowed: boolean;
    code: string;
    reason: string;
    matchedRule?: string;
    hookSimulated: string;
  } | null>(null);

  // Promotion state
  const [activePromotionId, setActivePromotionId] = useState<string | null>(
    null,
  );
  const [rePromptInput, setRePromptInput] = useState("");
  const [isPromoting, setIsPromoting] = useState(false);

  // Manifest View Mode tab
  const [manifestTab, setManifestTab] = useState<"rules" | "json" | "delta">(
    "rules",
  );

  // Violation timeline search and filter
  const [violationFilter, setViolationFilter] = useState<string>("all");
  const [violationSearch, setViolationSearch] = useState<string>("");

  // Visual status banner state
  const [banner, setBanner] = useState<{
    state: "empty" | "loading" | "success" | "blocked" | "promoted" | "idle";
    label: string;
    description: string;
  }>({
    state: "idle",
    label: "IDLE",
    description:
      "System active. Ready to compile intent or evaluate kernel runtime events.",
  });

  // Load initial data from API
  const fetchData = useCallback(async () => {
    try {
      const [manifestRes, violationsRes, countersRes] = await Promise.all([
        fetch("/api/manifest"),
        fetch("/api/violations"),
        fetch("/api/counters"),
      ]);

      if (manifestRes.ok) {
        const data = await manifestRes.json();
        setManifest(data.latest);
        setManifestHistory(data.history || []);
      }

      if (violationsRes.ok) {
        const violData = await violationsRes.json();
        setViolations(violData);
      }

      if (countersRes.ok) {
        const countData = await countersRes.json();
        setCounters(countData);
      }
    } catch (err) {
      console.error("Failed to load initial data", err);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Handle Intent Prompt Submission
  const handleCompile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promptInput.trim()) return;

    setBanner({
      state: "loading",
      label: "COMPILING INTENT",
      description:
        "Calling Gemini Flash with strict responseSchema to synthesize capability manifest...",
    });

    startCompileTransition(async () => {
      try {
        const res = await fetch("/api/manifest", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            prompt: promptInput,
            repository: repoInput.trim() || "kernvex/runtime-app",
          }),
        });

        if (!res.ok) {
          const errData = await res.json();
          throw new Error(errData.error || "Failed to compile intent");
        }

        const newManifest: StoredManifestDocument = await res.json();
        setManifest(newManifest);
        setManifestHistory((prev) => [newManifest, ...prev]);
        setCounters((prev) => ({
          ...prev,
          manifestsCreated: prev.manifestsCreated + 1,
        }));

        setBanner({
          state: "success",
          label: "MANIFEST COMPILED",
          description: `Capability manifest v${newManifest.version} generated, validated with Zod, and persisted to MongoDB.`,
        });

        setPromptInput("");
      } catch (err) {
        setBanner({
          state: "empty",
          label: "COMPILATION FAILED",
          description:
            err instanceof Error ? err.message : "Error compiling intent",
        });
      }
    });
  };

  // Handle Runtime Event Simulation
  const handleSimulate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!simTarget.trim()) return;

    setIsSimulating(true);
    setSimResult(null);

    const hookName =
      simType === "syscall"
        ? "seccomp(SECCOMP_SET_MODE_FILTER)"
        : simType === "file"
          ? "LSM security_file_open() / VFS"
          : simType === "network"
            ? "eBPF sock_ops / security_socket_connect()"
            : "LSM security_bprm_check() / execve";

    setBanner({
      state: "loading",
      label: "EVALUATING RUNTIME EVENT",
      description: `Evaluating ${simType} target '${simTarget}' via ${hookName}...`,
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

      const data = await res.json();
      setCounters((prev) => ({
        ...prev,
        eventsEvaluated: prev.eventsEvaluated + 1,
        violationsBlocked: !data.allowed
          ? prev.violationsBlocked + 1
          : prev.violationsBlocked,
      }));

      setSimResult({
        allowed: data.allowed,
        code: data.code,
        reason: data.reason,
        matchedRule: data.matchedRule,
        hookSimulated: hookName,
      });

      if (!data.allowed) {
        setBanner({
          state: "blocked",
          label: "BLOCKED (EPERM)",
          description: `Kernel violation intercepted: ${data.reason}. Audited to MongoDB violations collection.`,
        });
        const violRes = await fetch("/api/violations");
        if (violRes.ok) {
          setViolations(await violRes.json());
        }
      } else {
        setBanner({
          state: "success",
          label: "ALLOWED (SUCCESS)",
          description: `Event permitted: ${data.reason}.`,
        });
      }
    } catch (err) {
      setBanner({
        state: "empty",
        label: "SIMULATION ERROR",
        description:
          err instanceof Error ? err.message : "Simulation request failed",
      });
    } finally {
      setIsSimulating(false);
    }
  };

  // Handle Violation Promotion
  const handlePromote = async (violationId: string) => {
    if (!rePromptInput.trim()) return;

    setIsPromoting(true);
    setBanner({
      state: "loading",
      label: "PROMOTING POLICY",
      description: `Re-prompting Gemini Flash to generate delta manifest for violation '${violationId}'...`,
    });

    try {
      const res = await fetch("/api/promote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          violationId,
          rePrompt: rePromptInput,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to promote policy");
      }

      const result = await res.json();
      setManifest(result.manifest);
      setManifestHistory((prev) => [result.manifest, ...prev]);
      setActivePromotionId(null);
      setRePromptInput("");

      const violRes = await fetch("/api/violations");
      if (violRes.ok) {
        setViolations(await violRes.json());
      }

      setCounters((prev) => ({
        ...prev,
        manifestsCreated: prev.manifestsCreated + 1,
        violationsPromoted: prev.violationsPromoted + 1,
      }));

      setBanner({
        state: "promoted",
        label: "PROMOTED",
        description: `Violation remediated! Manifest upgraded to v${result.manifest.version}. Intent to kernel enforcement updated.`,
      });
    } catch (err) {
      setBanner({
        state: "empty",
        label: "PROMOTION FAILED",
        description:
          err instanceof Error ? err.message : "Failed to promote violation",
      });
    } finally {
      setIsPromoting(false);
    }
  };

  // Filtered violations
  const filteredViolations = violations.filter((v) => {
    const matchesType =
      violationFilter === "all"
        ? true
        : violationFilter === "blocked"
          ? !v.promoted
          : violationFilter === "promoted"
            ? v.promoted
            : v.event.type === violationFilter;

    const matchesSearch =
      violationSearch.trim() === "" ||
      v.event.target.toLowerCase().includes(violationSearch.toLowerCase()) ||
      v.reason.toLowerCase().includes(violationSearch.toLowerCase()) ||
      v.commitSha.toLowerCase().includes(violationSearch.toLowerCase());

    return matchesType && matchesSearch;
  });

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 p-6 md:p-10 max-w-7xl mx-auto flex flex-col gap-8">
      {/* Top Header */}
      <header className="border-b border-zinc-800 pb-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-white font-mono">
              Kernvex
            </h1>
            <span className="px-2 py-0.5 text-xs font-mono bg-zinc-800 text-zinc-300 rounded border border-zinc-700">
              Production MVP
            </span>
            <span className="px-2 py-0.5 text-xs font-mono bg-emerald-950 text-emerald-400 rounded border border-emerald-800">
              eBPF Policy Engine Active
            </span>
          </div>
          <p className="text-sm text-zinc-400 mt-1">
            Intent-to-Kernel Capability Manifest & eBPF Policy Enforcement Loop
          </p>
        </div>

        <div className="flex items-center gap-4 text-xs font-mono text-zinc-400">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            <span>Adapter: PureTypeScriptEbpfAdapter</span>
          </div>
          <a
            href="/api/metrics"
            target="_blank"
            rel="noreferrer"
            className="text-zinc-400 hover:text-white underline underline-offset-4"
          >
            Prometheus Metrics
          </a>
        </div>
      </header>

      {/* Counters Strip */}
      <section className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-zinc-900 border border-zinc-800 rounded p-4 flex flex-col">
          <span className="text-xs uppercase tracking-wider text-zinc-400 font-mono">
            Manifests Created
          </span>
          <span className="text-3xl font-mono font-bold text-white mt-1">
            {counters.manifestsCreated}
          </span>
          <span className="text-xs text-zinc-500 mt-1">
            Compiled from intent
          </span>
        </div>

        <div className="bg-zinc-900 border border-zinc-800 rounded p-4 flex flex-col">
          <span className="text-xs uppercase tracking-wider text-zinc-400 font-mono">
            Events Evaluated
          </span>
          <span className="text-3xl font-mono font-bold text-white mt-1">
            {counters.eventsEvaluated}
          </span>
          <span className="text-xs text-zinc-500 mt-1">
            eBPF policy evaluations
          </span>
        </div>

        <div className="bg-zinc-900 border border-zinc-800 rounded p-4 flex flex-col">
          <span className="text-xs uppercase tracking-wider text-zinc-400 font-mono">
            Violations Blocked
          </span>
          <span className="text-3xl font-mono font-bold text-rose-400 mt-1">
            {counters.violationsBlocked}
          </span>
          <span className="text-xs text-rose-400/80 mt-1">
            EPERM denials recorded
          </span>
        </div>

        <div className="bg-zinc-900 border border-zinc-800 rounded p-4 flex flex-col">
          <span className="text-xs uppercase tracking-wider text-zinc-400 font-mono">
            Violations Promoted
          </span>
          <span className="text-3xl font-mono font-bold text-emerald-400 mt-1">
            {counters.violationsPromoted}
          </span>
          <span className="text-xs text-emerald-400/80 mt-1">
            Policy deltas merged
          </span>
        </div>
      </section>

      {/* Visual State Banner */}
      <section
        className={`border rounded p-4 text-sm flex items-start justify-between gap-4 transition-colors ${
          banner.state === "blocked"
            ? "bg-rose-950/40 border-rose-800 text-rose-200"
            : banner.state === "promoted"
              ? "bg-emerald-950/40 border-emerald-800 text-emerald-200"
              : banner.state === "success"
                ? "bg-zinc-900 border-emerald-700 text-emerald-300"
                : banner.state === "loading"
                  ? "bg-zinc-900 border-zinc-700 text-zinc-300"
                  : banner.state === "empty"
                    ? "bg-amber-950/40 border-amber-800 text-amber-200"
                    : "bg-zinc-900/60 border-zinc-800 text-zinc-400"
        }`}
      >
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono font-bold text-xs px-2 py-0.5 rounded bg-zinc-800 uppercase tracking-wider border border-zinc-700">
              {banner.label}
            </span>
            <span className="font-medium text-white">{banner.description}</span>
          </div>
        </div>
        <button
          type="button"
          onClick={() =>
            setBanner({
              state: "idle",
              label: "IDLE",
              description:
                "Ready to compile intent or evaluate kernel runtime events.",
            })
          }
          className="text-xs text-zinc-500 hover:text-zinc-300 font-mono"
        >
          Dismiss
        </button>
      </section>

      {/* Main Grid: Left (Forms) & Right (Viewer + Timeline) */}
      <main className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column (Inputs & Simulation) */}
        <div className="lg:col-span-5 flex flex-col gap-8">
          {/* Prompt Input Form */}
          <section className="bg-zinc-900 border border-zinc-800 rounded p-6 flex flex-col gap-4">
            <div>
              <h2 className="text-base font-semibold text-white">
                Compile Natural Language Intent
              </h2>
              <p className="text-xs text-zinc-400 mt-1">
                Describe application runtime privileges in natural language.
                Kernvex compiles this to a verified kernel capability manifest.
              </p>
            </div>

            <form onSubmit={handleCompile} className="flex flex-col gap-3">
              <div>
                <label
                  htmlFor="repoInput"
                  className="text-xs font-mono text-zinc-400 block mb-1"
                >
                  Target Repository
                </label>
                <input
                  id="repoInput"
                  type="text"
                  value={repoInput}
                  onChange={(e) => setRepoInput(e.target.value)}
                  placeholder="e.g. org/service-name"
                  className="w-full bg-zinc-950 border border-zinc-800 rounded p-2 text-xs font-mono text-zinc-200 placeholder-zinc-600 focus:outline-none focus:border-zinc-600"
                />
              </div>

              <div>
                <label
                  htmlFor="promptInput"
                  className="text-xs font-mono text-zinc-400 block mb-1"
                >
                  Runtime Privilege Intent
                </label>
                <textarea
                  id="promptInput"
                  value={promptInput}
                  onChange={(e) => setPromptInput(e.target.value)}
                  placeholder="e.g., Microservice that reads /app/data, makes HTTPS calls to api.github.com:443, connects to MongoDB, and strictly forbids subprocess execution."
                  rows={4}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded p-3 text-sm text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-zinc-600 font-sans resize-none"
                />
              </div>

              <div className="flex flex-wrap gap-2 text-xs text-zinc-500">
                <span>Templates:</span>
                <button
                  type="button"
                  onClick={() =>
                    setPromptInput(
                      "Data ingestion worker: read and write to /tmp and /app/data, allow outgoing HTTPS to storage.googleapis.com:443, no child processes.",
                    )
                  }
                  className="hover:text-zinc-300 underline"
                >
                  Worker
                </button>
                <span>•</span>
                <button
                  type="button"
                  onClick={() =>
                    setPromptInput(
                      "Web API gateway: bind socket to 0.0.0.0:8080, allow network egress to internal-auth:8443, allow reading /etc/ssl/certs, disallow process spawn.",
                    )
                  }
                  className="hover:text-zinc-300 underline"
                >
                  Gateway
                </button>
                <span>•</span>
                <button
                  type="button"
                  onClick={() =>
                    setPromptInput(
                      "CLI utility: read /app/config, allow executing bash scripts via subprocess spawn, allow all socket syscalls.",
                    )
                  }
                  className="hover:text-zinc-300 underline"
                >
                  CLI Spawner
                </button>
              </div>

              <button
                type="submit"
                disabled={isCompiling || !promptInput.trim()}
                className="mt-2 w-full bg-zinc-100 text-zinc-950 hover:bg-white disabled:bg-zinc-800 disabled:text-zinc-600 font-medium py-2.5 px-4 rounded text-sm transition-colors flex items-center justify-center gap-2"
              >
                {isCompiling ? (
                  <>
                    <span className="w-3.5 h-3.5 border-2 border-zinc-950 border-t-transparent rounded-full animate-spin"></span>
                    <span>Compiling via Gemini Flash...</span>
                  </>
                ) : (
                  <span>Compile Capability Manifest</span>
                )}
              </button>
            </form>
          </section>

          {/* Synthetic Runtime Event Simulator */}
          <section className="bg-zinc-900 border border-zinc-800 rounded p-6 flex flex-col gap-4">
            <div>
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-white">
                  Runtime Event Simulator
                </h2>
                <span className="text-xs font-mono text-zinc-500">
                  lib/enforcer.ts
                </span>
              </div>
              <p className="text-xs text-zinc-400 mt-1">
                Dispatch a synthetic system action against the active capability
                manifest to test eBPF kernel enforcement.
              </p>
            </div>

            <form onSubmit={handleSimulate} className="flex flex-col gap-3">
              <div>
                <span className="text-xs font-mono text-zinc-400 block mb-1">
                  Event Type
                </span>
                <div className="grid grid-cols-4 gap-2">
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
                      className={`text-xs py-1.5 px-2 font-mono uppercase rounded border text-center transition-colors ${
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

              <div>
                <label
                  htmlFor="simTargetInput"
                  className="text-xs font-mono text-zinc-400 block mb-1"
                >
                  Target / Resource Path
                </label>
                <input
                  id="simTargetInput"
                  type="text"
                  value={simTarget}
                  onChange={(e) => setSimTarget(e.target.value)}
                  placeholder="e.g. /etc/shadow or 10.0.0.1:443 or ptrace"
                  className="w-full bg-zinc-950 border border-zinc-800 rounded p-2.5 text-sm font-mono text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-zinc-600"
                />
              </div>

              <div className="flex flex-wrap gap-2 text-xs text-zinc-500">
                <span>Presets:</span>
                <button
                  type="button"
                  onClick={() => {
                    setSimType("file");
                    setSimTarget("/etc/shadow");
                  }}
                  className="hover:text-rose-400 font-mono"
                >
                  [Deny] /etc/shadow
                </button>
                <span>•</span>
                <button
                  type="button"
                  onClick={() => {
                    setSimType("network");
                    setSimTarget("169.254.169.254:80");
                  }}
                  className="hover:text-rose-400 font-mono"
                >
                  [Deny] IMDS
                </button>
                <span>•</span>
                <button
                  type="button"
                  onClick={() => {
                    setSimType("syscall");
                    setSimTarget("ptrace");
                  }}
                  className="hover:text-rose-400 font-mono"
                >
                  [Deny] ptrace
                </button>
                <span>•</span>
                <button
                  type="button"
                  onClick={() => {
                    setSimType("file");
                    setSimTarget("/app/data/app.log");
                  }}
                  className="hover:text-emerald-400 font-mono"
                >
                  [Allow] /app/data
                </button>
              </div>

              <button
                type="submit"
                disabled={isSimulating || !simTarget.trim()}
                className="mt-1 w-full bg-zinc-800 text-zinc-200 hover:bg-zinc-700 hover:text-white font-medium py-2.5 px-4 rounded text-sm transition-colors border border-zinc-700 flex items-center justify-center gap-2"
              >
                {isSimulating ? (
                  <span>Evaluating against eBPF engine...</span>
                ) : (
                  <span>Simulate Runtime Event</span>
                )}
              </button>
            </form>

            {/* Simulation Feedback Card */}
            {simResult && (
              <div
                className={`border rounded p-3 text-xs flex flex-col gap-1.5 font-mono ${
                  simResult.allowed
                    ? "bg-emerald-950/30 border-emerald-800 text-emerald-300"
                    : "bg-rose-950/30 border-rose-800 text-rose-300"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold">
                    Result: {simResult.code} (
                    {simResult.allowed ? "ALLOWED" : "DENIED"})
                  </span>
                  <span className="text-zinc-400 uppercase">[{simType}]</span>
                </div>
                <div className="text-zinc-400 text-[11px]">
                  Hook: {simResult.hookSimulated}
                </div>
                <p className="font-sans text-zinc-200 mt-0.5">
                  {simResult.reason}
                </p>
                {simResult.matchedRule && (
                  <span className="text-zinc-400 mt-0.5">
                    Rule: {simResult.matchedRule}
                  </span>
                )}
              </div>
            )}
          </section>
        </div>

        {/* Right Column (Live Manifest Viewer & Violation Timeline) */}
        <div className="lg:col-span-7 flex flex-col gap-8">
          {/* Live Capability Manifest Viewer */}
          <section className="bg-zinc-900 border border-zinc-800 rounded p-6 flex flex-col gap-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-zinc-800 pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-semibold text-white">
                    Capability Manifest
                  </h2>
                  <span className="px-2 py-0.5 text-xs font-mono font-bold bg-zinc-800 text-emerald-400 rounded border border-zinc-700">
                    v{manifest?.version ?? 1}
                  </span>
                </div>
                <p className="text-xs text-zinc-400 mt-1">
                  Commit:{" "}
                  <code className="text-zinc-300">
                    {manifest?.commitSha ?? "c0ffee7"}
                  </code>{" "}
                  • Repo:{" "}
                  <span className="text-zinc-300">
                    {manifest?.repository ?? "kernvex/demo-service"}
                  </span>
                </p>

                {manifestHistory.length > 1 && (
                  <div className="flex items-center gap-1.5 mt-2.5">
                    <span className="text-xs font-mono text-zinc-500">
                      History:
                    </span>
                    {manifestHistory.map((m) => (
                      <button
                        key={m._id}
                        type="button"
                        onClick={() => setManifest(m)}
                        className={`text-xs font-mono px-2 py-0.5 rounded border transition-colors ${
                          manifest?._id === m._id
                            ? "bg-emerald-950 text-emerald-300 border-emerald-700 font-bold"
                            : "bg-zinc-950 text-zinc-400 border-zinc-800 hover:border-zinc-700"
                        }`}
                      >
                        v{m.version}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Manifest Tab Switcher */}
              <div className="flex items-center gap-1 bg-zinc-950 p-1 rounded border border-zinc-800 text-xs font-mono">
                <button
                  type="button"
                  onClick={() => setManifestTab("rules")}
                  className={`px-2.5 py-1 rounded transition-colors ${
                    manifestTab === "rules"
                      ? "bg-zinc-800 text-white font-semibold"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  Rules
                </button>
                <button
                  type="button"
                  onClick={() => setManifestTab("json")}
                  className={`px-2.5 py-1 rounded transition-colors ${
                    manifestTab === "json"
                      ? "bg-zinc-800 text-white font-semibold"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  JSON Spec
                </button>
              </div>
            </div>

            {/* Prompt preview */}
            {manifest?.prompt && (
              <div className="bg-zinc-950 border border-zinc-800 rounded p-3 text-xs">
                <span className="text-zinc-500 font-mono block mb-1">
                  Originating Intent:
                </span>
                <p className="text-zinc-300 italic">{manifest.prompt}</p>
              </div>
            )}

            {/* Manifest Capabilities */}
            {manifestTab === "rules" ? (
              manifest ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Allowed Syscalls */}
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-mono font-medium uppercase text-zinc-400">
                        Allowed Syscalls
                      </span>
                      <span className="text-xs text-zinc-500 font-mono">
                        {manifest.allowedSyscalls.length} rules
                      </span>
                    </div>
                    <div className="bg-zinc-950 border border-zinc-800 rounded p-3 min-h-30 max-h-45 overflow-y-auto flex flex-wrap content-start gap-1.5">
                      {manifest.allowedSyscalls.map((sc) => (
                        <span
                          key={sc}
                          className="text-xs font-mono bg-zinc-900 border border-zinc-800 text-zinc-300 px-2 py-0.5 rounded"
                        >
                          {sc}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Filesystem Prefixes */}
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-mono font-medium uppercase text-zinc-400">
                        Filesystem Prefixes
                      </span>
                      <span className="text-xs text-zinc-500 font-mono">
                        {manifest.filesystemPrefixes.length} paths
                      </span>
                    </div>
                    <div className="bg-zinc-950 border border-zinc-800 rounded p-3 min-h-30 max-h-45 overflow-y-auto flex flex-col gap-1.5">
                      {manifest.filesystemPrefixes.map((p) => (
                        <div
                          key={p}
                          className="text-xs font-mono text-emerald-400 bg-zinc-900 border border-zinc-800 px-2 py-1 rounded truncate"
                        >
                          {p}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Network Destinations */}
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-mono font-medium uppercase text-zinc-400">
                        Network Destinations
                      </span>
                      <span className="text-xs text-zinc-500 font-mono">
                        {manifest.networkDestinations.length} endpoints
                      </span>
                    </div>
                    <div className="bg-zinc-950 border border-zinc-800 rounded p-3 min-h-25 max-h-40 overflow-y-auto flex flex-col gap-1.5">
                      {manifest.networkDestinations.length > 0 ? (
                        manifest.networkDestinations.map((net) => (
                          <div
                            key={net}
                            className="text-xs font-mono text-cyan-400 bg-zinc-900 border border-zinc-800 px-2 py-1 rounded truncate"
                          >
                            {net}
                          </div>
                        ))
                      ) : (
                        <span className="text-xs text-zinc-600 font-mono">
                          No external network egress permitted (isolated)
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Process Spawn Permission */}
                  <div className="flex flex-col gap-2">
                    <span className="text-xs font-mono font-medium uppercase text-zinc-400">
                      Process Spawn Allowed
                    </span>
                    <div className="bg-zinc-950 border border-zinc-800 rounded p-4 flex flex-col justify-center items-start gap-1">
                      <div className="flex items-center gap-2">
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
                      <p className="text-xs text-zinc-500 mt-1">
                        Controls execve, clone, and fork seccomp filters.
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-8 text-center text-zinc-500 text-sm font-mono">
                  No active manifest loaded.
                </div>
              )
            ) : (
              /* JSON View */
              <div className="bg-zinc-950 border border-zinc-800 rounded p-4 font-mono text-xs overflow-x-auto max-h-90">
                <pre className="text-zinc-300">
                  {JSON.stringify(manifest, null, 2)}
                </pre>
              </div>
            )}
          </section>

          {/* Violation Timeline & Promotion Action */}
          <section className="bg-zinc-900 border border-zinc-800 rounded p-6 flex flex-col gap-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-800 pb-4">
              <div>
                <h2 className="text-base font-semibold text-white">
                  Violation Timeline & Promotion Loop
                </h2>
                <p className="text-xs text-zinc-400 mt-1">
                  Chronological audit of blocked events with inline promotion to
                  remediate policies.
                </p>
              </div>
              <span className="text-xs font-mono text-zinc-500">
                {violations.length} recorded
              </span>
            </div>

            {/* Filter and search bar */}
            <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
              <div className="flex flex-wrap gap-1.5 text-xs font-mono">
                {[
                  "all",
                  "blocked",
                  "promoted",
                  "file",
                  "network",
                  "syscall",
                  "process",
                ].map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setViolationFilter(tab)}
                    className={`px-2.5 py-1 rounded uppercase transition-colors ${
                      violationFilter === tab
                        ? "bg-zinc-800 text-white font-semibold border border-zinc-700"
                        : "bg-zinc-950 text-zinc-400 hover:text-zinc-200 border border-zinc-800"
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>

              <input
                type="text"
                value={violationSearch}
                onChange={(e) => setViolationSearch(e.target.value)}
                placeholder="Search target or reason..."
                className="bg-zinc-950 border border-zinc-800 rounded px-2.5 py-1 text-xs text-zinc-200 placeholder-zinc-600 focus:outline-none focus:border-zinc-700 font-mono"
              />
            </div>

            {filteredViolations.length === 0 ? (
              <div className="p-8 border border-dashed border-zinc-800 rounded text-center text-zinc-500 text-xs font-mono">
                {violations.length === 0
                  ? "No violations recorded yet. Run a simulation above to test kernel enforcement."
                  : "No violations match the selected filters."}
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                {filteredViolations.map((v) => (
                  <div
                    key={v._id}
                    className="border border-zinc-800 rounded bg-zinc-950 p-4 flex flex-col gap-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono uppercase px-2 py-0.5 rounded bg-rose-950 border border-rose-800 text-rose-300 font-bold">
                          EPERM BLOCKED
                        </span>
                        <span className="text-xs font-mono text-zinc-400 uppercase">
                          [{v.event.type}]
                        </span>
                        <code className="text-sm font-mono text-white font-semibold">
                          {v.event.target}
                        </code>
                      </div>

                      <div className="flex items-center gap-2 text-xs font-mono">
                        {v.promoted ? (
                          <span className="px-2 py-0.5 rounded bg-emerald-950 border border-emerald-800 text-emerald-300">
                            PROMOTED (Remediated)
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setActivePromotionId(
                                activePromotionId === v._id ? null : v._id,
                              );
                              setRePromptInput(
                                `Allow ${v.event.type} access to ${v.event.target} for legitimate application operation`,
                              );
                            }}
                            className="px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 text-xs font-sans transition-colors"
                          >
                            {activePromotionId === v._id
                              ? "Cancel Promotion"
                              : "Promote Intent"}
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="text-xs text-zinc-400 font-sans">
                      <span className="text-zinc-500 font-mono">Reason: </span>
                      {v.reason}
                    </div>

                    {v.matchedRule && (
                      <div className="text-xs text-zinc-500 font-mono bg-zinc-900 p-2 rounded truncate">
                        Matched Rule: {v.matchedRule}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between text-xs text-zinc-500 font-mono pt-2 border-t border-zinc-900">
                      <div>
                        Prompt:{" "}
                        <span className="text-zinc-400 truncate max-w-xs">
                          {v.prompt}
                        </span>
                      </div>
                      <div>
                        Commit:{" "}
                        <span className="text-zinc-400">{v.commitSha}</span> •{" "}
                        {new Date(v.blockedAt).toLocaleTimeString()}
                      </div>
                    </div>

                    {/* Inline Promotion Prompt Box */}
                    {activePromotionId === v._id && (
                      <div className="mt-2 p-3 bg-zinc-900 border border-zinc-700 rounded flex flex-col gap-2">
                        <label
                          htmlFor={`rePrompt-${v._id}`}
                          className="text-xs font-medium text-white"
                        >
                          Re-prompt Intent to Authorize Capability:
                        </label>
                        <textarea
                          id={`rePrompt-${v._id}`}
                          value={rePromptInput}
                          onChange={(e) => setRePromptInput(e.target.value)}
                          rows={2}
                          className="w-full bg-zinc-950 border border-zinc-800 rounded p-2 text-xs text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-zinc-600 font-sans"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setActivePromotionId(null)}
                            className="px-3 py-1 text-xs text-zinc-400 hover:text-white"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={isPromoting || !rePromptInput.trim()}
                            onClick={() => handlePromote(v._id)}
                            className="px-3 py-1 text-xs bg-emerald-600 hover:bg-emerald-500 text-white rounded font-medium disabled:opacity-50"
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
      </main>

      {/* Footer */}
      <footer className="border-t border-zinc-800 pt-6 mt-4 flex flex-col sm:flex-row items-center justify-between text-xs text-zinc-500 font-mono gap-4">
        <div>Kernvex MVP • eBPF Intent-to-Enforcement Runtime Loop</div>
        <div>Seccomp • LSM • Tetragon • Falco • Cilium Adapter Contract</div>
      </footer>
    </div>
  );
}
