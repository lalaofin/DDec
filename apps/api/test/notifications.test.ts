import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setup, teardown, registerUser, type TestCtx } from "./helpers";
import type { NotificationTransport } from "../src/services/notifications";

class FakeTransport implements NotificationTransport {
  sent: { userId: string; title: string; body: string }[] = [];
  failNext = 0;
  async send(userId: string, title: string, body: string) {
    if (this.failNext > 0) {
      this.failNext -= 1;
      throw new Error("provider down");
    }
    this.sent.push({ userId, title, body });
    return true;
  }
}

const transport = new FakeTransport();
let ctx: TestCtx;
beforeAll(async () => {
  ctx = await setup({ transport });
});
afterAll(() => teardown(ctx));

describe("notifications", () => {
  it("respects each category preference", async () => {
    const u = await registerUser(ctx, "n1@example.org");
    const n = ctx.built.services.notifications;
    await n.setPreferences(u.userId, { important_guidance: false });
    expect(await n.notify(u.userId, "important_guidance", "x")).toBe("skipped_preference");
    expect(await n.notify(u.userId, "official_alerts", "x")).toBe("sent");
  });

  it("labels demo notifications and keeps them non-alarmist", async () => {
    const u = await registerUser(ctx, "n2@example.org");
    await ctx.built.services.notifications.notify(u.userId, "official_alerts", "A new alert was published.", { isDemo: true });
    const last = transport.sent.at(-1)!;
    expect(last.title).toMatch(/^\[DEMO/);
    expect(last.title + last.body).not.toMatch(/!{1,}|URGENT|RUN/);
  });

  it("caps notifications per hour", async () => {
    const u = await registerUser(ctx, "n3@example.org");
    const results: string[] = [];
    for (let i = 0; i < 6; i++) results.push(await ctx.built.services.notifications.notify(u.userId, "official_alerts", "x"));
    expect(results.filter((r) => r === "sent")).toHaveLength(4);
    expect(results.at(-1)).toBe("skipped_rate_limit");
  });

  it("retries once and records undelivered notifications", async () => {
    const u = await registerUser(ctx, "n4@example.org");
    transport.failNext = 1;
    expect(await ctx.built.services.notifications.notify(u.userId, "official_alerts", "x")).toBe("sent");
    transport.failNext = 2;
    expect(await ctx.built.services.notifications.notify(u.userId, "official_alerts", "x")).toBe("failed");
    const rows = (await ctx.db.query("SELECT status, attempts FROM notification_deliveries WHERE user_id=$1 ORDER BY created_at", [u.userId])).rows;
    expect(rows.at(-1)).toMatchObject({ status: "failed", attempts: 2 });
    expect(JSON.stringify(rows)).not.toContain("x\"");
  });

  it("notifies users in the alert's region and followers of updated alerts", async () => {
    const u = await registerUser(ctx, "n5@example.org");
    await ctx.db.query("UPDATE users SET region_id='demo-eastmarch' WHERE id=$1", [u.userId]);
    const before = transport.sent.length;
    await ctx.built.services.notifications.notifyNewAlerts([{ alertId: "x", regionId: "demo-eastmarch", isDemo: true }]);
    expect(transport.sent.slice(before).map((s) => s.userId)).toEqual([u.userId]);

    const alertId = (await ctx.db.query("SELECT id FROM alerts LIMIT 1")).rows[0].id;
    await ctx.built.app.inject({ method: "PUT", url: `/v1/me/follows/${encodeURIComponent(alertId)}`, headers: (await registerUser(ctx, "n6@example.org")).headers });
    const b2 = transport.sent.length;
    await ctx.built.services.notifications.notifyFollowedUpdates([alertId]);
    expect(transport.sent.length - b2).toBe(1);
  });
});
