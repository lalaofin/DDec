import { randomBytes } from "node:crypto";
import { buildApp, type BuiltApp } from "../src/app";
import { createDb, type Db } from "../src/db";
import { runMigrations } from "../src/migrate";
import { seedDemo } from "../src/seed";
import { DevMailer } from "../src/services/auth";
import type { Config } from "../src/config";
import type { NotificationTransport } from "../src/services/notifications";
import type { AlertSourceService } from "../src/services/alertSources";

export const TEST_DB_URL = process.env.TEST_DATABASE_URL ?? "postgres://ddec:ddec_local_dev@localhost:5432/ddec_test";

export function testConfig(overrides: Partial<Config> = {}): Config {
  return {
    nodeEnv: "test",
    databaseUrl: TEST_DB_URL,
    reporterRefSecret: randomBytes(32).toString("hex"),
    tokenPepper: randomBytes(32).toString("hex"),
    port: 0,
    corsOrigins: ["http://localhost:3000"],
    demoModeEnabled: true,
    officialSourceFeeds: [],
    ...overrides,
  };
}

export async function resetDb(): Promise<Db> {
  const db = createDb(TEST_DB_URL);
  await db.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
  await runMigrations(db);
  await seedDemo(db);
  return db;
}

export interface TestCtx {
  db: Db;
  built: BuiltApp;
  mailer: DevMailer;
}

export async function setup(
  opts: { config?: Partial<Config>; transport?: NotificationTransport; alertSources?: (db: Db) => AlertSourceService } = {},
): Promise<TestCtx> {
  const db = await resetDb();
  const mailer = new DevMailer();
  const built = await buildApp({
    config: testConfig(opts.config),
    db,
    mailer,
    transport: opts.transport,
    alertSources: opts.alertSources?.(db),
  });
  await built.services.sources.registerSources();
  await built.services.sources.syncAll();
  return { db, built, mailer };
}

export async function teardown(ctx: TestCtx) {
  await ctx.built.app.close();
  await ctx.db.end();
}

/** Registers a native-client user and returns its bearer header. */
export async function registerUser(ctx: TestCtx, email: string) {
  const res = await ctx.built.app.inject({
    method: "POST",
    url: "/v1/auth/register",
    payload: { email, password: "a long enough password", client: "native" },
  });
  if (res.statusCode !== 201) throw new Error(`register failed: ${res.body}`);
  const body = res.json() as { token: string; user: { id: string } };
  return { headers: { authorization: `Bearer ${body.token}` }, userId: body.user.id, token: body.token };
}

export async function makeModerator(ctx: TestCtx, email: string) {
  const u = await registerUser(ctx, email);
  await ctx.db.query("UPDATE users SET role='moderator' WHERE id=$1", [u.userId]);
  return u;
}

export function reportPayload(overrides: Record<string, unknown> = {}) {
  const end = new Date(Date.now() - 20 * 60_000);
  const start = new Date(end.getTime() - 30 * 60_000);
  return {
    regionId: "demo-northvale",
    zoneId: "demo-northvale-z1",
    category: "aerial_object_heard",
    windowStart: start.toISOString(),
    windowEnd: end.toISOString(),
    description: null,
    acknowledgedNotConfirmation: true,
    ...overrides,
  };
}

/** Minimal JPEG-shaped buffer with an EXIF (APP1) segment containing fake GPS text. */
export function jpegWithExif(): Buffer {
  const seg = (marker: number, payload: Buffer) => {
    const len = Buffer.alloc(2);
    len.writeUInt16BE(payload.length + 2);
    return Buffer.concat([Buffer.from([0xff, marker]), len, payload]);
  };
  return Buffer.concat([
    Buffer.from([0xff, 0xd8]),
    seg(0xe0, Buffer.from("JFIF\0\x01\x01\0\0\x01\0\x01\0\0", "binary")),
    seg(0xe1, Buffer.from("Exif\0\0GPSLatitude=50.4501;GPSLongitude=30.5234;Make=PhoneCo;Serial=ABC123", "binary")),
    seg(0xfe, Buffer.from("comment with owner name", "binary")),
    seg(0xdb, Buffer.alloc(65, 1)),
    Buffer.from([0xff, 0xda, 0x00, 0x08, 1, 1, 0, 0, 0x3f, 0]),
    Buffer.from([0x12, 0x34, 0x56, 0x78]),
    Buffer.from([0xff, 0xd9]),
  ]);
}
