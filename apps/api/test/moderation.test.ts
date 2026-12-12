import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { MapResponse, ModerationQueueResponse } from "@ddec/shared";
import { setup, teardown, registerUser, makeModerator, reportPayload, type TestCtx } from "./helpers";

let ctx: TestCtx;
beforeAll(async () => {
  ctx = await setup();
});
afterAll(() => teardown(ctx));

const decide = (headers: Record<string, string>, id: string, payload: object) =>
  ctx.built.app.inject({ method: "POST", url: `/v1/moderation/reports/${id}/decision`, headers, payload });

describe("moderation and verification", () => {
  it("shows moderators the queue without reporter identity", async () => {
    const u = await registerUser(ctx, "rep@example.org");
    await ctx.built.app.inject({ method: "POST", url: "/v1/me/reports", headers: u.headers, payload: reportPayload({ description: "humming sound" }) });
    const m = await makeModerator(ctx, "m1@example.org");
    const q = (await ctx.built.app.inject({ url: "/v1/moderation/queue", headers: m.headers })).json() as ModerationQueueResponse;
    const item = q.items.find((i) => i.description === "humming sound")!;
    expect(item).toBeTruthy();
    expect(JSON.stringify(item)).not.toMatch(/rep@example|reporter|userId/);
  });

  it("requires a competent-source reference to confirm, and records the decision", async () => {
    const u = await registerUser(ctx, "rep2@example.org");
    const id = (await ctx.built.app.inject({ method: "POST", url: "/v1/me/reports", headers: u.headers, payload: reportPayload({ zoneId: "demo-northvale-z3" }) })).json().report.id;
    const m = await makeModerator(ctx, "m2@example.org");
    const noSource = await decide(m.headers, id, { decision: "confirm" });
    expect(noSource.statusCode).toBe(409);
    const ok = await decide(m.headers, id, { decision: "confirm", sourceReference: "Fictional civil protection bulletin #4" });
    expect(ok.json().state).toBe("confirmed");
    const again = await decide(m.headers, id, { decision: "reject" });
    expect(again.statusCode).toBe(409);
    const ev = await ctx.db.query("SELECT decision, source_reference FROM moderation_events WHERE report_id=$1", [id]);
    expect(ev.rows[0]).toMatchObject({ decision: "confirm", source_reference: "Fictional civil protection bulletin #4" });
    // the owner sees the new status
    const mine = (await ctx.built.app.inject({ url: `/v1/me/reports/${id}`, headers: u.headers })).json().report;
    expect(mine.state).toBe("confirmed");
  });

  it("does not let moderators moderate their own reports", async () => {
    const m = await makeModerator(ctx, "self@example.org");
    const id = (await ctx.built.app.inject({ method: "POST", url: "/v1/me/reports", headers: m.headers, payload: reportPayload({ zoneId: "demo-northvale-z5" }) })).json().report.id;
    expect((await decide(m.headers, id, { decision: "reject" })).statusCode).toBe(403);
  });

  it("marks duplicates only against an existing report in the same region", async () => {
    const a = await registerUser(ctx, "d1@example.org");
    const b = await registerUser(ctx, "d2@example.org");
    const first = (await ctx.built.app.inject({ method: "POST", url: "/v1/me/reports", headers: a.headers, payload: reportPayload({ zoneId: "demo-northvale-z6" }) })).json().report.id;
    const second = (await ctx.built.app.inject({ method: "POST", url: "/v1/me/reports", headers: b.headers, payload: reportPayload({ zoneId: "demo-northvale-z6" }) })).json().report.id;
    const m = await makeModerator(ctx, "m3@example.org");
    expect((await decide(m.headers, second, { decision: "mark_duplicate" })).statusCode).toBe(400);
    expect((await decide(m.headers, second, { decision: "mark_duplicate", duplicateOfId: second })).statusCode).toBe(400);
    expect((await decide(m.headers, second, { decision: "mark_duplicate", duplicateOfId: first })).json().state).toBe("duplicate");
  });

  it("keeps unconfirmed reports off the map until enough exist and they are old enough; rejected ones never appear", async () => {
    const zone = "demo-northvale-z7";
    const mapCount = async () => {
      const body = (await ctx.built.app.inject({ url: "/v1/map?regionId=demo-northvale&period=24h" })).json() as MapResponse;
      return body.aggregate.cells.find((c) => c.zoneId === zone)!.counts;
    };
    const ids: string[] = [];
    for (let i = 0; i < 3; i++) {
      const u = await registerUser(ctx, `k${i}@example.org`);
      // reports about 2-3 hours ago, so past the delay
      const end = new Date(Date.now() - (120 + i * 10) * 60_000);
      const res = await ctx.built.app.inject({
        method: "POST",
        url: "/v1/me/reports",
        headers: u.headers,
        payload: reportPayload({ zoneId: zone, windowEnd: end.toISOString(), windowStart: new Date(end.getTime() - 15 * 60_000).toISOString() }),
      });
      ids.push(res.json().report.id);
      const counts = await mapCount();
      expect(counts.under_review).toBe(i < 2 ? 0 : 3);
    }
    const m = await makeModerator(ctx, "m4@example.org");
    await decide(m.headers, ids[0]!, { decision: "reject" });
    const after = await mapCount();
    expect(after.under_review).toBe(0); // back below threshold
    expect(after.confirmed).toBe(0);
  });
});
