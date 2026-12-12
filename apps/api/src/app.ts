import Fastify, { type FastifyInstance } from "fastify";
import cookie from "@fastify/cookie";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import { ZodError, type ZodType } from "zod";
import {
  alertsQuery,
  guidanceQuery,
  loginInput,
  mapQuery,
  moderationDecisionInput,
  overallHealth,
  preferencesInput,
  recoveryConfirmInput,
  recoveryRequestInput,
  registerInput,
  reportInputSchema,
  statsQuery,
  type Alert,
  type AlertsResponse,
  type ExportResponse,
  type MetaResponse,
} from "@ddec/shared";
import type { Config } from "./config";
import type { Db } from "./db";
import { HttpError, notFound } from "./lib/errors";
import { audit } from "./lib/audit";
import { AlertSourceService, buildAdapters } from "./services/alertSources";
import { AuthService, DevMailer, requireAuth, requireRole, setSessionCookie, SESSION_COOKIE, type Mailer } from "./services/auth";
import { ReportService, toReport } from "./services/reports";
import { ModerationService } from "./services/moderation";
import { RegionGuidanceService } from "./services/regionGuidance";
import { StatisticsService } from "./services/statistics";
import { NoopTransport, NotificationService, type NotificationTransport } from "./services/notifications";
import { retentionDescription } from "./services/retention";

export interface AppDeps {
  config: Config;
  db: Db;
  mailer?: Mailer;
  transport?: NotificationTransport;
  alertSources?: AlertSourceService;
  now?: () => Date;
}

function parse<T>(schema: ZodType<T>, data: unknown): T {
  return schema.parse(data);
}

export async function buildApp(deps: AppDeps) {
  const { config, db } = deps;
  const now = deps.now ?? (() => new Date());
  const isProd = config.nodeEnv === "production";

  const app: FastifyInstance = Fastify({
    trustProxy: true,
    bodyLimit: 64 * 1024,
    // Logs carry method, route pattern and status only: no bodies, query strings,
    // headers, cookies, IP addresses or user identifiers.
    logger:
      config.nodeEnv === "test"
        ? false
        : {
            level: "info",
            base: null,
            serializers: {
              req: (req) => ({ method: req.method, route: req.routeOptions?.url ?? "unknown" }),
              res: (res) => ({ statusCode: res.statusCode }),
            },
          },
  });

  const mailer = deps.mailer ?? new DevMailer();
  const auth = new AuthService(db, config.tokenPepper, mailer);
  const reports = new ReportService(db, config.reporterRefSecret);
  const moderation = new ModerationService(db, reports);
  const regions = new RegionGuidanceService(db, config.demoModeEnabled);
  const stats = new StatisticsService(db);
  const notifications = new NotificationService(db, deps.transport ?? new NoopTransport());
  const sources = deps.alertSources ?? new AlertSourceService(db, buildAdapters(config));

  await app.register(helmet, { contentSecurityPolicy: false });
  await app.register(cookie);
  await app.register(cors, { origin: config.corsOrigins, credentials: true });
  // IP addresses are used only in memory by the rate limiter and never stored or logged.
  await app.register(rateLimit, {
    max: 300,
    timeWindow: "1 minute",
    allowList: config.nodeEnv === "test" ? ["127.0.0.1"] : [],
  });

  app.decorateRequest("auth", null);
  app.addHook("onRequest", async (req) => {
    req.auth = await auth.authenticate(req);
  });

  // CSRF defence for cookie sessions: state-changing requests must come from an allowed origin.
  app.addHook("preHandler", async (req) => {
    if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return;
    if (req.auth?.via !== "cookie") return;
    const origin = req.headers.origin;
    if (origin && !config.corsOrigins.includes(origin)) {
      throw new HttpError(403, "forbidden_origin", "Request origin not allowed.");
    }
  });

  app.addContentTypeParser("image/jpeg", { parseAs: "buffer", bodyLimit: 2 * 1024 * 1024 }, (_req, body, done) =>
    done(null, body),
  );

  app.setErrorHandler((err, req, reply) => {
    if (err instanceof ZodError) {
      const fields: Record<string, string> = {};
      for (const i of err.issues) fields[i.path.join(".") || "_"] = i.message;
      return reply.status(400).send({ error: { code: "invalid_input", message: "Please check the highlighted fields.", fields } });
    }
    if (err instanceof HttpError) {
      return reply.status(err.statusCode).send({ error: { code: err.code, message: err.message, fields: err.fields } });
    }
    const status = (err as { statusCode?: number }).statusCode;
    if (status === 429) {
      return reply.status(429).send({ error: { code: "rate_limited", message: "Too many requests. Please wait a moment." } });
    }
    if (status && status >= 400 && status < 500) {
      return reply.status(status).send({ error: { code: "bad_request", message: "The request could not be processed." } });
    }
    // Internal details are never sent to clients; the log records only the error type.
    req.log.error({ errType: (err as Error).name }, "unhandled error");
    return reply.status(500).send({ error: { code: "internal", message: "Something went wrong. Please try again later." } });
  });

  const authLimit = { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } };

  /* ---------- Public information ---------- */

  app.get("/health", async () => ({ ok: true }));

  app.get("/v1/meta", async (): Promise<MetaResponse> => {
    const statuses = await sources.statuses(now());
    const live = statuses.filter((s) => !s.sourceId.startsWith("demo-"));
    return {
      demoModeEnabled: config.demoModeEnabled,
      liveSourcesConfigured: sources.liveSourcesConfigured,
      overallHealth: sources.liveSourcesConfigured ? overallHealth(live.map((s) => s.health)) : "not_configured",
      retention: retentionDescription(),
      apiVersion: "v1",
    };
  });

  app.get("/v1/regions", async () => ({ regions: await regions.listRegions() }));

  app.get("/v1/alerts", async (req): Promise<AlertsResponse> => {
    const q = parse(alertsQuery, req.query);
    const region = await regions.getRegion(q.regionId);
    if (!region) throw notFound("Region");
    const res = await db.query<{
      id: string;
      region_id: string;
      source_id: string;
      type: Alert["type"];
      severity: Alert["severity"];
      status: Alert["status"];
      title: string;
      body: string;
      official_guidance: string | null;
      published_at: Date;
      expires_at: Date | null;
      is_demo: boolean;
      created_at: Date;
      updated_at: Date;
      zone_ids: string[];
    }>(
      `SELECT a.*, array_agg(az.zone_id ORDER BY az.zone_id) AS zone_ids
       FROM alerts a JOIN alert_sources s ON s.id = a.source_id AND s.enabled
       JOIN alert_zones az ON az.alert_id = a.id
       WHERE a.region_id=$1 AND a.status IN ('official','confirmed','unconfirmed')
         AND (a.expires_at IS NULL OR a.expires_at > $2)
       GROUP BY a.id ORDER BY a.updated_at DESC LIMIT 100`,
      [q.regionId, now()],
    );
    const statuses = await sources.statuses(now());
    const usedSourceIds = new Set(res.rows.map((r) => r.source_id));
    const relevantStatuses = statuses.filter((s) => (region.isDemo ? s.sourceId.startsWith("demo-") : !s.sourceId.startsWith("demo-")));
    return {
      regionId: q.regionId,
      alerts: res.rows.map((r) => ({
        id: r.id,
        regionId: r.region_id,
        zoneIds: r.zone_ids,
        sourceId: r.source_id,
        type: r.type,
        severity: r.severity,
        status: r.status,
        title: r.title,
        body: r.body,
        officialGuidance: r.official_guidance ?? undefined,
        publishedAt: r.published_at.toISOString(),
        expiresAt: r.expires_at?.toISOString() ?? null,
        isDemo: r.is_demo,
        createdAt: r.created_at.toISOString(),
        updatedAt: r.updated_at.toISOString(),
      })),
      sources: sources.configuredSources.filter((s) => usedSourceIds.has(s.id) || (region.isDemo && s.isDemo) || (!region.isDemo && !s.isDemo)),
      sourceStatus: relevantStatuses,
      overallHealth: overallHealth(relevantStatuses.map((s) => s.health)),
      fetchedAt: now().toISOString(),
      isDemo: region.isDemo,
    };
  });

  app.get("/v1/map", async (req) => {
    const q = parse(mapQuery, req.query);
    const region = await regions.getRegion(q.regionId);
    if (!region) throw notFound("Region");
    const aggregate = await stats.mapAggregate(
      region.id,
      region.zones.map((z) => z.id),
      { period: q.period, statuses: q.statuses, types: q.types },
      now(),
    );
    return { regionId: region.id, aggregate, isDemo: region.isDemo };
  });

  app.get("/v1/guidance", async (req) => {
    const q = parse(guidanceQuery, req.query);
    return regions.guidance(q.regionId, q.language);
  });

  app.get("/v1/stats", async (req) => {
    const q = parse(statsQuery, req.query);
    const region = await regions.getRegion(q.regionId);
    if (!region) throw notFound("Region");
    return { statistics: await stats.regionStatistics(region.id, q.weeks, region.isDemo, now()) };
  });

  /* ---------- Authentication ---------- */

  app.post("/v1/auth/register", authLimit, async (req, reply) => {
    const body = parse(registerInput, req.body);
    const client = (req.body as { client?: string })?.client === "native" ? "bearer" : "cookie";
    const user = await auth.register(body.email, body.password);
    const session = await auth.createSession(user.id, client);
    if (client === "cookie") setSessionCookie(reply, session.token, session.expiresAt, isProd);
    return reply.status(201).send({ user, expiresAt: session.expiresAt.toISOString(), ...(client === "bearer" ? { token: session.token } : {}) });
  });

  app.post("/v1/auth/login", authLimit, async (req, reply) => {
    const body = parse(loginInput, req.body);
    const client = (req.body as { client?: string })?.client === "native" ? "bearer" : "cookie";
    const user = await auth.login(body.email, body.password);
    const session = await auth.createSession(user.id, client);
    if (client === "cookie") setSessionCookie(reply, session.token, session.expiresAt, isProd);
    return { user, expiresAt: session.expiresAt.toISOString(), ...(client === "bearer" ? { token: session.token } : {}) };
  });

  app.post("/v1/auth/logout", async (req, reply) => {
    if (req.auth) await auth.revokeSession(req.auth.sessionId);
    reply.clearCookie(SESSION_COOKIE, { path: "/" });
    return { ok: true };
  });

  app.post("/v1/auth/recovery/request", authLimit, async (req, reply) => {
    const body = parse(recoveryRequestInput, req.body);
    await auth.requestRecovery(body.email);
    return reply.status(202).send({ message: "If an account exists for this email, a recovery link has been sent." });
  });

  app.post("/v1/auth/recovery/confirm", authLimit, async (req) => {
    const body = parse(recoveryConfirmInput, req.body);
    await auth.confirmRecovery(body.token, body.newPassword);
    return { ok: true };
  });

  /* ---------- Account and data controls ---------- */

  app.get("/v1/me", async (req) => {
    const { user } = requireAuth(req);
    return { user, notifications: await notifications.getPreferences(user.id) };
  });

  app.patch("/v1/me/preferences", async (req) => {
    const { user } = requireAuth(req);
    const body = parse(preferencesInput, req.body);
    if (body.regionId !== undefined) {
      if (body.regionId !== null && !(await regions.getRegion(body.regionId))) throw notFound("Region");
      await db.query("UPDATE users SET region_id=$2, updated_at=now() WHERE id=$1", [user.id, body.regionId]);
    }
    if (body.language) await db.query("UPDATE users SET language=$2, updated_at=now() WHERE id=$1", [user.id, body.language]);
    const prefs = body.notifications ? await notifications.setPreferences(user.id, body.notifications) : await notifications.getPreferences(user.id);
    const u = await db.query<{ region_id: string | null; language: "en" | "fr" }>("SELECT region_id, language FROM users WHERE id=$1", [user.id]);
    return { user: { ...user, regionId: u.rows[0]!.region_id, language: u.rows[0]!.language }, notifications: prefs };
  });

  app.get("/v1/me/export", async (req): Promise<ExportResponse> => {
    const { user } = requireAuth(req);
    await audit(db, user.id, "account.exported", "user", user.id);
    return {
      exportedAt: now().toISOString(),
      user,
      language: user.language,
      notifications: await notifications.getPreferences(user.id),
      reports: await reports.listOwn(user.id),
    };
  });

  app.delete("/v1/me", async (req, reply) => {
    const { user } = requireAuth(req);
    await reports.deleteAllForUser(user.id);
    await db.query("DELETE FROM users WHERE id=$1", [user.id]);
    await audit(db, null, "account.deleted", "user", null);
    reply.clearCookie(SESSION_COOKIE, { path: "/" });
    return reply.status(204).send();
  });

  app.put("/v1/me/follows/:alertId", async (req, reply) => {
    const { user } = requireAuth(req);
    const { alertId } = req.params as { alertId: string };
    const exists = await db.query("SELECT 1 FROM alerts WHERE id=$1", [alertId]);
    if (!exists.rowCount) throw notFound("Alert");
    await db.query("INSERT INTO alert_follows (user_id, alert_id) VALUES ($1,$2) ON CONFLICT DO NOTHING", [user.id, alertId]);
    return reply.status(204).send();
  });

  app.delete("/v1/me/follows/:alertId", async (req, reply) => {
    const { user } = requireAuth(req);
    const { alertId } = req.params as { alertId: string };
    await db.query("DELETE FROM alert_follows WHERE user_id=$1 AND alert_id=$2", [user.id, alertId]);
    return reply.status(204).send();
  });

  app.get("/v1/me/follows", async (req) => {
    const { user } = requireAuth(req);
    const res = await db.query<{ alert_id: string }>("SELECT alert_id FROM alert_follows WHERE user_id=$1", [user.id]);
    return { alertIds: res.rows.map((r) => r.alert_id) };
  });

  /* ---------- Private reporting ---------- */

  app.get("/v1/me/reports", async (req) => {
    const { user } = requireAuth(req);
    return { reports: await reports.listOwn(user.id) };
  });

  app.post("/v1/me/reports", { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } }, async (req, reply) => {
    const { user } = requireAuth(req);
    const input = parse(reportInputSchema(now), req.body);
    const report = await reports.create(user.id, input, now());
    return reply.status(201).send({ report, possibleDuplicate: false });
  });

  app.get("/v1/me/reports/:id", async (req) => {
    const { user } = requireAuth(req);
    const { id } = req.params as { id: string };
    return { report: toReport(await reports.getOwn(user.id, id)) };
  });

  app.delete("/v1/me/reports/:id", async (req, reply) => {
    const { user } = requireAuth(req);
    await reports.deleteOwn(user.id, (req.params as { id: string }).id);
    return reply.status(204).send();
  });

  app.put("/v1/me/reports/:id/photo", async (req, reply) => {
    const { user } = requireAuth(req);
    if (req.headers["content-type"] !== "image/jpeg" || !Buffer.isBuffer(req.body)) {
      throw new HttpError(415, "unsupported_media", "Only JPEG photos are accepted.");
    }
    await reports.attachPhoto(user.id, (req.params as { id: string }).id, req.body);
    return reply.status(204).send();
  });

  /* ---------- Moderation (moderators and admins only) ---------- */

  app.get("/v1/moderation/queue", async (req) => {
    requireRole(req, "moderator", "admin");
    const regionId = (req.query as { regionId?: string }).regionId;
    return { items: await moderation.queue(regionId) };
  });

  app.post("/v1/moderation/reports/:id/decision", async (req) => {
    const { user } = requireRole(req, "moderator", "admin");
    const body = parse(moderationDecisionInput, req.body);
    const state = await moderation.decide(user.id, (req.params as { id: string }).id, body);
    return { state };
  });

  app.get("/v1/moderation/reports/:id/photo", async (req, reply) => {
    const { user } = requireRole(req, "moderator", "admin");
    const photo = await moderation.photo(user.id, (req.params as { id: string }).id);
    return reply.header("content-type", "image/jpeg").header("cache-control", "no-store").send(photo);
  });

  return { app, services: { auth, reports, moderation, regions, stats, notifications, sources }, mailer };
}

export type BuiltApp = Awaited<ReturnType<typeof buildApp>>;
