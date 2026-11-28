"use client";

import Image from "next/image";
import Link from "next/link";
import { signOut, useSession } from "next-auth/react";
import { FaGithub } from "react-icons/fa6";
import {
  FiActivity,
  FiArrowRight,
  FiCheckCircle,
  FiCpu,
  FiDatabase,
  FiFileText,
  FiFolder,
  FiGlobe,
  FiLayers,
  FiLock,
  FiLogOut,
  FiPlay,
  FiRefreshCw,
  FiShield,
  FiTerminal,
  FiZap,
} from "react-icons/fi";

export default function LandingPage() {
  const { data: session, status } = useSession();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col justify-between selection:bg-indigo-100 selection:text-indigo-900">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-indigo-600 text-white flex items-center justify-center shadow-sm">
              <FiShield className="w-5 h-5" />
            </div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-lg text-slate-900 tracking-tight">
                Kernvex
              </span>
              <span className="hidden sm:inline text-xs font-mono font-medium px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                eBPF Security Engine
              </span>
            </div>
          </div>

          <div className="flex items-center gap-6 text-sm font-medium">
            <nav className="hidden md:flex items-center gap-6 text-slate-600">
              <a href="#features" className="hover:text-slate-900 transition-colors">
                Features
              </a>
              <a href="#architecture" className="hover:text-slate-900 transition-colors">
                Architecture
              </a>
              <a href="#workflow" className="hover:text-slate-900 transition-colors">
                Workflow
              </a>
              <a
                href="/api/metrics"
                target="_blank"
                rel="noreferrer"
                className="hover:text-slate-900 transition-colors flex items-center gap-1.5 font-mono text-xs text-slate-500"
              >
                <FiActivity className="w-3.5 h-3.5" />
                Metrics
              </a>
            </nav>

            {status === "authenticated" && session?.user ? (
              <div className="flex items-center gap-3 pl-3 border-l border-slate-200">
                <Link
                  href="/dashboard"
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white transition-colors shadow-sm flex items-center gap-1.5"
                >
                  <span>Console</span>
                  <FiArrowRight className="w-3.5 h-3.5" />
                </Link>
                <Link
                  href="/profile"
                  className="flex items-center gap-2 text-xs font-semibold text-slate-700 hover:text-indigo-600"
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
                      {session.user.name ? session.user.name[0].toUpperCase() : "U"}
                    </div>
                  )}
                </Link>
                <button
                  type="button"
                  onClick={() => signOut({ callbackUrl: "/" })}
                  className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                  title="Sign Out"
                >
                  <FiLogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-3">
                <Link
                  href="/signin"
                  className="text-xs font-semibold text-slate-700 hover:text-slate-900 transition-colors px-3 py-1.5"
                >
                  Sign In
                </Link>
                <Link
                  href="/signin"
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white transition-colors shadow-sm flex items-center gap-1.5"
                >
                  <FaGithub className="w-3.5 h-3.5" />
                  <span>Get Started</span>
                </Link>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="max-w-6xl mx-auto px-6 pt-16 pb-20 space-y-12 text-center md:text-left">
        <div className="max-w-3xl space-y-6">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-mono font-semibold">
            <FiZap className="w-3.5 h-3.5" />
            <span>Next-Gen Kernel Security • eBPF & AI Manifest Compiler</span>
          </div>

          <h1 className="text-4xl md:text-6xl font-extrabold text-slate-900 tracking-tight leading-tight">
            Declare intent in plain words. <br className="hidden sm:inline" />
            <span className="text-indigo-600">Enforce at the Linux kernel boundary.</span>
          </h1>

          <p className="text-slate-600 text-lg md:text-xl leading-relaxed">
            Kernvex compiles developer runtime requirements into strictly typed Linux capability manifests with Gemini Flash, executes pure in-kernel eBPF security policies with POSIX <code className="bg-white px-2 py-0.5 rounded border border-slate-200 font-mono text-rose-600 text-base font-semibold">EPERM</code> semantics, and unblocks legitimate workflows with 1-click policy promotions.
          </p>

          <div className="flex flex-col sm:flex-row items-center gap-4 pt-4 justify-center md:justify-start">
            <Link
              href={status === "authenticated" ? "/dashboard" : "/signin"}
              className="w-full sm:w-auto px-8 py-3.5 rounded-xl text-base font-semibold bg-indigo-600 hover:bg-indigo-700 text-white transition-all shadow-md shadow-indigo-100 flex items-center justify-center gap-2.5"
            >
              <span>{status === "authenticated" ? "Launch Console" : "Get Started with GitHub"}</span>
              <FiArrowRight className="w-4 h-4" />
            </Link>

            <a
              href="/api/metrics"
              target="_blank"
              rel="noreferrer"
              className="w-full sm:w-auto px-6 py-3.5 rounded-xl text-base font-medium bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 transition-all flex items-center justify-center gap-2"
            >
              <FiActivity className="w-4 h-4 text-indigo-600" />
              <span>Prometheus Telemetry</span>
            </a>
          </div>
        </div>

        {/* Live Code & Pipeline Preview Card */}
        <div className="bg-slate-900 rounded-2xl border border-slate-800 p-6 md:p-8 shadow-xl text-left text-slate-100 font-mono space-y-6">
          <div className="flex items-center justify-between border-b border-slate-800 pb-4 text-xs text-slate-400">
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-rose-500"></span>
              <span className="w-3 h-3 rounded-full bg-amber-500"></span>
              <span className="w-3 h-3 rounded-full bg-emerald-500"></span>
              <span className="ml-2 text-slate-300">kernvex-enforcement-loop.sh</span>
            </div>
            <span className="text-emerald-400 font-semibold">eBPF Policy Engine Active</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs">
            {/* Stage 1: Intent */}
            <div className="bg-slate-950 p-4 rounded-xl border border-slate-800/80 space-y-2">
              <span className="text-indigo-400 font-bold uppercase text-[11px] block">
                Stage 1: Intent
              </span>
              <p className="text-slate-300 font-sans leading-relaxed">
                &quot;Microservice that reads /app/data, makes HTTPS calls to api.github.com:443, connects to MongoDB, and strictly forbids child processes.&quot;
              </p>
            </div>

            {/* Stage 2: Compiled Manifest */}
            <div className="bg-slate-950 p-4 rounded-xl border border-slate-800/80 space-y-2">
              <span className="text-emerald-400 font-bold uppercase text-[11px] block">
                Stage 2: Manifest v1
              </span>
              <pre className="text-slate-300 text-[11px] leading-tight">
{`{
  allowedSyscalls: ["read", "write", "openat", "socket", "connect"],
  filesystemPrefixes: ["/app/data", "/tmp"],
  networkDestinations: ["api.github.com:443"],
  allowProcessSpawn: false
}`}
              </pre>
            </div>

            {/* Stage 3: eBPF Denial & Audit */}
            <div className="bg-slate-950 p-4 rounded-xl border border-slate-800/80 space-y-2">
              <span className="text-rose-400 font-bold uppercase text-[11px] block">
                Stage 3: eBPF Interception
              </span>
              <p className="text-rose-300 text-[11px] leading-relaxed">
                DENIED [EPERM 403]: Path &apos;/etc/shadow&apos; blocked by eBPF VFS boundary hook. Recorded in MongoDB Atlas audit timeline.
              </p>
              <div className="pt-2 text-indigo-300 text-[11px] flex items-center gap-1.5">
                <FiCheckCircle className="w-3.5 h-3.5 text-emerald-400" />
                <span>Promoted to Manifest v2</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features Grid */}
      <section id="features" className="bg-white border-y border-slate-200 py-20">
        <div className="max-w-6xl mx-auto px-6 space-y-12">
          <div className="text-center max-w-2xl mx-auto space-y-3">
            <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-indigo-600">
              Core Capabilities
            </h2>
            <p className="text-3xl font-extrabold text-slate-900 tracking-tight">
              Built for Modern Cloud-Native Security
            </p>
            <p className="text-slate-600 text-sm">
              Everything required to enforce least privilege without slowing developer velocity.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {/* Feature 1 */}
            <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="w-10 h-10 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center">
                <FiTerminal className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900">
                AI Intent Compiler
              </h3>
              <p className="text-slate-600 text-sm leading-relaxed">
                Ingests developer intent or PR context and produces strictly typed, Zod-validated capability manifests through Google Gemini Flash.
              </p>
            </div>

            {/* Feature 2 */}
            <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                <FiShield className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900">
                eBPF Kernel Simulator
              </h3>
              <p className="text-slate-600 text-sm leading-relaxed">
                Evaluates synthetic runtime actions against seccomp syscall filters, VFS path prefixes, and socket egress rules with POSIX EPERM semantics.
              </p>
            </div>

            {/* Feature 3 */}
            <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center">
                <FiRefreshCw className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900">
                1-Click Policy Promotion
              </h3>
              <p className="text-slate-600 text-sm leading-relaxed">
                When legitimate operations trigger a denial, re-prompting compiles a versioned delta manifest ($v \rightarrow v+1$) without manual policy editing.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Guided 4-Step Workflow Section */}
      <section id="workflow" className="max-w-6xl mx-auto px-6 py-20 space-y-12">
        <div className="text-center max-w-2xl mx-auto space-y-3">
          <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-indigo-600">
            Guided Workflow
          </h2>
          <p className="text-3xl font-extrabold text-slate-900 tracking-tight">
            How Kernvex Operates in 4 Simple Steps
          </p>
          <p className="text-slate-600 text-sm">
            A continuous loop connecting developer intent to live runtime enforcement.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          <div className="p-6 rounded-2xl bg-white border border-slate-200 space-y-3 shadow-sm">
            <span className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center font-bold text-sm">
              1
            </span>
            <h4 className="text-base font-bold text-slate-900">Declare Intent</h4>
            <p className="text-xs text-slate-600 leading-relaxed">
              Developers write what privileges the application needs in plain English.
            </p>
          </div>

          <div className="p-6 rounded-2xl bg-white border border-slate-200 space-y-3 shadow-sm">
            <span className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center font-bold text-sm">
              2
            </span>
            <h4 className="text-base font-bold text-slate-900">Inspect Manifest</h4>
            <p className="text-xs text-slate-600 leading-relaxed">
              Review allowed syscalls, filesystem prefixes, network targets, and process rules.
            </p>
          </div>

          <div className="p-6 rounded-2xl bg-white border border-slate-200 space-y-3 shadow-sm">
            <span className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center font-bold text-sm">
              3
            </span>
            <h4 className="text-base font-bold text-slate-900">Test Runtime</h4>
            <p className="text-xs text-slate-600 leading-relaxed">
              Dispatch simulated runtime requests to test eBPF allow/deny decisions.
            </p>
          </div>

          <div className="p-6 rounded-2xl bg-white border border-slate-200 space-y-3 shadow-sm">
            <span className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center font-bold text-sm">
              4
            </span>
            <h4 className="text-base font-bold text-slate-900">Audit & Promote</h4>
            <p className="text-xs text-slate-600 leading-relaxed">
              Review blocked operations in the audit timeline and promote delta manifest fixes.
            </p>
          </div>
        </div>
      </section>

      {/* Architecture Section */}
      <section id="architecture" className="bg-slate-900 text-white py-20">
        <div className="max-w-6xl mx-auto px-6 space-y-12">
          <div className="text-center max-w-2xl mx-auto space-y-3">
            <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-indigo-400">
              System Architecture
            </h2>
            <p className="text-3xl font-extrabold tracking-tight">
              Swappable eBPF Adapter Pattern
            </p>
            <p className="text-slate-400 text-sm">
              Pure TypeScript simulation in dev; drop-in Linux host integration in prod.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="bg-slate-950 p-6 rounded-2xl border border-slate-800 space-y-4">
              <h3 className="text-base font-bold text-slate-100 flex items-center gap-2">
                <FiDatabase className="w-4 h-4 text-emerald-400" />
                <span>Persistent MongoDB Atlas Store</span>
              </h3>
              <p className="text-xs text-slate-400 leading-relaxed font-sans">
                Every compiled capability manifest and blocked violation record is permanently stored in dedicated MongoDB Atlas collections (<code className="text-slate-300">manifests</code> and <code className="text-slate-300">violations</code>) with git commit SHA tracking and user attribution.
              </p>
            </div>

            <div className="bg-slate-950 p-6 rounded-2xl border border-slate-800 space-y-4">
              <h3 className="text-base font-bold text-slate-100 flex items-center gap-2">
                <FiActivity className="w-4 h-4 text-indigo-400" />
                <span>OpenTelemetry & Prometheus</span>
              </h3>
              <p className="text-xs text-slate-400 leading-relaxed font-sans">
                Initialized via Next.js <code className="text-slate-300">instrumentation.ts</code> at the project root. Exposes live telemetry counters at <code className="text-slate-300">/api/metrics</code> for Grafana and Prometheus scraping.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Bottom CTA Banner */}
      <section className="max-w-6xl mx-auto px-6 py-20 w-full">
        <div className="bg-gradient-to-r from-indigo-600 to-indigo-800 rounded-3xl p-10 md:p-14 text-white text-center md:text-left flex flex-col md:flex-row items-center justify-between gap-8 shadow-xl">
          <div className="max-w-xl space-y-3">
            <h3 className="text-3xl font-bold tracking-tight">
              Ready to compile your first kernel manifest?
            </h3>
            <p className="text-indigo-100 text-base">
              Connect your GitHub account, declare application runtime intent, and enforce least privilege with eBPF.
            </p>
          </div>

          <Link
            href={status === "authenticated" ? "/dashboard" : "/signin"}
            className="px-8 py-3.5 rounded-xl text-base font-semibold bg-white text-indigo-900 hover:bg-indigo-50 transition-colors shadow-sm shrink-0"
          >
            {status === "authenticated" ? "Open Console" : "Sign In with GitHub"}
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200 py-8 bg-white text-xs text-slate-500">
        <div className="max-w-6xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div>
            Kernvex • eBPF Linux Capability Compiler & Runtime Loop
          </div>
          <div className="flex items-center gap-6">
            <Link href="/signin" className="hover:text-slate-900">
              Sign In
            </Link>
            <Link href="/dashboard" className="hover:text-slate-900">
              Dashboard
            </Link>
            <a href="/api/metrics" target="_blank" rel="noreferrer" className="hover:text-slate-900">
              Prometheus Metrics
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
