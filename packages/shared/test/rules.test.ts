import { describe, expect, it } from "vitest";
import {
  applyModerationDecision,
  containsPreciseLocation,
  evaluateFreshness,
  nearestZoneId,
  overallHealth,
  reportInputSchema,
  roundReportWindow,
  statusToDisplayCategory,
  buildDemoAlerts,
  buildDemoReports,
  DEMO_REGIONS,
  DEMO_SOURCES,
  DEMO_GUIDANCE,
  BUNDLED_GUIDANCE,
  STATUS_STYLES,
  t,
  notificationTitle,
  DEFAULT_NOTIFICATION_PREFERENCES,
} from "../src";

const now = new Date("2026-12-12T12:00:00Z");

describe("verification state machine", () => {
  it("requires a competent-source reference to confirm", () => {
    expect(() => applyModerationDecision("under_review", "confirm")).toThrow(/competent source/);
    expect(applyModerationDecision("under_review", "confirm", { sourceReference: "Civil protection bulletin 12" })).toBe("confirmed");
  });
  it("requires the original id to mark a duplicate", () => {
    expect(() => applyModerationDecision("under_review", "mark_duplicate")).toThrow();
    expect(applyModerationDecision("under_review", "mark_duplicate", { duplicateOfId: "x" })).toBe("duplicate");
  });
  it("does not allow changing final states", () => {
    for (const s of ["confirmed", "rejected", "duplicate"] as const) {
      expect(() => applyModerationDecision(s, "reject")).toThrow();
    }
  });
  it("maps statuses to display categories, with demo taking precedence", () => {
    expect(statusToDisplayCategory("unconfirmed", false)).toBe("under_review");
    expect(statusToDisplayCategory("official", true)).toBe("demo");
    expect(statusToDisplayCategory("rejected", false)).toBeNull();
  });
  it("gives every display category a text label and symbol (not colour alone)", () => {
    for (const st of Object.values(STATUS_STYLES)) {
      expect(st.label.length).toBeGreaterThan(3);
      expect(st.symbol.length).toBeGreaterThan(0);
    }
    expect(new Set(Object.values(STATUS_STYLES).map((s) => s.symbol)).size).toBe(4);
    expect(new Set(Object.values(STATUS_STYLES).map((s) => s.pattern)).size).toBe(4);
  });
});

describe("freshness", () => {
  it("classifies source health conservatively", () => {
    expect(evaluateFreshness(null, now)).toBe("unavailable");
    expect(evaluateFreshness(new Date(now.getTime() - 5 * 60_000), now)).toBe("ok");
    expect(evaluateFreshness(new Date(now.getTime() - 45 * 60_000), now)).toBe("stale");
    expect(evaluateFreshness(new Date(now.getTime() - 4 * 3600_000), now)).toBe("unavailable");
    expect(overallHealth([])).toBe("not_configured");
    expect(overallHealth(["ok", "stale"])).toBe("stale");
    expect(overallHealth(["ok", "unavailable"])).toBe("unavailable");
  });
});

describe("location minimisation", () => {
  const zones = DEMO_REGIONS[0]!.zones;
  it("returns only a zone id, never coordinates", () => {
    const c = zones[4]!.approxCentroid!;
    const id = nearestZoneId({ lat: c.lat + 0.04, lon: c.lon - 0.03 }, zones);
    expect(id).toBe(zones[4]!.id);
    expect(typeof id).toBe("string");
  });
  it("returns null far from any zone (manual selection instead)", () => {
    expect(nearestZoneId({ lat: 48.85, lon: 2.35 }, zones)).toBeNull();
  });
  it("detects coordinates, plus codes and links in free text", () => {
    expect(containsPreciseLocation("near 48.8566, 2.3522")).toBe(true);
    expect(containsPreciseLocation("48°51'N")).toBe(true);
    expect(containsPreciseLocation("8FW4V75V+8Q")).toBe(true);
    expect(containsPreciseLocation("see https://maps.example/x")).toBe(true);
    expect(containsPreciseLocation("loud noise for about 2 minutes")).toBe(false);
  });
  it("rounds report windows outward to 15 minutes", () => {
    const w = roundReportWindow("2026-12-12T10:07:00Z", "2026-12-12T10:22:00Z");
    expect(w.start.toISOString()).toBe("2026-12-12T10:00:00.000Z");
    expect(w.end.toISOString()).toBe("2026-12-12T10:30:00.000Z");
  });
});

describe("report input validation", () => {
  const schema = reportInputSchema(() => now);
  const valid = {
    regionId: "demo-northvale",
    zoneId: "demo-northvale-z1",
    category: "aerial_object_heard",
    windowStart: "2026-12-12T11:00:00.000Z",
    windowEnd: "2026-12-12T11:30:00.000Z",
    description: "Loud buzzing",
    acknowledgedNotConfirmation: true,
  };
  it("accepts a valid report", () => expect(schema.safeParse(valid).success).toBe(true));
  it("requires the not-a-confirmation acknowledgement", () =>
    expect(schema.safeParse({ ...valid, acknowledgedNotConfirmation: false }).success).toBe(false));
  it("rejects future, too old, too long, and reversed windows", () => {
    expect(schema.safeParse({ ...valid, windowEnd: "2026-12-12T13:00:00.000Z" }).success).toBe(false);
    expect(schema.safeParse({ ...valid, windowStart: "2026-12-01T00:00:00.000Z" }).success).toBe(false);
    expect(schema.safeParse({ ...valid, windowStart: "2026-12-12T01:00:00.000Z" }).success).toBe(false);
    expect(schema.safeParse({ ...valid, windowStart: "2026-12-12T11:40:00.000Z" }).success).toBe(false);
  });
  it("rejects precise locations and over-long descriptions", () => {
    expect(schema.safeParse({ ...valid, description: "at 50.4501, 30.5234" }).success).toBe(false);
    expect(schema.safeParse({ ...valid, description: "x".repeat(281) }).success).toBe(false);
  });
  it("rejects unknown fields such as coordinates by stripping them", () => {
    const r = schema.safeParse({ ...valid, lat: 50.45, lon: 30.52 });
    expect(r.success).toBe(true);
    expect(r.success && "lat" in r.data).toBe(false);
  });
});

describe("demo data is always identifiable as fictional", () => {
  it("marks every demo item", () => {
    expect(DEMO_REGIONS.every((r) => r.isDemo && /fictional/i.test(r.name))).toBe(true);
    expect(DEMO_SOURCES.every((s) => s.isDemo && /fictional/i.test(s.name))).toBe(true);
    const alerts = buildDemoAlerts(now);
    expect(alerts.every((a) => a.isDemo && a.title.startsWith("[DEMO]"))).toBe(true);
    expect(buildDemoReports(now).every((r) => r.isDemo)).toBe(true);
    expect(DEMO_GUIDANCE.every((g) => g.isDemo && g.title.startsWith("[DEMO]"))).toBe(true);
  });
  it("demo zones cannot match a real location", () => {
    for (const z of DEMO_REGIONS.flatMap((r) => r.zones)) {
      expect(Math.abs(z.approxCentroid!.lat)).toBeLessThan(5);
      expect(z.approxCentroid!.lon).toBeLessThan(-15);
    }
  });
  it("bundled guidance is real-world general guidance but marked unvalidated and not region-specific", () => {
    for (const g of BUNDLED_GUIDANCE) {
      expect(g.isDemo).toBe(false);
      expect(g.validatedByCompetentOrg).toBe(false);
      expect(g.regionId).toBeNull();
      expect(g.steps.join(" ")).not.toMatch(/\b(approach it|pick it up|disable it)\b/i);
    }
  });
});

describe("copy and notifications", () => {
  it("has the no-guarantee notice in every language", () => {
    expect(t("en", "notice.noGuarantee")).toMatch(/does not mean no danger/);
    expect(t("fr", "notice.noGuarantee")).toMatch(/absence de danger/);
  });
  it("labels demo notifications and keeps defaults restrained", () => {
    expect(notificationTitle("official_alerts", true)).toMatch(/^\[DEMO/);
    expect(DEFAULT_NOTIFICATION_PREFERENCES.important_guidance).toBe(false);
    expect(DEFAULT_NOTIFICATION_PREFERENCES.data_availability).toBe(false);
  });
});
