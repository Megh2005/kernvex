import { NextResponse } from "next/server";
import { metricsStore } from "@/lib/metrics";

export async function GET() {
  const metricsText = metricsStore.renderPrometheusMetrics();

  return new NextResponse(metricsText, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; version=0.0.4; charset=utf-8",
      "Cache-Control": "no-cache, no-store, must-revalidate",
    },
  });
}
