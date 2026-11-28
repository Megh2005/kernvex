import { NextResponse } from "next/server";
import { getCounters } from "@/lib/db";

export async function GET() {
  try {
    const counters = await getCounters();
    return NextResponse.json(counters);
  } catch (error) {
    console.error("[API /api/counters GET]", error);
    return NextResponse.json(
      { error: "Failed to fetch counters" },
      { status: 500 },
    );
  }
}
