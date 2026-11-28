import { expect, test } from "@playwright/test";

test.describe("Kernvex Smoke Test Suite", () => {
  test("dashboard renders header, counters, and capability manifest viewer", async ({
    page,
  }) => {
    await page.goto("/");

    // Verify header and brand
    await expect(page.locator("h1")).toContainText("Kernvex");

    // Verify counters strip
    await expect(page.getByText("Manifests Created")).toBeVisible();
    await expect(page.getByText("Events Evaluated")).toBeVisible();
    await expect(page.getByText("Violations Blocked")).toBeVisible();

    // Verify manifest viewer sections
    await expect(page.getByText("Active Capability Manifest")).toBeVisible();
    await expect(page.getByText("Allowed Syscalls")).toBeVisible();
    await expect(page.getByText("Filesystem Prefixes")).toBeVisible();
    await expect(page.getByText("Network Destinations")).toBeVisible();
    await expect(page.getByText("Process Spawn Allowed")).toBeVisible();

    // Verify runtime event simulator is present
    await expect(page.getByText("Runtime Event Simulator")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Simulate Runtime Event" }),
    ).toBeVisible();
  });

  test("metrics endpoint returns Prometheus formatted counters", async ({
    request,
  }) => {
    const response = await request.get("/api/metrics");
    expect(response.ok()).toBeTruthy();
    const text = await response.text();
    expect(text).toContain("kernvex_manifests_created_total");
    expect(text).toContain("kernvex_events_evaluated_total");
    expect(text).toContain("kernvex_violations_blocked_total");
  });
});
