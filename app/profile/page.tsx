"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { useEffect } from "react";
import { FaGithub } from "react-icons/fa6";
import {
  FiArrowLeft,
  FiCheckCircle,
  FiDatabase,
  FiLogOut,
  FiMail,
} from "react-icons/fi";

export default function ProfilePage() {
  const { data: session, status } = useSession();
  const router = useRouter();

  useEffect(() => {
    if (status === "unauthenticated") {
      router.push("/signin?callbackUrl=/profile");
    }
  }, [status, router]);

  if (status === "loading" || !session) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-sm font-mono text-slate-500 animate-pulse">
          Loading authenticated user profile...
        </div>
      </div>
    );
  }

  const user = session.user as {
    id?: string;
    name?: string | null;
    email?: string | null;
    image?: string | null;
    role?: string;
    createdAt?: string;
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Header */}
      <header className="border-b border-slate-200 bg-white">
        <div className="max-w-4xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link
            href="/"
            className="flex items-center gap-2 text-sm font-semibold text-slate-700 hover:text-slate-900 transition-colors"
          >
            <FiArrowLeft className="w-4 h-4" />
            <span>Back to Dashboard</span>
          </Link>

          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
            <span className="text-xs font-mono font-medium text-slate-600">
              Active Database Session
            </span>
          </div>
        </div>
      </header>

      {/* Profile Body */}
      <main className="max-w-4xl mx-auto px-6 py-10 space-y-8">
        {/* User Card */}
        <div className="bg-white rounded-2xl border border-slate-200 p-8 shadow-sm flex flex-col sm:flex-row items-center sm:items-start gap-6">
          {user.image ? (
            <Image
              src={user.image}
              alt={user.name || "User Avatar"}
              width={96}
              height={96}
              unoptimized
              className="w-24 h-24 rounded-2xl border-2 border-indigo-100 object-cover shadow-sm shrink-0"
            />
          ) : (
            <div className="w-24 h-24 rounded-2xl bg-indigo-600 text-white flex items-center justify-center text-3xl font-bold shrink-0">
              {user.name ? user.name[0].toUpperCase() : "U"}
            </div>
          )}

          <div className="space-y-2 text-center sm:text-left flex-1">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
                  {user.name || "Developer"}
                </h1>
                <p className="text-sm text-slate-500 font-mono flex items-center justify-center sm:justify-start gap-1.5 mt-0.5">
                  <FiMail className="w-3.5 h-3.5" />
                  <span>{user.email}</span>
                </p>
              </div>

              <span className="self-center sm:self-start px-3 py-1 text-xs font-mono font-bold rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 uppercase tracking-wider">
                {user.role || "developer"}
              </span>
            </div>

            <p className="text-xs text-slate-500 pt-2 border-t border-slate-100 font-mono">
              User ID:{" "}
              <code className="text-slate-800 font-semibold">
                {user.id || user.email}
              </code>
            </p>
          </div>
        </div>

        {/* Permissions & Security Details */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* GitHub Access Scope */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
            <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
              <div className="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center">
                <FaGithub className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  GitHub OAuth Authorization
                </h2>
                <p className="text-xs text-slate-500">
                  Repository privileges and identity scopes
                </p>
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <div className="flex items-start gap-2.5 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900">
                <FiCheckCircle className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">
                    Private Repositories (`repo` scope)
                  </span>
                  <p className="text-[11px] text-emerald-700 mt-0.5">
                    Authorized to inspect private repositories and synthesize
                    least-privilege capability manifests.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-700">
                <FiCheckCircle className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">Identity & Verified Email</span>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Account mapped to MongoDB Atlas user record for multi-tenant
                    audit isolation.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Database & Session Info */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
            <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
              <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center">
                <FiDatabase className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Atlas Session Storage
                </h2>
                <p className="text-xs text-slate-500">
                  Persistent database-backed session model
                </p>
              </div>
            </div>

            <div className="space-y-3 text-xs font-mono text-slate-600">
              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-slate-500">Strategy</span>
                <span className="font-bold text-slate-900">
                  Database (MongoDB Atlas)
                </span>
              </div>

              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-slate-500">Database Name</span>
                <span className="font-bold text-slate-900">kernvex</span>
              </div>

              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-slate-500">Session Lifecycle</span>
                <span className="font-bold text-slate-900">
                  30 Days Auto-refresh
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="space-y-0.5 text-center sm:text-left">
            <span className="text-sm font-bold text-slate-900">
              End Current Session
            </span>
            <p className="text-xs text-slate-500">
              Sign out of Kernvex and revoke active session cookies.
            </p>
          </div>

          <button
            type="button"
            onClick={() => signOut({ callbackUrl: "/" })}
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl text-xs font-semibold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 transition-colors flex items-center justify-center gap-2"
          >
            <FiLogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </main>
    </div>
  );
}
