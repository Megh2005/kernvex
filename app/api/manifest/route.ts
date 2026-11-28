import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth-helpers";
import {
  getAllManifests,
  getLatestManifest,
  saveManifest,
  seedDemoManifestIfEmpty,
} from "@/lib/db";
import { compileIntentToManifest } from "@/lib/manifest";

const ManifestRequestSchema = z.object({
  prompt: z.string().min(3, "Prompt must be at least 3 characters"),
  repository: z.string().optional().default("kernvex/runtime-app"),
  commitSha: z.string().optional(),
});

export async function GET() {
  try {
    await seedDemoManifestIfEmpty();
    const latest = await getLatestManifest();
    const history = await getAllManifests();

    return NextResponse.json({
      latest,
      history,
    });
  } catch (error) {
    console.error("[API /api/manifest GET]", error);
    return NextResponse.json(
      { error: "Failed to retrieve capability manifests" },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = ManifestRequestSchema.parse(body);

    const latest = await getLatestManifest();
    const nextVersion = (latest?.version || 0) + 1;
    const commitSha =
      parsed.commitSha || Math.random().toString(16).substring(2, 9);

    // Compile natural language intent to strictly typed capability manifest
    const compiled = await compileIntentToManifest(parsed.prompt, {
      previousManifest: latest,
    });

    // Get current authenticated user
    const user = await getCurrentUser();

    // Persist to MongoDB
    const saved = await saveManifest({
      ...compiled,
      prompt: parsed.prompt,
      repository: parsed.repository,
      commitSha,
      version: nextVersion,
      createdAt: new Date().toISOString(),
      userId: user?.id,
      userEmail: user?.email || undefined,
    });

    return NextResponse.json(saved, { status: 201 });
  } catch (error) {
    console.error("[API /api/manifest POST]", error);
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Invalid manifest payload", details: error.issues },
        { status: 400 },
      );
    }
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Failed to compile manifest",
      },
      { status: 500 },
    );
  }
}
