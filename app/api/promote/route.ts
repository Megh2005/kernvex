import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth-helpers";
import {
  getLatestManifest,
  getViolations,
  promoteViolation,
  saveManifest,
} from "@/lib/db";
import { compileIntentToManifest } from "@/lib/manifest";

const PromoteRequestSchema = z.object({
  violationId: z.string().min(1, "violationId is required"),
  rePrompt: z.string().min(3, "rePrompt must be at least 3 characters"),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { violationId, rePrompt } = PromoteRequestSchema.parse(body);

    const violations = await getViolations();
    const targetViolation = violations.find((v) => v._id === violationId);

    if (!targetViolation) {
      return NextResponse.json(
        { error: `Violation record '${violationId}' not found` },
        { status: 404 },
      );
    }

    const currentManifest = await getLatestManifest();
    const nextVersion = (currentManifest?.version || 1) + 1;
    const deltaCommitSha = Math.random().toString(16).substring(2, 9);

    // Generate versioned delta manifest incorporating the promotion intent
    const compiledDelta = await compileIntentToManifest(rePrompt, {
      previousManifest: currentManifest,
      repromptViolation: {
        target: targetViolation.event.target,
        reason: targetViolation.reason,
      },
    });

    const user = await getCurrentUser();

    // Save the promoted manifest as next version
    const newManifest = await saveManifest({
      ...compiledDelta,
      prompt: `${currentManifest.prompt} | [Promoted Fix]: ${rePrompt}`,
      repository: currentManifest.repository,
      commitSha: deltaCommitSha,
      version: nextVersion,
      createdAt: new Date().toISOString(),
      userId: user?.id,
      userEmail: user?.email || undefined,
    });

    // Mark the violation as promoted
    await promoteViolation(violationId, newManifest._id);

    return NextResponse.json(
      {
        success: true,
        message: `Violation ${violationId} successfully promoted to manifest v${nextVersion}`,
        manifest: newManifest,
      },
      { status: 200 },
    );
  } catch (error) {
    console.error("[API /api/promote POST]", error);
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Invalid promotion payload", details: error.issues },
        { status: 400 },
      );
    }
    return NextResponse.json(
      { error: "Failed to promote violation to manifest" },
      { status: 500 },
    );
  }
}
