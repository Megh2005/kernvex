"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { signIn, useSession } from "next-auth/react";
import { Suspense, useEffect, useState } from "react";
import { FaGithub } from "react-icons/fa6";
import { FiArrowLeft, FiLock, FiShield } from "react-icons/fi";

function SignInContent() {
  const { status } = useSession();
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get("callbackUrl") || "/";
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (status === "authenticated") {
      router.push(callbackUrl);
    }
  }, [status, router, callbackUrl]);

  const handleGitHubSignIn = () => {
    setIsLoading(true);
    // Direct GitHub OAuth initiation with callback URL
    signIn("github", { callbackUrl });
  };

  return (
    <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 p-8 shadow-sm space-y-6">
      {/* Brand Header */}
      <div className="text-center space-y-2">
        <div className="w-12 h-12 rounded-2xl bg-indigo-600 text-white flex items-center justify-center mx-auto shadow-sm">
          <FiShield className="w-6 h-6" />
        </div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
          Sign in to Kernvex
        </h1>
        <p className="text-sm text-slate-500">
          Connect your GitHub account to access private repositories and manage
          eBPF capability manifests.
        </p>
      </div>

      {/* Permissions Transparency Box */}
      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2 text-xs text-slate-600">
        <div className="flex items-center gap-2 font-semibold text-slate-800">
          <FiLock className="w-3.5 h-3.5 text-indigo-600" />
          <span>OAuth Scope & Privileges</span>
        </div>
        <ul className="space-y-1.5 pl-5 list-disc text-slate-600">
          <li>
            Access to private repositories for codebase manifest synthesis
          </li>
          <li>User profile and verified email identification</li>
          <li>Stored in dedicated MongoDB Atlas database sessions</li>
        </ul>
      </div>

      {/* GitHub Single Sign-In Button */}
      <div className="space-y-3 pt-2">
        <button
          type="button"
          disabled={isLoading || status === "loading"}
          onClick={handleGitHubSignIn}
          className="w-full flex items-center justify-center gap-3 py-3 px-4 rounded-xl text-sm font-semibold bg-slate-900 hover:bg-slate-800 text-white shadow-sm transition-all disabled:opacity-60 disabled:cursor-not-allowed"
        >
          <FaGithub className="w-5 h-5 shrink-0" />
          <span>
            {isLoading ? "Connecting to GitHub..." : "Continue with GitHub"}
          </span>
        </button>

        <p className="text-center text-[11px] text-slate-400">
          By signing in, you authorize Kernvex to compile and enforce kernel
          capability profiles.
        </p>
      </div>

      {/* Return to Home */}
      <div className="pt-2 border-t border-slate-100 text-center">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-800 font-medium transition-colors"
        >
          <FiArrowLeft className="w-3.5 h-3.5" />
          <span>Return to Home</span>
        </Link>
      </div>
    </div>
  );
}

export default function SignInPage() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex items-center justify-center px-4 py-12">
      <Suspense
        fallback={
          <div className="text-sm font-mono text-slate-400">
            Loading sign in...
          </div>
        }
      >
        <SignInContent />
      </Suspense>
    </div>
  );
}
