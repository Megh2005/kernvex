/**
 * Kernvex Core Type Definitions
 * Shared across the manifest compiler, eBPF enforcer, API routes, and UI.
 */

export interface CapabilityManifest {
  allowedSyscalls: string[];
  filesystemPrefixes: string[];
  networkDestinations: string[];
  allowProcessSpawn: boolean;
}

export interface StoredManifestDocument extends CapabilityManifest {
  _id: string;
  prompt: string;
  repository: string;
  commitSha: string;
  version: number;
  createdAt: string;
  userId?: string;
  userEmail?: string;
}

export type RuntimeEventType = "syscall" | "file" | "network" | "process";

export interface RuntimeEvent {
  type: RuntimeEventType;
  target: string;
  timestamp?: string;
}

export interface ViolationRecord {
  _id: string;
  event: RuntimeEvent;
  manifestId: string;
  prompt: string;
  commitSha: string;
  reason: string;
  matchedRule?: string;
  blockedAt: string;
  promoted: boolean;
  promotedManifestId?: string;
  userId?: string;
  userEmail?: string;
}

export interface EnforcementDecision {
  allowed: boolean;
  code: "SUCCESS" | "EPERM";
  reason: string;
  matchedRule?: string;
  suggestedRemediation?: string;
}

export interface SecurityAdapter {
  readonly name: string;
  readonly description: string;
  evaluate(
    manifest: CapabilityManifest,
    event: RuntimeEvent,
  ): EnforcementDecision;
}

export interface DashboardCounters {
  manifestsCreated: number;
  eventsEvaluated: number;
  violationsBlocked: number;
  violationsPromoted: number;
}

export interface UserProfile {
  _id: string;
  name?: string | null;
  email?: string | null;
  image?: string | null;
  role: "developer" | "admin" | "security_engineer";
  createdAt: string;
  emailVerified?: Date | null;
}
