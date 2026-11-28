import { NextResponse } from "next/server";
import { getViolations } from "@/lib/db";

export async function GET() {
  try {
    const violations = await getViolations();
    return NextResponse.json(violations);
  } catch (error) {
    console.error("[API /api/violations GET]", error);
    return NextResponse.json(
      { error: "Failed to fetch violation records" },
      { status: 500 },
    );
  }
}
