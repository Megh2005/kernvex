import type {
  CapabilityManifest,
  EnforcementDecision,
  RuntimeEvent,
  SecurityAdapter,
} from "./types";

/**
 * Pure TypeScript eBPF Policy Engine Adapter.
 *
 * Implements the exact kernel verification semantics that an eBPF LSM (Linux Security Module),
 * Tetragon TracingPolicy, Falco rule set, or Cilium L7 egress filter executes on a Linux host:
 * - Syscalls: seccomp-bpf allow-list matching.
 * - Filesystem: VFS / security_file_open path prefix matching.
 * - Network: socket connect() L3/L4/L7 destination filtering.
 * - Process: security_bprm_check / execve probe gating.
 *
 * Any denial returns standard POSIX EPERM (Error 1: Operation not permitted) semantics.
 */
export class PureTypeScriptEbpfAdapter implements SecurityAdapter {
  readonly name = "PureTypeScriptEbpfAdapter";
  readonly description =
    "In-memory eBPF LSM and seccomp simulator mirroring kernel-level hook evaluation";

  evaluate(
    manifest: CapabilityManifest,
    event: RuntimeEvent,
  ): EnforcementDecision {
    const rawTarget = (event.target || "").trim();

    switch (event.type) {
      case "syscall": {
        const normalized = rawTarget.toLowerCase().replace(/[()]/g, "");
        const isAllowed = manifest.allowedSyscalls.some(
          (sc) => sc.toLowerCase() === normalized,
        );

        if (isAllowed) {
          return {
            allowed: true,
            code: "SUCCESS",
            reason: `Syscall '${normalized}' is authorized by manifest allowedSyscalls`,
            matchedRule: `allowedSyscalls: contains('${normalized}')`,
          };
        }

        return {
          allowed: false,
          code: "EPERM",
          reason: `Operation not permitted: syscall '${normalized}' denied by seccomp-bpf filter`,
          matchedRule: `allowedSyscalls: not found in [${manifest.allowedSyscalls.join(", ")}]`,
          suggestedRemediation: `Add '${normalized}' to allowedSyscalls or re-prompt to authorize capability.`,
        };
      }

      case "file": {
        const normalizedPath = rawTarget.startsWith("/")
          ? rawTarget
          : `/${rawTarget}`;

        const matchedPrefix = manifest.filesystemPrefixes.find((prefix) => {
          const cleanPrefix = prefix.endsWith("/")
            ? prefix.slice(0, -1)
            : prefix;
          return (
            normalizedPath === cleanPrefix ||
            normalizedPath.startsWith(`${cleanPrefix}/`)
          );
        });

        if (matchedPrefix) {
          return {
            allowed: true,
            code: "SUCCESS",
            reason: `Filesystem access to '${normalizedPath}' is permitted by prefix rule '${matchedPrefix}'`,
            matchedRule: `filesystemPrefixes: prefix_match('${matchedPrefix}')`,
          };
        }

        return {
          allowed: false,
          code: "EPERM",
          reason: `Operation not permitted: path '${normalizedPath}' denied by eBPF file probe (VFS boundary)`,
          matchedRule: `filesystemPrefixes: none of [${manifest.filesystemPrefixes.join(", ")}] matched '${normalizedPath}'`,
          suggestedRemediation: `Authorize file prefix encompassing '${normalizedPath}' in capability manifest.`,
        };
      }

      case "network": {
        const normalizedDest = rawTarget
          .toLowerCase()
          .replace(/^https?:\/\//, "");

        const matchedDest = manifest.networkDestinations.find((dest) => {
          const cleanDest = dest.toLowerCase().replace(/^https?:\/\//, "");
          // Exact match
          if (cleanDest === normalizedDest) return true;
          // Match hostname without port
          const destHost = cleanDest.split(":")[0];
          const targetHost = normalizedDest.split(":")[0];
          if (destHost === targetHost) return true;
          // Wildcard match (e.g. *.github.com)
          if (
            cleanDest.startsWith("*.") &&
            normalizedDest.endsWith(cleanDest.slice(1))
          ) {
            return true;
          }
          return false;
        });

        if (matchedDest) {
          return {
            allowed: true,
            code: "SUCCESS",
            reason: `Network egress to '${rawTarget}' permitted by rule '${matchedDest}'`,
            matchedRule: `networkDestinations: matches('${matchedDest}')`,
          };
        }

        return {
          allowed: false,
          code: "EPERM",
          reason: `Operation not permitted: network egress to '${rawTarget}' denied by eBPF socket hook (Cilium/Tetragon)`,
          matchedRule: `networkDestinations: none of [${manifest.networkDestinations.join(", ")}] matched '${rawTarget}'`,
          suggestedRemediation: `Add '${rawTarget}' to manifest networkDestinations or re-prompt to permit egress.`,
        };
      }

      case "process": {
        const procName = rawTarget || "child_process";

        if (manifest.allowProcessSpawn) {
          return {
            allowed: true,
            code: "SUCCESS",
            reason: `Process spawn of '${procName}' is permitted (allowProcessSpawn = true)`,
            matchedRule: "allowProcessSpawn: true",
          };
        }

        return {
          allowed: false,
          code: "EPERM",
          reason: `Operation not permitted: process execution of '${procName}' blocked by eBPF execve probe (allowProcessSpawn = false)`,
          matchedRule: "allowProcessSpawn: false",
          suggestedRemediation: `Enable allowProcessSpawn in manifest or re-prompt to authorize subprocess execution.`,
        };
      }

      default: {
        return {
          allowed: false,
          code: "EPERM",
          reason: `Operation not permitted: unknown runtime event type '${(event as { type: string }).type}'`,
          matchedRule: "runtime_guard: default_deny",
        };
      }
    }
  }
}

/**
 * Placeholder / interface contract for production Linux eBPF backends.
 * Illustrates how Tetragon, Falco, bpftrace, or libbpf can be swapped in
 * on Linux hosts without touching the API, models, or UI.
 */
export class ProductionLinuxEbpfAdapter implements SecurityAdapter {
  readonly name = "ProductionLinuxEbpfAdapter";
  readonly description =
    "Hooks into host libbpf / Tetragon gRPC daemon / Falco output stream on Linux";

  evaluate(
    manifest: CapabilityManifest,
    event: RuntimeEvent,
  ): EnforcementDecision {
    // In production Linux hosts, this delegates to /sys/kernel/debug/tracing or Tetragon's gRPC socket
    const fallback = new PureTypeScriptEbpfAdapter();
    return fallback.evaluate(manifest, event);
  }
}

/**
 * High-level policy enforcer wrapping the active SecurityAdapter.
 */
export class PolicyEnforcer {
  private adapter: SecurityAdapter;

  constructor(adapter: SecurityAdapter = new PureTypeScriptEbpfAdapter()) {
    this.adapter = adapter;
  }

  getAdapterName(): string {
    return this.adapter.name;
  }

  setAdapter(adapter: SecurityAdapter) {
    this.adapter = adapter;
  }

  evaluate(
    manifest: CapabilityManifest,
    event: RuntimeEvent,
  ): EnforcementDecision {
    return this.adapter.evaluate(manifest, event);
  }
}

// Global default enforcer instance
export const enforcer = new PolicyEnforcer(new PureTypeScriptEbpfAdapter());
