import { describe, expect, it } from "vitest";
import { PolicyEnforcer, PureTypeScriptEbpfAdapter } from "./enforcer";
import { CapabilityManifestSchema } from "./manifest";
import type { CapabilityManifest } from "./types";

const testManifest: CapabilityManifest = {
  allowedSyscalls: ["read", "write", "openat", "close", "socket", "connect"],
  filesystemPrefixes: ["/app/data", "/tmp", "/etc/ssl/certs"],
  networkDestinations: [
    "api.github.com:443",
    "10.0.0.0/8",
    "cluster0.mongodb.net:27017",
  ],
  allowProcessSpawn: false,
};

describe("PureTypeScriptEbpfAdapter Kernel Enforcement Semantics", () => {
  const adapter = new PureTypeScriptEbpfAdapter();

  describe("System Call Seccomp Filtering", () => {
    it("allows authorized syscalls in manifest", () => {
      const decision = adapter.evaluate(testManifest, {
        type: "syscall",
        target: "openat",
      });
      expect(decision.allowed).toBe(true);
      expect(decision.code).toBe("SUCCESS");
      expect(decision.matchedRule).toContain("openat");
    });

    it("blocks unauthorized syscalls with EPERM semantics", () => {
      const decision = adapter.evaluate(testManifest, {
        type: "syscall",
        target: "ptrace",
      });
      expect(decision.allowed).toBe(false);
      expect(decision.code).toBe("EPERM");
      expect(decision.reason).toContain("denied by seccomp-bpf filter");
    });
  });

  describe("Filesystem VFS Boundary Filtering", () => {
    it("allows paths matching authorized prefix", () => {
      const decision = adapter.evaluate(testManifest, {
        type: "file",
        target: "/app/data/subfolder/config.json",
      });
      expect(decision.allowed).toBe(true);
      expect(decision.code).toBe("SUCCESS");
      expect(decision.matchedRule).toContain("/app/data");
    });

    it("blocks path traversal outside authorized prefixes with EPERM", () => {
      const decision = adapter.evaluate(testManifest, {
        type: "file",
        target: "/etc/shadow",
      });
      expect(decision.allowed).toBe(false);
      expect(decision.code).toBe("EPERM");
      expect(decision.reason).toContain("VFS boundary");
    });
  });

  describe("Network Socket Egress Filtering", () => {
    it("allows egress to exact authorized endpoint", () => {
      const decision = adapter.evaluate(testManifest, {
        type: "network",
        target: "api.github.com:443",
      });
      expect(decision.allowed).toBe(true);
      expect(decision.code).toBe("SUCCESS");
    });

    it("blocks egress to unauthorized IP or cloud metadata service", () => {
      const decision = adapter.evaluate(testManifest, {
        type: "network",
        target: "169.254.169.254:80",
      });
      expect(decision.allowed).toBe(false);
      expect(decision.code).toBe("EPERM");
      expect(decision.reason).toContain("denied by eBPF socket hook");
    });
  });

  describe("Process Execution Gating", () => {
    it("blocks child process spawning when allowProcessSpawn is false", () => {
      const decision = adapter.evaluate(testManifest, {
        type: "process",
        target: "/bin/bash",
      });
      expect(decision.allowed).toBe(false);
      expect(decision.code).toBe("EPERM");
      expect(decision.matchedRule).toBe("allowProcessSpawn: false");
    });

    it("allows child process spawning when allowProcessSpawn is true", () => {
      const permissiveManifest: CapabilityManifest = {
        ...testManifest,
        allowProcessSpawn: true,
      };
      const decision = adapter.evaluate(permissiveManifest, {
        type: "process",
        target: "/bin/bash",
      });
      expect(decision.allowed).toBe(true);
      expect(decision.code).toBe("SUCCESS");
      expect(decision.matchedRule).toBe("allowProcessSpawn: true");
    });
  });
});

describe("PolicyEnforcer High-level Engine", () => {
  it("wraps default PureTypeScriptEbpfAdapter", () => {
    const enforcer = new PolicyEnforcer();
    expect(enforcer.getAdapterName()).toBe("PureTypeScriptEbpfAdapter");

    const decision = enforcer.evaluate(testManifest, {
      type: "syscall",
      target: "read",
    });
    expect(decision.allowed).toBe(true);
  });
});

describe("CapabilityManifestSchema Validation", () => {
  it("validates a compliant manifest structure", () => {
    const parsed = CapabilityManifestSchema.parse(testManifest);
    expect(parsed.allowedSyscalls).toHaveLength(6);
    expect(parsed.allowProcessSpawn).toBe(false);
  });

  it("rejects an invalid manifest with empty syscalls", () => {
    expect(() =>
      CapabilityManifestSchema.parse({
        allowedSyscalls: [],
        filesystemPrefixes: ["/app"],
        networkDestinations: [],
        allowProcessSpawn: false,
      }),
    ).toThrow();
  });
});
