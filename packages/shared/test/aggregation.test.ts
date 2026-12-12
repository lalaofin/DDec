import { describe, expect, it } from "vitest";
import {
  aggregateForMap,
  aggregateStatistics,
  isLikelyDuplicate,
  safeCount,
  DEFAULT_AGGREGATION_POLICY,
  type MapInputItem,
} from "../src";

const now = new Date("2026-12-12T12:00:00Z");
const ago = (min: number) => new Date(now.getTime() - min * 60_000).toISOString();
const zones = ["z1", "z2", "z3"];
const allFilters = {
  period: "7d" as const,
  statuses: ["official", "confirmed", "under_review"] as ("official" | "confirmed" | "under_review")[],
  types: ["official_information", "incident", "report_summary"] as ("official_information" | "incident" | "report_summary")[],
};
const report = (zone: string, minAgo: number, status: MapInputItem["status"] = "unconfirmed"): MapInputItem => ({
  zoneIds: [zone],
  status,
  type: "report_summary",
  at: ago(minAgo),
  isDemo: false,
});

describe("map aggregation", () => {
  it("hides unconfirmed reports below the k-threshold", () => {
    const agg = aggregateForMap([report("z1", 120), report("z1", 130)], zones, allFilters, now);
    expect(agg.cells.find((c) => c.zoneId === "z1")!.counts.under_review).toBe(0);
  });

  it("shows unconfirmed reports at or above the k-threshold", () => {
    const agg = aggregateForMap([report("z1", 120), report("z1", 130), report("z1", 140)], zones, allFilters, now);
    expect(agg.cells.find((c) => c.zoneId === "z1")!.counts.under_review).toBe(3);
  });

  it("delays unconfirmed reports and confirmed incidents", () => {
    const fresh = [report("z1", 10), report("z1", 20), report("z1", 30)];
    const agg = aggregateForMap(fresh, zones, allFilters, now);
    expect(agg.cells.find((c) => c.zoneId === "z1")!.counts.under_review).toBe(0);
    const conf = aggregateForMap([report("z2", 10, "confirmed")], zones, allFilters, now);
    expect(conf.cells.find((c) => c.zoneId === "z2")!.counts.confirmed).toBe(0);
  });

  it("shows official information without delay", () => {
    const agg = aggregateForMap(
      [{ zoneIds: ["z3"], status: "official", type: "official_information", at: ago(1), isDemo: false }],
      zones,
      allFilters,
      now,
    );
    expect(agg.cells.find((c) => c.zoneId === "z3")!.counts.official).toBe(1);
  });

  it("never publishes rejected or duplicate items", () => {
    const items = [1, 2, 3, 4].map((i) => report("z1", 100 + i, "rejected")).concat([report("z1", 200, "duplicate")]);
    const agg = aggregateForMap(items, zones, allFilters, now);
    const c = agg.cells.find((x) => x.zoneId === "z1")!;
    expect(c.counts.official + c.counts.confirmed + c.counts.under_review).toBe(0);
  });

  it("ignores unknown zones and items outside the period", () => {
    const agg = aggregateForMap([report("elsewhere", 120), report("z1", 8 * 24 * 60)], zones, allFilters, now);
    expect(agg.cells.every((c) => c.counts.under_review === 0)).toBe(true);
    expect(agg.cells.map((c) => c.zoneId)).toEqual(zones);
  });

  it("applies status and type filters", () => {
    const items = [report("z1", 120), report("z1", 130), report("z1", 140)];
    const agg = aggregateForMap(items, zones, { ...allFilters, statuses: ["official"] }, now);
    expect(agg.cells.find((c) => c.zoneId === "z1")!.counts.under_review).toBe(0);
    const agg2 = aggregateForMap(items, zones, { ...allFilters, types: ["incident"] }, now);
    expect(agg2.cells.find((c) => c.zoneId === "z1")!.counts.under_review).toBe(0);
  });

  it("outputs only coarse, non-locating fields (no coordinates, no sequences, no users)", () => {
    const agg = aggregateForMap([report("z1", 120), report("z1", 130), report("z1", 140)], zones, allFilters, now);
    const keys: string[] = [];
    const walk = (v: unknown) => {
      if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) (keys.push(k.toLowerCase()), walk(x));
    };
    walk(agg);
    for (const forbidden of ["lat", "lon", "latitude", "longitude", "userid", "user", "trajectory", "heading", "speed", "path", "sequence"]) {
      expect(keys).not.toContain(forbidden);
    }
    const c = agg.cells.find((x) => x.zoneId === "z1")!;
    expect(Object.keys(c).sort()).toEqual(["containsDemo", "counts", "latestBucketStart", "zoneId"]);
    // time is bucketed to whole multiples of the bucket size
    expect(new Date(c.latestBucketStart!).getUTCHours() % DEFAULT_AGGREGATION_POLICY.timeBucketHours).toBe(0);
    expect(new Date(c.latestBucketStart!).getUTCMinutes()).toBe(0);
  });

  it("flags demo data", () => {
    const agg = aggregateForMap(
      [{ zoneIds: ["z1"], status: "official", type: "official_information", at: ago(5), isDemo: true }],
      zones,
      allFilters,
      now,
    );
    expect(agg.cells.find((c) => c.zoneId === "z1")!.containsDemo).toBe(true);
  });
});

describe("statistics", () => {
  it("suppresses small counts", () => {
    expect(safeCount(0, 3)).toEqual({ value: 0, suppressed: false, label: "0" });
    expect(safeCount(2, 3).suppressed).toBe(true);
    expect(safeCount(2, 3).value).toBeNull();
    expect(safeCount(3, 3).label).toBe("3");
  });

  it("excludes the current week and duplicate reports, and counts per region", () => {
    const monday = new Date("2026-12-07T00:00:00Z"); // current week start for `now`
    const lastWeek = new Date(monday.getTime() - 3 * 86_400_000).toISOString();
    const thisWeek = new Date(monday.getTime() + 86_400_000).toISOString();
    const reports = [
      ...Array.from({ length: 4 }, () => ({ receivedAt: lastWeek, state: "under_review" as const, isDemo: false })),
      { receivedAt: lastWeek, state: "duplicate" as const, isDemo: false },
      { receivedAt: thisWeek, state: "confirmed" as const, isDemo: false },
    ];
    const s = aggregateStatistics("r1", reports, [], 4, now);
    expect(s.periodEnd).toBe(monday.toISOString());
    expect(s.buckets.at(-1)!.reportsReceived.value).toBe(4);
    expect(s.totals.reportsReceived.value).toBe(4);
    expect(s.method).toMatch(/current week is excluded/);
  });
});

describe("duplicate detection", () => {
  const base = { zoneId: "z1", category: "other", windowStart: ago(60), windowEnd: ago(30) };
  it("detects overlapping windows for the same zone and category", () => {
    expect(isLikelyDuplicate(base, { ...base, windowStart: ago(45), windowEnd: ago(15) })).toBe(true);
  });
  it("does not match a different zone or category", () => {
    expect(isLikelyDuplicate(base, { ...base, zoneId: "z2" })).toBe(false);
    expect(isLikelyDuplicate(base, { ...base, category: "debris_seen" })).toBe(false);
  });
  it("does not match windows far apart", () => {
    expect(isLikelyDuplicate(base, { ...base, windowStart: ago(600), windowEnd: ago(500) })).toBe(false);
  });
});
