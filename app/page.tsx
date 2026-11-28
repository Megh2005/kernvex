"use client";

import Image from "next/image";
import Link from "next/link";
import { signOut, useSession } from "next-auth/react";
import { useCallback, useEffect, useState, useTransition } from "react";
import { FaGithub } from "react-icons/fa6";
import {
  FiActivity,
  FiAlertTriangle,
  FiArrowRight,
  FiCheckCircle,
  FiCpu,
  FiFolder,
  FiGlobe,
  FiLayers,
  FiLogOut,
  FiPlay,
  FiRefreshCw,
  FiShield,
  FiTerminal,
} from "react-icons/fi";
import type {
  DashboardCounters,
  RuntimeEventType,
  StoredManifestDocument,
  ViolationRecord,
} from "@/lib/types";

export default function Dashboard() {
  const { data: session, status: authStatus } = useSession();
  const [manifest, setManifest] = useState<StoredManifestDocument | null>(null);
  const [violations, setViolations] = useState<ViolationRecord[]>([]);
  const [counters, setCounters] = useState<DashboardCounters>({
    manifestsCreated: 0,
    eventsEvaluated: 0,
    violationsBlocked: 0,
    violationsPromoted: 0,
  });

  // Step 1: Intent form state
  const [promptInput, setPromptInput] = useState("");
  const [isCompiling, startCompileTransition] = useTransition();

  // Step 3: Simulation form state
  const [simType, setSimType] = useState<RuntimeEventType>("file");
  const [simTarget, setSimTarget] = useState("/etc/shadow");
  const [isSimulating, setIsSimulating] = useState(false);
  const [simFeedback, setSimFeedback] = useState<{
    allowed: boolean;
    code: string;
    reason: string;
    matchedRule?: string;
  } | null>(null);

  // Step 4: Promotion state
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
      "Kernvex policy engine active. Follow the 4-step workflow below to compile, inspect, simulate, and remediate.",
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
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-indigo-600 text-white flex items-center justify-center shadow-sm">
              <FiShield className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-lg text-slate-900 tracking-tight">
                  Kernvex
                </span>
                <span className="text-xs font-mono font-medium px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                  eBPF Policy Engine
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-4 text-sm font-medium text-slate-600">
            <span className="hidden md:flex items-center gap-2 text-xs font-mono bg-emerald-50 text-emerald-700 px-3 py-1 rounded-full border border-emerald-200">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
              MongoDB Atlas Active
            </span>
            <a
              href="/api/metrics"
              target="_blank"
              rel="noreferrer"
              className="text-xs font-mono text-slate-500 hover:text-slate-900 underline underline-offset-4 flex items-center gap-1.5"
            >
              <FiActivity className="w-3.5 h-3.5" />
              Prometheus Metrics
            </a>

            {/* User Session Profile Controls */}
            {authStatus === "authenticated" && session?.user ? (
              <div className="flex items-center gap-3 pl-3 border-l border-slate-200">
                <Link
                  href="/profile"
                  className="flex items-center gap-2 text-xs font-semibold text-slate-700 hover:text-indigo-600 transition-colors"
                >
                  {session.user.image ? (
                    <Image
                      src={session.user.image}
                      alt={session.user.name || "Avatar"}
                      width={28}
                      height={28}
                      unoptimized
                      className="w-7 h-7 rounded-full border border-slate-300 object-cover"
                    />
                  ) : (
                    <div className="w-7 h-7 rounded-full bg-indigo-600 text-white flex items-center justify-center text-xs font-bold">
                      {session.user.name
                        ? session.user.name[0].toUpperCase()
                        : "U"}
                    </div>
                  )}
                  <span className="hidden sm:inline font-mono text-xs">
                    {session.user.name || session.user.email}
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={() => signOut({ callbackUrl: "/" })}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                  title="Sign Out"
                >
                  <FiLogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-3 pl-3 border-l border-slate-200">
                <Link
                  href="/signin"
                  className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white transition-colors shadow-sm flex items-center gap-1.5"
                >
                  <FaGithub className="w-3.5 h-3.5" />
                  <span>Sign in with GitHub</span>
                </Link>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-6xl mx-auto px-6 py-10 space-y-10">
        {/* Hero Section & Explanation */}
        <div className="bg-gradient-to-r from-indigo-50 via-white to-slate-50 rounded-2xl border border-indigo-100 p-8 shadow-sm">
          <div className="max-w-3xl space-y-3">
            <h1 className="text-2xl md:text-3xl font-bold text-slate-900 tracking-tight">
              Intent-to-Kernel Capability Manifest & eBPF Policy Loop
            </h1>
            <p className="text-slate-600 text-base leading-relaxed">
              Kernvex compiles high-level developer intentions into strictly
              typed Linux capability manifests via Google Gemini Flash,
              evaluates runtime events against in-kernel security rules with
              POSIX{" "}
              <code className="bg-white px-1.5 py-0.5 rounded border border-slate-200 font-mono text-rose-600 text-sm">
                EPERM
              </code>{" "}
              semantics, and enables 1-click policy promotions.
            </p>
          </div>

          {/* Workflow Guide Bar */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-8 pt-6 border-t border-indigo-100/80">
            <div className="flex items-center gap-2.5 text-xs font-medium text-slate-700">
              <span className="w-6 h-6 rounded-full bg-indigo-600 text-white flex items-center justify-center font-bold text-xs shrink-0">
                1
              </span>
              <span>Declare Intent</span>
            </div>
            <div className="flex items-center gap-2.5 text-xs font-medium text-slate-700">
              <span className="w-6 h-6 rounded-full bg-indigo-600 text-white flex items-center justify-center font-bold text-xs shrink-0">
                2
              </span>
              <span>Inspect Manifest</span>
            </div>
            <div className="flex items-center gap-2.5 text-xs font-medium text-slate-700">
              <span className="w-6 h-6 rounded-full bg-indigo-600 text-white flex items-center justify-center font-bold text-xs shrink-0">
                3
              </span>
              <span>Simulate Runtime</span>
            </div>
            <div className="flex items-center gap-2.5 text-xs font-medium text-slate-700">
              <span className="w-6 h-6 rounded-full bg-indigo-600 text-white flex items-center justify-center font-bold text-xs shrink-0">
                4
              </span>
              <span>Audit & Remediate</span>
            </div>
          </div>
        </div>

        {/* Counters Strip */}
        <section className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-medium uppercase tracking-wider">
                Manifests Created
              </span>
              <FiLayers className="w-4 h-4 text-indigo-500" />
            </div>
            <span className="text-3xl font-mono font-bold text-slate-900 mt-2">
              {counters.manifestsCreated}
            </span>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-medium uppercase tracking-wider">
                Events Evaluated
              </span>
              <FiActivity className="w-4 h-4 text-blue-500" />
            </div>
            <span className="text-3xl font-mono font-bold text-slate-900 mt-2">
              {counters.eventsEvaluated}
            </span>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-medium uppercase tracking-wider">
                Violations Blocked
              </span>
              <FiAlertTriangle className="w-4 h-4 text-rose-500" />
            </div>
            <span className="text-3xl font-mono font-bold text-rose-600 mt-2">
              {counters.violationsBlocked}
            </span>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-medium uppercase tracking-wider">
                Violations Promoted
              </span>
              <FiCheckCircle className="w-4 h-4 text-emerald-500" />
            </div>
            <span className="text-3xl font-mono font-bold text-emerald-600 mt-2">
              {counters.violationsPromoted}
            </span>
          </div>
        </section>

        {/* Live Status Banner */}
        <section
          className={`p-4 rounded-xl border text-sm transition-all flex items-start justify-between gap-4 ${
            banner.type === "blocked"
              ? "bg-rose-50 border-rose-200 text-rose-900"
              : banner.type === "promoted"
                ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                : banner.type === "success"
                  ? "bg-indigo-50 border-indigo-200 text-indigo-900"
                  : banner.type === "loading"
                    ? "bg-amber-50 border-amber-200 text-amber-900"
                    : "bg-white border-slate-200 text-slate-700"
          }`}
        >
          <div className="flex items-start gap-3">
            <div className="mt-0.5">
              {banner.type === "blocked" ? (
                <FiAlertTriangle className="w-5 h-5 text-rose-600" />
              ) : banner.type === "promoted" || banner.type === "success" ? (
                <FiCheckCircle className="w-5 h-5 text-emerald-600" />
              ) : banner.type === "loading" ? (
                <FiRefreshCw className="w-5 h-5 text-amber-600 animate-spin" />
              ) : (
                <FiShield className="w-5 h-5 text-indigo-600" />
              )}
            </div>
            <div>
              <span className="font-bold font-mono text-xs uppercase tracking-wider">
                [{banner.title}]
              </span>
              <p className="mt-0.5 text-sm">{banner.message}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              setBanner({
                type: "idle",
                title: "READY",
                message:
                  "Kernvex policy engine active. Follow the 4-step workflow below to compile, inspect, simulate, and remediate.",
              })
            }
            className="text-xs text-slate-400 hover:text-slate-700 font-medium px-2 py-1 rounded"
          >
            Dismiss
          </button>
        </section>

        {/* Step 1: Prompt Input Form */}
        <section className="bg-white rounded-2xl border border-slate-200 p-6 md:p-8 shadow-sm space-y-5">
          <div className="flex items-center gap-3">
            <span className="w-7 h-7 rounded-lg bg-indigo-600 text-white flex items-center justify-center font-bold text-sm">
              1
            </span>
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Declare Developer Runtime Intent
              </h2>
              <p className="text-sm text-slate-500">
                Describe application runtime privileges in natural language.
                Kernvex compiles this into a verified Linux capability manifest.
              </p>
            </div>
          </div>

          <form onSubmit={handleCompileIntent} className="space-y-4">
            <textarea
              value={promptInput}
              onChange={(e) => setPromptInput(e.target.value)}
              placeholder="e.g. Microservice that reads /app/data, makes HTTPS calls to api.github.com:443, connects to MongoDB, and strictly forbids subprocess execution."
              rows={3}
              className="w-full rounded-xl bg-slate-50 border border-slate-300 p-4 text-base text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white transition-all font-sans resize-none"
            />

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-1">
              <span className="text-xs text-slate-500 font-medium">
                Compiles using Gemini Flash with strict Zod-validated response
                schema.
              </span>
              <button
                type="submit"
                disabled={isCompiling || !promptInput.trim()}
                className="px-6 py-2.5 rounded-xl text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 text-white disabled:bg-slate-200 disabled:text-slate-400 transition-colors shadow-sm flex items-center justify-center gap-2 shrink-0"
              >
                {isCompiling ? (
                  <>
                    <FiRefreshCw className="w-4 h-4 animate-spin" />
                    <span>Compiling via Gemini...</span>
                  </>
                ) : (
                  <>
                    <FiPlay className="w-4 h-4" />
                    <span>Compile Capability Manifest</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </section>

        {/* Step 2: Live Capability Manifest Viewer */}
        <section className="bg-white rounded-2xl border border-slate-200 p-6 md:p-8 shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-5">
            <div className="flex items-center gap-3">
              <span className="w-7 h-7 rounded-lg bg-indigo-600 text-white flex items-center justify-center font-bold text-sm">
                2
              </span>
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Inspect Active Capability Manifest
                </h2>
                <p className="text-sm text-slate-500">
                  Current kernel policy enforced across syscalls, filesystem,
                  network egress, and process spawning.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 self-start sm:self-center">
              <span className="text-sm font-mono font-bold px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                v{manifest?.version ?? 1}
              </span>
              <span className="text-xs font-mono text-slate-500 bg-slate-100 px-3 py-1 rounded-full border border-slate-200">
                Commit: {manifest?.commitSha ?? "c0ffee7"}
              </span>
            </div>
          </div>

          {manifest?.prompt && (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 text-sm">
              <span className="text-xs font-mono text-slate-500 block mb-1 uppercase font-semibold">
                Originating Natural Language Intent:
              </span>
              <p className="text-slate-800 font-medium italic">
                &quot;{manifest.prompt}&quot;
              </p>
            </div>
          )}

          {manifest ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Allowed Syscalls */}
              <div className="bg-slate-50 rounded-xl p-5 border border-slate-200/80 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <FiTerminal className="w-4 h-4 text-indigo-600" />
                    <span className="text-sm font-bold text-slate-900">
                      Allowed Syscalls
                    </span>
                  </div>
                  <span className="text-xs font-mono font-medium px-2 py-0.5 rounded bg-white text-slate-600 border border-slate-200">
                    {manifest.allowedSyscalls.length} permitted
                  </span>
                </div>
                <div className="bg-white rounded-lg p-3 border border-slate-200 min-h-[110px] max-h-[180px] overflow-y-auto flex flex-wrap gap-1.5 content-start">
                  {manifest.allowedSyscalls.map((sc) => (
                    <span
                      key={sc}
                      className="text-xs font-mono px-2.5 py-1 rounded-md bg-slate-100 text-slate-800 border border-slate-200 font-medium"
                    >
                      {sc}
                    </span>
                  ))}
                </div>
              </div>

              {/* Filesystem Prefixes */}
              <div className="bg-slate-50 rounded-xl p-5 border border-slate-200/80 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <FiFolder className="w-4 h-4 text-emerald-600" />
                    <span className="text-sm font-bold text-slate-900">
                      Filesystem Prefixes
                    </span>
                  </div>
                  <span className="text-xs font-mono font-medium px-2 py-0.5 rounded bg-white text-slate-600 border border-slate-200">
                    {manifest.filesystemPrefixes.length} paths
                  </span>
                </div>
                <div className="bg-white rounded-lg p-3 border border-slate-200 min-h-[110px] max-h-[180px] overflow-y-auto flex flex-col gap-1.5">
                  {manifest.filesystemPrefixes.map((p) => (
                    <span
                      key={p}
                      className="text-xs font-mono px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold truncate"
                    >
                      {p}
                    </span>
                  ))}
                </div>
              </div>

              {/* Network Destinations */}
              <div className="bg-slate-50 rounded-xl p-5 border border-slate-200/80 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <FiGlobe className="w-4 h-4 text-blue-600" />
                    <span className="text-sm font-bold text-slate-900">
                      Network Destinations
                    </span>
                  </div>
                  <span className="text-xs font-mono font-medium px-2 py-0.5 rounded bg-white text-slate-600 border border-slate-200">
                    {manifest.networkDestinations.length} endpoints
                  </span>
                </div>
                <div className="bg-white rounded-lg p-3 border border-slate-200 min-h-[100px] max-h-[160px] overflow-y-auto flex flex-col gap-1.5">
                  {manifest.networkDestinations.length > 0 ? (
                    manifest.networkDestinations.map((dest) => (
                      <span
                        key={dest}
                        className="text-xs font-mono px-2.5 py-1 rounded-md bg-blue-50 text-blue-800 border border-blue-200 font-semibold truncate"
                      >
                        {dest}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs font-mono text-slate-400 italic p-2">
                      No network egress permitted (isolated sandbox)
                    </span>
                  )}
                </div>
              </div>

              {/* Process Spawn Permission */}
              <div className="bg-slate-50 rounded-xl p-5 border border-slate-200/80 space-y-3 flex flex-col justify-between">
                <div className="flex items-center gap-2">
                  <FiCpu className="w-4 h-4 text-purple-600" />
                  <span className="text-sm font-bold text-slate-900">
                    Process Spawn Allowed
                  </span>
                </div>

                <div className="bg-white rounded-lg p-4 border border-slate-200 flex items-center justify-between">
                  <div>
                    <span
                      className={`text-base font-bold font-mono ${
                        manifest.allowProcessSpawn
                          ? "text-amber-600"
                          : "text-emerald-600"
                      }`}
                    >
                      {manifest.allowProcessSpawn
                        ? "Yes (Subprocess execution permitted)"
                        : "No (Subprocess execution blocked)"}
                    </span>
                    <p className="text-xs text-slate-500 mt-1">
                      Controls execve, clone, and fork seccomp filters.
                    </p>
                  </div>

                  <span
                    className={`w-3.5 h-3.5 rounded-full ${
                      manifest.allowProcessSpawn
                        ? "bg-amber-500"
                        : "bg-emerald-500"
                    }`}
                  ></span>
                </div>
              </div>
            </div>
          ) : (
            <div className="p-8 text-center text-sm font-mono text-slate-400">
              No active manifest loaded.
            </div>
          )}
        </section>

        {/* Step 3: Runtime Event Simulator */}
        <section className="bg-white rounded-2xl border border-slate-200 p-6 md:p-8 shadow-sm space-y-5">
          <div className="flex items-center gap-3">
            <span className="w-7 h-7 rounded-lg bg-indigo-600 text-white flex items-center justify-center font-bold text-sm">
              3
            </span>
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Test eBPF Runtime Enforcement
              </h2>
              <p className="text-sm text-slate-500">
                Dispatch synthetic runtime events against the active manifest to
                test kernel allow/deny decisions.
              </p>
            </div>
          </div>

          <form onSubmit={handleSimulateEvent} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div>
                <span className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-2">
                  Event Type
                </span>
                <div className="grid grid-cols-4 gap-1.5">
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
                      className={`text-xs py-2 font-mono uppercase rounded-lg border text-center font-semibold transition-all ${
                        simType === type
                          ? "bg-indigo-600 text-white border-indigo-600 shadow-sm"
                          : "bg-slate-50 text-slate-600 border-slate-200 hover:border-slate-300"
                      }`}
                    >
                      {type}
                    </button>
                  ))}
                </div>
              </div>

              <div className="md:col-span-3">
                <label
                  htmlFor="simTargetInput"
                  className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-2"
                >
                  Target Resource Path or Identifier
                </label>
                <div className="flex flex-col sm:flex-row gap-3">
                  <input
                    id="simTargetInput"
                    type="text"
                    value={simTarget}
                    onChange={(e) => setSimTarget(e.target.value)}
                    placeholder="e.g. /etc/shadow or 10.0.0.1:443 or ptrace"
                    className="flex-1 rounded-xl bg-slate-50 border border-slate-300 px-4 py-2 text-sm font-mono text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
                  />
                  <button
                    type="submit"
                    disabled={isSimulating || !simTarget.trim()}
                    className="px-6 py-2 rounded-xl text-sm font-semibold bg-slate-900 hover:bg-slate-800 text-white transition-colors shrink-0 shadow-sm flex items-center justify-center gap-2"
                  >
                    {isSimulating ? (
                      <>
                        <FiRefreshCw className="w-4 h-4 animate-spin" />
                        <span>Evaluating...</span>
                      </>
                    ) : (
                      <>
                        <FiPlay className="w-4 h-4" />
                        <span>Evaluate Event</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </form>

          {/* Quick presets helper */}
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 pt-1">
            <span className="font-medium text-slate-600">
              Quick Test Presets:
            </span>
            <button
              type="button"
              onClick={() => {
                setSimType("file");
                setSimTarget("/etc/shadow");
              }}
              className="text-rose-600 hover:text-rose-800 font-mono bg-rose-50 px-2 py-0.5 rounded border border-rose-200"
            >
              [Deny] /etc/shadow
            </button>
            <button
              type="button"
              onClick={() => {
                setSimType("network");
                setSimTarget("169.254.169.254:80");
              }}
              className="text-rose-600 hover:text-rose-800 font-mono bg-rose-50 px-2 py-0.5 rounded border border-rose-200"
            >
              [Deny] IMDS 169.254.169.254
            </button>
            <button
              type="button"
              onClick={() => {
                setSimType("syscall");
                setSimTarget("ptrace");
              }}
              className="text-rose-600 hover:text-rose-800 font-mono bg-rose-50 px-2 py-0.5 rounded border border-rose-200"
            >
              [Deny] ptrace
            </button>
            <button
              type="button"
              onClick={() => {
                setSimType("file");
                setSimTarget("/app/data/app.log");
              }}
              className="text-emerald-700 hover:text-emerald-900 font-mono bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200"
            >
              [Allow] /app/data
            </button>
          </div>

          {/* Simulation Feedback Result */}
          {simFeedback && (
            <div
              className={`p-4 rounded-xl border text-sm font-mono mt-4 flex flex-col gap-1.5 ${
                simFeedback.allowed
                  ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                  : "bg-rose-50 border-rose-200 text-rose-900"
              }`}
            >
              <div className="flex items-center justify-between font-bold">
                <div className="flex items-center gap-2">
                  {simFeedback.allowed ? (
                    <FiCheckCircle className="w-5 h-5 text-emerald-600" />
                  ) : (
                    <FiAlertTriangle className="w-5 h-5 text-rose-600" />
                  )}
                  <span>
                    Result: {simFeedback.code} (
                    {simFeedback.allowed ? "PERMITTED" : "DENIED"})
                  </span>
                </div>
                <span className="text-xs uppercase bg-white/80 px-2 py-0.5 rounded border border-slate-200 text-slate-700">
                  [{simType}]
                </span>
              </div>
              <p className="font-sans text-sm text-slate-800 mt-1">
                {simFeedback.reason}
              </p>
              {simFeedback.matchedRule && (
                <span className="text-xs text-slate-500 font-mono mt-0.5">
                  Rule: {simFeedback.matchedRule}
                </span>
              )}
            </div>
          )}
        </section>

        {/* Step 4: Violation Timeline & Promotion Loop */}
        <section className="bg-white rounded-2xl border border-slate-200 p-6 md:p-8 shadow-sm space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-5">
            <div className="flex items-center gap-3">
              <span className="w-7 h-7 rounded-lg bg-indigo-600 text-white flex items-center justify-center font-bold text-sm">
                4
              </span>
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Audit Violation Timeline & Promote Policy
                </h2>
                <p className="text-sm text-slate-500">
                  Review security violations recorded with EPERM semantics and
                  promote them to upgrade capability manifests.
                </p>
              </div>
            </div>

            <span className="text-xs font-mono font-semibold px-3 py-1 rounded-full bg-slate-100 text-slate-600 border border-slate-200 self-start sm:self-center">
              {violations.length} recorded
            </span>
          </div>

          {violations.length === 0 ? (
            <div className="p-10 border border-dashed border-slate-200 rounded-xl text-center text-sm font-medium text-slate-400">
              No violations recorded yet. Run an event simulation in Step 3 to
              test enforcement.
            </div>
          ) : (
            <div className="space-y-4">
              {violations.map((v) => (
                <div
                  key={v._id}
                  className="p-5 rounded-xl bg-slate-50 border border-slate-200 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <span className="text-xs font-mono font-bold uppercase px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200">
                        EPERM BLOCKED
                      </span>
                      <span className="text-xs font-mono font-semibold text-slate-500 uppercase">
                        [{v.event.type}]
                      </span>
                      <code className="text-sm font-mono font-bold text-slate-900 bg-white px-2 py-0.5 rounded border border-slate-200">
                        {v.event.target}
                      </code>
                    </div>

                    <div>
                      {v.promoted ? (
                        <span className="text-xs font-mono font-bold px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 flex items-center gap-1.5">
                          <FiCheckCircle className="w-3.5 h-3.5" />
                          PROMOTED (Remediated)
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
                          className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white transition-colors shadow-sm flex items-center gap-1.5"
                        >
                          <FiArrowRight className="w-3.5 h-3.5" />
                          <span>
                            {promotingId === v._id
                              ? "Cancel Promotion"
                              : "Promote Violation"}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>

                  <p className="text-sm text-slate-700 font-sans">
                    <span className="text-xs font-mono font-bold text-slate-500 uppercase mr-1">
                      Denial Reason:
                    </span>
                    {v.reason}
                  </p>

                  <div className="flex flex-wrap items-center justify-between text-xs text-slate-500 font-mono pt-3 border-t border-slate-200">
                    <div>
                      Prompt:{" "}
                      <span className="text-slate-800 font-medium italic">
                        &quot;{v.prompt}&quot;
                      </span>
                    </div>
                    <div>
                      Commit:{" "}
                      <span className="text-slate-700 font-semibold">
                        {v.commitSha}
                      </span>{" "}
                      • {new Date(v.blockedAt).toLocaleTimeString()}
                    </div>
                  </div>

                  {/* Inline Re-prompt Promotion Box */}
                  {promotingId === v._id && (
                    <div className="mt-4 p-4 rounded-xl bg-white border border-indigo-200 shadow-sm space-y-3">
                      <div>
                        <label
                          htmlFor={`rePromptInput-${v._id}`}
                          className="text-xs font-bold text-indigo-950 uppercase tracking-wider block mb-1"
                        >
                          Re-prompt Intent to Authorize Capability:
                        </label>
                        <p className="text-xs text-slate-500">
                          Gemini Flash will ingest this intent alongside the
                          active manifest to synthesize versioned delta manifest
                          v{(manifest?.version ?? 1) + 1}.
                        </p>
                      </div>

                      <textarea
                        id={`rePromptInput-${v._id}`}
                        value={rePromptText}
                        onChange={(e) => setRePromptText(e.target.value)}
                        rows={2}
                        className="w-full rounded-lg bg-slate-50 border border-slate-300 p-3 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white font-sans"
                      />

                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setPromotingId(null)}
                          className="px-3 py-1.5 text-xs text-slate-500 hover:text-slate-800 font-medium"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={isPromoting || !rePromptText.trim()}
                          onClick={() => handlePromoteViolation(v._id)}
                          className="px-4 py-1.5 text-xs rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold transition-colors disabled:opacity-50 flex items-center gap-1.5 shadow-sm"
                        >
                          {isPromoting ? (
                            <>
                              <FiRefreshCw className="w-3.5 h-3.5 animate-spin" />
                              <span>Compiling Delta...</span>
                            </>
                          ) : (
                            <>
                              <FiCheckCircle className="w-3.5 h-3.5" />
                              <span>Compile Delta Manifest & Promote</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200 py-8 text-center text-xs text-slate-500">
        Kernvex • Intent-to-Kernel Capability Manifest & eBPF Policy Engine Loop
      </footer>
    </div>
  );
}
