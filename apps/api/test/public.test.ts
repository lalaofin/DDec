import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AlertsResponse, MapResponse, MetaResponse, StatsResponse, GuidanceResponse, RegionsResponse } from "@ddec/shared";
import { setup, teardown, type TestCtx } from "./helpers";

let ctx: TestCtx;
beforeAll(async () => {
  ctx = await setup();
});
afterAll(() => teardown(ctx));

describe("public information in demo mode", () => {
  it("reports that live sources are unavailable and demo mode is on", async () => {
    const res = await ctx.built.app.inject({ url: "/v1/meta" });
    const meta = res.json() as MetaResponse;
    expect(meta.demoModeEnabled).toBe(true);
    expect(meta.liveSourcesConfigured).toBe(false);
    expect(meta.overallHealth).toBe("not_configured");
    expect(meta.retention.photosDays).toBe(30);
  });

  it("lists demo regions, clearly flagged, without any precise geometry", async () => {
    const { regions } = (await ctx.built.app.inject({ url: "/v1/regions" })).json() as RegionsResponse;
    expect(regions.length).toBeGreaterThan(0);
    expect(regions.every((r) => r.isDemo)).toBe(true);
    for (const z of regions.flatMap((r) => r.zones)) {
      // centroids are rounded to one decimal (~11 km)
      expect(Math.round(z.approxCentroid!.lat * 10) / 10).toBe(z.approxCentroid!.lat);
    }
  });

  it("serves demo alerts that are always identified as fictional, with update times and sources", async () => {
    const res = await ctx.built.app.inject({ url: "/v1/alerts?regionId=demo-northvale" });
    expect(res.statusCode).toBe(200);
    const body = res.json() as AlertsResponse;
    expect(body.isDemo).toBe(true);
    expect(body.alerts.length).toBeGreaterThan(0);
    for (const a of body.alerts) {
      expect(a.isDemo).toBe(true);
      expect(a.title).toMatch(/^\[DEMO\]/);
      expect(a.publishedAt).toBeTruthy();
      expect(a.updatedAt).toBeTruthy();
      expect(body.sources.find((s) => s.id === a.sourceId)?.name).toMatch(/fictional/);
    }
    expect(body.overallHealth).toBe("ok");
  });

  it("does not show demo regions or data when demo mode is disabled", async () => {
    const other = await setup({ config: { demoModeEnabled: false } });
    try {
      const { regions } = (await other.built.app.inject({ url: "/v1/regions" })).json() as RegionsResponse;
      expect(regions).toHaveLength(0);
      const meta = (await other.built.app.inject({ url: "/v1/meta" })).json() as MetaResponse;
      expect(meta.liveSourcesConfigured).toBe(false);
      const g = (await other.built.app.inject({ url: "/v1/guidance?regionId=demo-northvale" })).json() as GuidanceResponse;
      expect(g.guidance.some((x) => x.isDemo)).toBe(false);
      expect(g.guidance.length).toBeGreaterThan(0); // bundled general guidance still shown
    } finally {
      await teardown(other);
    }
    ctx = await setup();
  });

  it("returns an aggregated map with zone-level counts only", async () => {
    const res = await ctx.built.app.inject({ url: "/v1/map?regionId=demo-northvale&period=7d" });
    const body = res.json() as MapResponse;
    expect(body.isDemo).toBe(true);
    const z2 = body.aggregate.cells.find((c) => c.zoneId === "demo-northvale-z2")!;
    expect(z2.counts.under_review).toBeGreaterThanOrEqual(3);
    // a single unconfirmed demo report (z9) stays hidden: below the threshold and too recent
    const z9 = body.aggregate.cells.find((c) => c.zoneId === "demo-northvale-z9")!;
    expect(z9.counts.under_review).toBe(0);
    // the rejected demo report (z6) never appears
    const z6 = body.aggregate.cells.find((c) => c.zoneId === "demo-northvale-z6")!;
    expect(z6.counts.under_review + z6.counts.confirmed).toBe(0);
    expect(res.body).not.toMatch(/"(lat|lon|latitude|longitude|userId|reporter\w*)":/);
  });

  it("validates map filters", async () => {
    const res = await ctx.built.app.inject({ url: "/v1/map?regionId=demo-northvale&period=1y" });
    expect(res.statusCode).toBe(400);
    const res2 = await ctx.built.app.inject({ url: "/v1/map?regionId=demo-northvale&statuses=rejected" });
    expect(res2.statusCode).toBe(400);
  });

  it("returns guidance with source and date, saying when it is not region-specific", async () => {
    const g = (await ctx.built.app.inject({ url: "/v1/guidance?regionId=demo-northvale&language=en" })).json() as GuidanceResponse;
    expect(g.regionSpecificAvailable).toBe(false);
    for (const item of g.guidance) {
      expect(item.sourceName.length).toBeGreaterThan(0);
      expect("issuedAt" in item).toBe(true);
    }
    expect(g.guidance.some((x) => x.regionId === null)).toBe(true);
  });

  it("returns retrospective, suppressed, demo-flagged statistics", async () => {
    const s = ((await ctx.built.app.inject({ url: "/v1/stats?regionId=demo-northvale&weeks=8" })).json() as StatsResponse).statistics;
    expect(s.isDemo).toBe(true);
    expect(s.buckets).toHaveLength(8);
    expect(new Date(s.periodEnd).getTime()).toBeLessThanOrEqual(Date.now());
    for (const b of s.buckets) {
      if (b.reportsReceived.suppressed) expect(b.reportsReceived.value).toBeNull();
      else expect(b.reportsReceived.value === 0 || b.reportsReceived.value! >= 3).toBe(true);
    }
  });

  it("answers unknown regions with a 404 and does not leak internals on errors", async () => {
    const res = await ctx.built.app.inject({ url: "/v1/alerts?regionId=nope" });
    expect(res.statusCode).toBe(404);
    const bad = await ctx.built.app.inject({ url: "/v1/alerts?regionId=" + encodeURIComponent("'; DROP TABLE x;--") });
    expect(bad.statusCode).toBe(400);
    expect(bad.body).not.toMatch(/stack|sql|postgres|at .*\.ts/i);
  });
});
