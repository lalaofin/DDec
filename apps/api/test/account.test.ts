import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { ExportResponse } from "@ddec/shared";
import { setup, teardown, registerUser, reportPayload, type TestCtx } from "./helpers";
import { applyRetention } from "../src/services/retention";

let ctx: TestCtx;
beforeAll(async () => {
  ctx = await setup();
});
afterAll(() => teardown(ctx));

describe("account, preferences and data controls", () => {
  it("updates region, language and each notification category independently", async () => {
    const u = await registerUser(ctx, "prefs@example.org");
    const res = await ctx.built.app.inject({
      method: "PATCH",
      url: "/v1/me/preferences",
      headers: u.headers,
      payload: { regionId: "demo-northvale", language: "fr", notifications: { official_alerts: false, data_availability: true } },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.user.regionId).toBe("demo-northvale");
    expect(body.user.language).toBe("fr");
    expect(body.notifications).toEqual({
      official_alerts: false,
      followed_alert_updates: true,
      important_guidance: false,
      data_availability: true,
    });
    const bad = await ctx.built.app.inject({ method: "PATCH", url: "/v1/me/preferences", headers: u.headers, payload: { regionId: "nowhere" } });
    expect(bad.statusCode).toBe(404);
  });

  it("exports only the user's own data", async () => {
    const a = await registerUser(ctx, "exp-a@example.org");
    const b = await registerUser(ctx, "exp-b@example.org");
    await ctx.built.app.inject({ method: "POST", url: "/v1/me/reports", headers: a.headers, payload: reportPayload() });
    await ctx.built.app.inject({ method: "POST", url: "/v1/me/reports", headers: b.headers, payload: reportPayload({ zoneId: "demo-northvale-z2" }) });
    const exp = (await ctx.built.app.inject({ url: "/v1/me/export", headers: a.headers })).json() as ExportResponse;
    expect(exp.user.email).toBe("exp-a@example.org");
    expect(exp.reports).toHaveLength(1);
    expect(exp.reports[0]!.zoneId).toBe("demo-northvale-z1");
  });

  it("deletes the account with its reports, sessions and preferences", async () => {
    const u = await registerUser(ctx, "gone@example.org");
    await ctx.built.app.inject({ method: "POST", url: "/v1/me/reports", headers: u.headers, payload: reportPayload({ zoneId: "demo-northvale-z5" }) });
    const del = await ctx.built.app.inject({ method: "DELETE", url: "/v1/me", headers: u.headers });
    expect(del.statusCode).toBe(204);
    expect((await ctx.db.query("SELECT 1 FROM users WHERE id=$1", [u.userId])).rowCount).toBe(0);
    expect((await ctx.db.query("SELECT 1 FROM sessions WHERE user_id=$1", [u.userId])).rowCount).toBe(0);
    const ref = ctx.built.services.reports.reporterRef(u.userId);
    expect((await ctx.db.query("SELECT 1 FROM observation_reports WHERE reporter_ref=$1", [ref])).rowCount).toBe(0);
    expect((await ctx.built.app.inject({ url: "/v1/me", headers: u.headers })).statusCode).toBe(401);
  });

  it("recovers an account with a single-use, expiring token and signs out other sessions", async () => {
    const u = await registerUser(ctx, "recover@example.org");
    await ctx.built.app.inject({ method: "POST", url: "/v1/auth/recovery/request", payload: { email: "recover@example.org" } });
    const token = ctx.mailer.last!.token;
    const stored = await ctx.db.query("SELECT 1 FROM recovery_tokens WHERE token_hash=$1", [token]);
    expect(stored.rowCount).toBe(0); // only a hash is stored
    const weak = await ctx.built.app.inject({ method: "POST", url: "/v1/auth/recovery/confirm", payload: { token, newPassword: "short" } });
    expect(weak.statusCode).toBe(400);
    const ok = await ctx.built.app.inject({ method: "POST", url: "/v1/auth/recovery/confirm", payload: { token, newPassword: "a brand new long password" } });
    expect(ok.statusCode).toBe(200);
    expect((await ctx.built.app.inject({ url: "/v1/me", headers: u.headers })).statusCode).toBe(401);
    const reuse = await ctx.built.app.inject({ method: "POST", url: "/v1/auth/recovery/confirm", payload: { token, newPassword: "another long password!" } });
    expect(reuse.statusCode).toBe(400);
    const login = await ctx.built.app.inject({ method: "POST", url: "/v1/auth/login", payload: { email: "recover@example.org", password: "a brand new long password" } });
    expect(login.statusCode).toBe(200);
  });

  it("applies retention rules", async () => {
    const u = await registerUser(ctx, "old@example.org");
    const id = (await ctx.built.app.inject({ method: "POST", url: "/v1/me/reports", headers: u.headers, payload: reportPayload({ zoneId: "demo-northvale-z8" }) })).json().report.id;
    await ctx.db.query("UPDATE observation_reports SET created_at = now() - interval '200 days' WHERE id=$1", [id]);
    const result = await applyRetention(ctx.db);
    expect(result.reportsDeleted).toBeGreaterThanOrEqual(1);
    expect((await ctx.db.query("SELECT 1 FROM observation_reports WHERE id=$1", [id])).rowCount).toBe(0);
    // demo data is not removed by retention
    expect((await ctx.db.query("SELECT 1 FROM observation_reports WHERE is_demo AND reporter_ref='demo-seed'")).rowCount).toBeGreaterThan(0);
  });
});
