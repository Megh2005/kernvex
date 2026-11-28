import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth-helpers";
import { getLatestManifest, getManifestById, saveViolation } from "@/lib/db";
import { enforcer } from "@/lib/enforcer";
import { metricsStore } from "@/lib/metrics";
import type { RuntimeEventType } from "@/lib/types";

const SimulateEventSchema = z.object({
  type: z.enum(["syscall", "file", "network", "process"]),
  target: z.string().min(1, "Target cannot be empty"),
  manifestId: z.string().optional(),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { type, target, manifestId } = SimulateEventSchema.parse(body);

    const manifest =
      (manifestId ? await getManifestById(manifestId) : null) ||
      (await getLatestManifest());
    metricsStore.incrementEventsEvaluated();

    // Evaluate against pure TypeScript eBPF policy engine
    const decision = enforcer.evaluate(manifest, {
      type: type as RuntimeEventType,
      target,
    });

    if (!decision.allowed) {
      // Denial: Record structured violation in MongoDB and return EPERM semantics
      const user = await getCurrentUser();
      const violation = await saveViolation({
        event: {
          type: type as RuntimeEventType,
          target,
          timestamp: new Date().toISOString(),
        },
        manifestId: manifest._id,
        prompt: manifest.prompt,
        commitSha: manifest.commitSha,
        reason: decision.reason,
        matchedRule: decision.matchedRule,
        blockedAt: new Date().toISOString(),
        promoted: false,
        userId: user?.id,
        userEmail: user?.email || undefined,
      });

      return NextResponse.json(
        {
          allowed: false,
          code: "EPERM",
          error: "Operation not permitted",
          reason: decision.reason,
          matchedRule: decision.matchedRule,
          suggestedRemediation: decision.suggestedRemediation,
          violation,
        },
        { status: 403 },
      );
    }

    // Success: Operation permitted by capability manifest
    return NextResponse.json(
      {
        allowed: true,
        code: "SUCCESS",
        reason: decision.reason,
        matchedRule: decision.matchedRule,
      },
      { status: 200 },
    );
  } catch (error) {
    console.error("[API /api/simulate POST]", error);
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Invalid simulation event format", details: error.issues },
        { status: 400 },
      );
    }
    return NextResponse.json(
      { error: "Internal simulation enforcer error" },
      { status: 500 },
    );
  }
}
