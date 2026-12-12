import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DEMO_SOURCES, type AlertsResponse } from "@ddec/shared";
import { setup, teardown, type TestCtx } from "./helpers";
import { AlertSourceService, DemoAlertSource, JsonFeedAlertSource, type AlertSourceAdapter } from "../src/services/alertSources";

const official = {
  id: "test-official",
  name: "Test Authority",
  kind: "official_authority" as const,
  provenance: "Test fixture",
  isDemo: false,
  enabled: true,
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
};

function feed(items: unknown[], ok = true): typeof fetch {
  return (async () =>
    ({
      ok,
      status: ok ? 200 : 503,
      json: async () => ({ alerts: items }),
    }) as Response) as typeof fetch;
}

const item = (over: Record<string, unknown> = {}) => ({
  id: "a1",
  regionId: "demo-northvale",
  zoneIds: ["demo-northvale-z1"],
  type: "official_information",
  severity: "advisory",
  status: "official",
  title: "Test alert",
  body: "Body",
  publishedAt: new Date(Date.now() - 3600_000).toISOString(),
  updatedAt: new Date(Date.now() - 3000_000).toISOString(),
  ...over,
});

let ctx: TestCtx;
let current: typeof fetch = feed([item()]);
const proxyFetch: typeof fetch = (...a) => current(...a);

beforeAll(async () => {
  ctx = await setup({
    alertSources: (db) =>
      new AlertSourceService(db, [
        new DemoAlertSource(DEMO_SOURCES[0]!),
        new JsonFeedAlertSource(official, "https://feed.invalid/alerts.json", proxyFetch) as AlertSourceAdapter,
      ]),
  });
});
afterAll(() => teardown(ctx));

describe("alert sources", () => {
  it("imports valid items, skips incomplete ones and unknown areas", async () => {
    current = feed([item(), item({ id: "bad", title: undefined }), item({ id: "nowhere", zoneIds: ["unknown-zone"] })]);
    const [, res] = await ctx.built.services.sources.syncAll();
    expect(res!.ok).toBe(true);
    expect(res!.skipped).toBe(1);
    const ids = (await ctx.db.query("SELECT id FROM alerts WHERE source_id='test-official'")).rows.map((r) => r.id);
    expect(ids).toEqual(["test-official:a1"]);
  });

  it("keeps the newest version when data conflicts", async () => {
    current = feed([item({ title: "Older version", updatedAt: new Date(Date.now() - 7200_000).toISOString() })]);
    await ctx.built.services.sources.syncAll();
    const t = (await ctx.db.query("SELECT title FROM alerts WHERE id='test-official:a1'")).rows[0].title;
    expect(t).toBe("Test alert");
    current = feed([item({ title: "Newer version", updatedAt: new Date().toISOString() })]);
    const [, res] = await ctx.built.services.sources.syncAll();
    expect(res!.updatedAlertIds).toEqual(["test-official:a1"]);
  });

  it("keeps previous alerts and reports stale/unavailable when a source fails", async () => {
    current = feed([], false);
    const [, res] = await ctx.built.services.sources.syncAll();
    expect(res!.ok).toBe(false);
    expect((await ctx.db.query("SELECT 1 FROM alerts WHERE id='test-official:a1'")).rowCount).toBe(1);
    await ctx.db.query("UPDATE alert_sources SET last_success_at = now() - interval '45 minutes' WHERE id='test-official'");
    let st = (await ctx.built.services.sources.statuses()).find((s) => s.sourceId === "test-official")!;
    expect(st.health).toBe("stale");
    await ctx.db.query("UPDATE alert_sources SET last_success_at = now() - interval '5 hours' WHERE id='test-official'");
    st = (await ctx.built.services.sources.statuses()).find((s) => s.sourceId === "test-official")!;
    expect(st.health).toBe("unavailable");
    expect(st.message).not.toMatch(/503|http|error:/i);
  });

  it("hides alerts from a source whose authorisation was revoked", async () => {
    await ctx.db.query("UPDATE alert_sources SET enabled=false WHERE id='test-official'");
    const body = (await ctx.built.app.inject({ url: "/v1/alerts?regionId=demo-northvale" })).json() as AlertsResponse;
    expect(body.alerts.some((a) => a.sourceId === "test-official")).toBe(false);
  });

  it("does not show expired alerts", async () => {
    await ctx.db.query("UPDATE alerts SET expires_at = now() - interval '1 minute' WHERE id LIKE 'demo-civil-protection:%'");
    const body = (await ctx.built.app.inject({ url: "/v1/alerts?regionId=demo-northvale" })).json() as AlertsResponse;
    expect(body.alerts).toHaveLength(0);
  });
});
