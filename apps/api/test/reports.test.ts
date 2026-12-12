import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setup, teardown, registerUser, reportPayload, jpegWithExif, makeModerator, type TestCtx } from "./helpers";

let ctx: TestCtx;
beforeAll(async () => {
  ctx = await setup();
});
afterAll(() => teardown(ctx));

const post = (headers: Record<string, string>, payload: unknown) =>
  ctx.built.app.inject({ method: "POST", url: "/v1/me/reports", headers, payload: payload as object });

describe("private reporting", () => {
  it("stores a report as private and under review, with a rounded time window", async () => {
    const u = await registerUser(ctx, "r1@example.org");
    const p = reportPayload({ windowStart: new Date(Date.now() - 47 * 60_000).toISOString(), windowEnd: new Date(Date.now() - 17 * 60_000).toISOString() });
    const res = await post(u.headers, p);
    expect(res.statusCode).toBe(201);
    const r = res.json().report;
    expect(r.state).toBe("under_review");
    expect(new Date(r.windowStart).getUTCMinutes() % 15).toBe(0);
    expect(new Date(r.windowEnd).getUTCMinutes() % 15).toBe(0);
    expect(r.isDemo).toBe(true); // demo region => demo data
  });

  it("does not link reports to accounts directly and stores no coordinates or device data", async () => {
    const cols = (
      await ctx.db.query<{ column_name: string }>(
        "SELECT column_name FROM information_schema.columns WHERE table_name='observation_reports'",
      )
    ).rows.map((r) => r.column_name);
    expect(cols).not.toContain("user_id");
    for (const c of cols) expect(c).not.toMatch(/^(lat|lon|latitude|longitude|ip|ip_address|device_id|user_agent|location)$/);
    const u = await registerUser(ctx, "r2@example.org");
    await post(u.headers, reportPayload({ zoneId: "demo-northvale-z3", lat: 50.45, lon: 30.52, deviceId: "abc" }));
    const row = (await ctx.db.query("SELECT * FROM observation_reports WHERE zone_id='demo-northvale-z3'")).rows[0];
    expect(row.reporter_ref).not.toContain(u.userId);
    expect(JSON.stringify(row)).not.toMatch(/50\.45|30\.52|abc/);
  });

  it("refuses repeated submissions from the same account", async () => {
    const u = await registerUser(ctx, "dup@example.org");
    expect((await post(u.headers, reportPayload({ zoneId: "demo-northvale-z4" }))).statusCode).toBe(201);
    const again = await post(u.headers, reportPayload({ zoneId: "demo-northvale-z4" }));
    expect(again.statusCode).toBe(409);
    expect(again.json().error.code).toBe("duplicate_report");
  });

  it("rate-limits reports per account", async () => {
    const u = await registerUser(ctx, "flood@example.org");
    const zones = ["z1", "z2", "z3", "z4", "z5", "z6"].map((z) => `demo-northvale-${z}`);
    const codes: number[] = [];
    for (const z of zones) codes.push((await post(u.headers, reportPayload({ zoneId: z, category: "other" }))).statusCode);
    expect(codes.slice(0, 5)).toEqual([201, 201, 201, 201, 201]);
    expect(codes[5]).toBe(429);
  });

  it("validates inputs on the server", async () => {
    const u = await registerUser(ctx, "val@example.org");
    const cases = [
      reportPayload({ acknowledgedNotConfirmation: false }),
      reportPayload({ description: "it was at 50.4501, 30.5234" }),
      reportPayload({ description: "https://maps.example/?q=1" }),
      reportPayload({ zoneId: "demo-eastmarch-z1" }), // zone from another region
      reportPayload({ category: "shoot_down" }),
      reportPayload({ windowEnd: new Date(Date.now() + 3600_000).toISOString() }),
    ];
    for (const c of cases) expect((await post(u.headers, c)).statusCode).toBe(400);
  });

  it("strips photo metadata and accepts only JPEG", async () => {
    const u = await registerUser(ctx, "photo@example.org");
    const id = (await post(u.headers, reportPayload({ zoneId: "demo-northvale-z7" }))).json().report.id;
    const put = await ctx.built.app.inject({
      method: "PUT",
      url: `/v1/me/reports/${id}/photo`,
      headers: { ...u.headers, "content-type": "image/jpeg" },
      payload: jpegWithExif(),
    });
    expect(put.statusCode).toBe(204);
    const stored = (await ctx.db.query<{ content: Buffer }>("SELECT content FROM report_photos WHERE report_id=$1", [id])).rows[0]!.content;
    const text = stored.toString("binary");
    expect(text).not.toContain("GPSLatitude");
    expect(text).not.toContain("Serial");
    expect(text).not.toContain("owner name");
    expect(stored[0]).toBe(0xff);
    expect(stored[1]).toBe(0xd8);
    expect(text).toContain("JFIF");

    const png = await ctx.built.app.inject({
      method: "PUT",
      url: `/v1/me/reports/${id}/photo`,
      headers: { ...u.headers, "content-type": "image/png" },
      payload: Buffer.from([0x89, 0x50, 0x4e, 0x47]),
    });
    expect([400, 415]).toContain(png.statusCode);
    const fake = await ctx.built.app.inject({
      method: "PUT",
      url: `/v1/me/reports/${id}/photo`,
      headers: { ...u.headers, "content-type": "image/jpeg" },
      payload: Buffer.from("not an image"),
    });
    expect(fake.statusCode).toBe(400);

    // Only moderators can view photos, and each view is audited.
    const other = await registerUser(ctx, "nosy@example.org");
    expect((await ctx.built.app.inject({ url: `/v1/moderation/reports/${id}/photo`, headers: other.headers })).statusCode).toBe(403);
    const m = await makeModerator(ctx, "photomod@example.org");
    const view = await ctx.built.app.inject({ url: `/v1/moderation/reports/${id}/photo`, headers: m.headers });
    expect(view.statusCode).toBe(200);
    expect(view.headers["cache-control"]).toBe("no-store");
    const audit = await ctx.db.query("SELECT * FROM audit_events WHERE action='moderation.photo_viewed' AND target_id=$1", [id]);
    expect(audit.rowCount).toBe(1);
  });

  it("lets owners delete their reports", async () => {
    const u = await registerUser(ctx, "del@example.org");
    const id = (await post(u.headers, reportPayload({ zoneId: "demo-northvale-z8" }))).json().report.id;
    expect((await ctx.built.app.inject({ method: "DELETE", url: `/v1/me/reports/${id}`, headers: u.headers })).statusCode).toBe(204);
    expect((await ctx.db.query("SELECT 1 FROM observation_reports WHERE id=$1", [id])).rowCount).toBe(0);
  });

  it("never logs report content in the audit trail", async () => {
    const u = await registerUser(ctx, "audit@example.org");
    await post(u.headers, reportPayload({ zoneId: "demo-northvale-z9", description: "secret words here", category: "debris_seen" }));
    const rows = (await ctx.db.query("SELECT * FROM audit_events")).rows;
    const dump = JSON.stringify(rows);
    expect(dump).not.toContain("secret words");
    expect(dump).not.toContain("@example.org");
    expect(dump).not.toContain("demo-northvale-z9");
  });
});
