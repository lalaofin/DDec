import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setup, teardown, registerUser, makeModerator, reportPayload, type TestCtx } from "./helpers";

let ctx: TestCtx;
beforeAll(async () => {
  ctx = await setup();
});
afterAll(() => teardown(ctx));

describe("access control", () => {
  it("requires authentication for private endpoints", async () => {
    for (const [method, url] of [
      ["GET", "/v1/me"],
      ["GET", "/v1/me/reports"],
      ["POST", "/v1/me/reports"],
      ["GET", "/v1/me/export"],
      ["DELETE", "/v1/me"],
      ["GET", "/v1/moderation/queue"],
    ] as const) {
      const res = await ctx.built.app.inject({ method, url, payload: method === "POST" ? reportPayload() : undefined });
      expect(res.statusCode, `${method} ${url}`).toBe(401);
    }
  });

  it("rejects invalid or expired tokens", async () => {
    const res = await ctx.built.app.inject({ url: "/v1/me", headers: { authorization: "Bearer not-a-real-token" } });
    expect(res.statusCode).toBe(401);
    const u = await registerUser(ctx, "expired@example.org");
    await ctx.db.query("UPDATE sessions SET expires_at = now() - interval '1 minute' WHERE user_id=$1", [u.userId]);
    expect((await ctx.built.app.inject({ url: "/v1/me", headers: u.headers })).statusCode).toBe(401);
  });

  it("prevents users from reading or deleting each other's reports", async () => {
    const a = await registerUser(ctx, "a@example.org");
    const b = await registerUser(ctx, "b@example.org");
    const created = await ctx.built.app.inject({ method: "POST", url: "/v1/me/reports", headers: a.headers, payload: reportPayload() });
    expect(created.statusCode).toBe(201);
    const id = created.json().report.id as string;

    expect((await ctx.built.app.inject({ url: `/v1/me/reports/${id}`, headers: b.headers })).statusCode).toBe(404);
    expect((await ctx.built.app.inject({ method: "DELETE", url: `/v1/me/reports/${id}`, headers: b.headers })).statusCode).toBe(404);
    const listB = (await ctx.built.app.inject({ url: "/v1/me/reports", headers: b.headers })).json();
    expect(listB.reports).toHaveLength(0);
    expect((await ctx.built.app.inject({ url: `/v1/me/reports/${id}`, headers: a.headers })).statusCode).toBe(200);
  });

  it("restricts moderation to moderators", async () => {
    const u = await registerUser(ctx, "plain@example.org");
    expect((await ctx.built.app.inject({ url: "/v1/moderation/queue", headers: u.headers })).statusCode).toBe(403);
    const m = await makeModerator(ctx, "mod@example.org");
    expect((await ctx.built.app.inject({ url: "/v1/moderation/queue", headers: m.headers })).statusCode).toBe(200);
  });

  it("blocks cross-site state changes on cookie sessions", async () => {
    const reg = await ctx.built.app.inject({
      method: "POST",
      url: "/v1/auth/register",
      payload: { email: "cookie@example.org", password: "a long enough password", client: "web" },
    });
    const cookie = reg.cookies.find((c) => c.name === "ddec_session")!;
    expect(cookie.httpOnly).toBe(true);
    expect(cookie.sameSite).toBe("Strict");
    expect(reg.json().token).toBeUndefined(); // web clients never see the token
    const res = await ctx.built.app.inject({
      method: "DELETE",
      url: "/v1/me",
      cookies: { ddec_session: cookie.value },
      headers: { origin: "https://evil.example" },
    });
    expect(res.statusCode).toBe(403);
    const ok = await ctx.built.app.inject({ url: "/v1/me", cookies: { ddec_session: cookie.value } });
    expect(ok.statusCode).toBe(200);
  });

  it("does not reveal whether an email exists on login or recovery", async () => {
    await registerUser(ctx, "exists@example.org");
    const wrongPw = await ctx.built.app.inject({ method: "POST", url: "/v1/auth/login", payload: { email: "exists@example.org", password: "wrong" } });
    const noUser = await ctx.built.app.inject({ method: "POST", url: "/v1/auth/login", payload: { email: "nobody@example.org", password: "wrong" } });
    expect(wrongPw.statusCode).toBe(401);
    expect(noUser.statusCode).toBe(401);
    expect(wrongPw.json()).toEqual(noUser.json());
    const r1 = await ctx.built.app.inject({ method: "POST", url: "/v1/auth/recovery/request", payload: { email: "exists@example.org" } });
    const r2 = await ctx.built.app.inject({ method: "POST", url: "/v1/auth/recovery/request", payload: { email: "nobody@example.org" } });
    expect(r1.statusCode).toBe(202);
    expect(r1.body).toBe(r2.body);
  });

  it("stores passwords and tokens only as hashes", async () => {
    const u = await registerUser(ctx, "hash@example.org");
    const row = (await ctx.db.query("SELECT password_hash FROM users WHERE id=$1", [u.userId])).rows[0];
    expect(row.password_hash).toMatch(/^scrypt\$/);
    const s = await ctx.db.query("SELECT token_hash FROM sessions WHERE token_hash=$1", [u.token]);
    expect(s.rowCount).toBe(0);
  });
});
