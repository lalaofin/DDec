import { z } from "zod";
import {
  ALERT_TYPES,
  SEVERITIES,
  buildDemoAlerts,
  DEMO_SOURCES,
  evaluateFreshness,
  type Alert,
  type AlertSource,
  type SourceStatus,
} from "@ddec/shared";
import type { Db } from "../db";

/**
 * Authorised alert sources. Each source is an adapter behind one interface so
 * the app never depends on a single provider. Only sources whose use has been
 * authorised (and whose provenance can be shown to users) may be registered.
 */
export interface NormalizedAlert {
  externalId: string;
  regionId: string;
  zoneIds: string[];
  type: Alert["type"];
  severity: Alert["severity"];
  status: "official" | "confirmed" | "unconfirmed";
  title: string;
  body: string;
  officialGuidance?: string;
  publishedAt: string;
  updatedAt: string;
  expiresAt?: string | null;
}

export interface AlertSourceAdapter {
  source: AlertSource;
  fetchAlerts(now: Date, signal: AbortSignal): Promise<NormalizedAlert[]>;
}

/** Demo adapter: serves clearly labelled fictional alerts, generated relative to now. */
export class DemoAlertSource implements AlertSourceAdapter {
  constructor(public source: AlertSource) {}
  async fetchAlerts(now: Date): Promise<NormalizedAlert[]> {
    return buildDemoAlerts(now)
      .filter((a) => a.sourceId === this.source.id)
      .map((a) => ({
        externalId: a.id,
        regionId: a.regionId,
        zoneIds: a.zoneIds,
        type: a.type,
        severity: a.severity,
        status: a.status as NormalizedAlert["status"],
        title: a.title,
        body: a.body,
        officialGuidance: a.officialGuidance,
        publishedAt: a.publishedAt,
        updatedAt: a.updatedAt,
        expiresAt: a.expiresAt,
      }));
  }
}

/**
 * Generic adapter for an authorised JSON feed. The feed provider must map its
 * areas to this app's zone ids (or provide a mapping table). Invalid items are
 * skipped individually so that incomplete data does not block valid alerts.
 */
const feedItem = z.object({
  id: z.string().min(1).max(200),
  regionId: z.string().min(1),
  zoneIds: z.array(z.string()).min(1).max(50),
  type: z.enum(ALERT_TYPES),
  severity: z.enum(SEVERITIES),
  status: z.enum(["official", "confirmed", "unconfirmed"]),
  title: z.string().min(1).max(200),
  body: z.string().min(1).max(4000),
  officialGuidance: z.string().max(4000).optional(),
  publishedAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  expiresAt: z.iso.datetime().nullable().optional(),
});

export class JsonFeedAlertSource implements AlertSourceAdapter {
  constructor(
    public source: AlertSource,
    private url: string,
    private fetchImpl: typeof fetch = fetch,
  ) {}
  async fetchAlerts(_now: Date, signal: AbortSignal): Promise<NormalizedAlert[]> {
    const res = await this.fetchImpl(this.url, { signal, headers: { accept: "application/json" } });
    if (!res.ok) throw new Error(`Feed responded with status ${res.status}`);
    const json = (await res.json()) as { alerts?: unknown[] };
    const items = Array.isArray(json.alerts) ? json.alerts : [];
    const out: NormalizedAlert[] = [];
    for (const raw of items) {
      const parsed = feedItem.safeParse(raw);
      if (!parsed.success) continue; // incomplete item: skipped, counted below
      out.push({ ...parsed.data, externalId: parsed.data.id });
    }
    return out;
  }
}

export interface SyncResult {
  sourceId: string;
  ok: boolean;
  newAlertIds: string[];
  updatedAlertIds: string[];
  skipped: number;
}

export class AlertSourceService {
  constructor(
    private db: Db,
    private adapters: AlertSourceAdapter[],
    private timeoutMs = 10_000,
  ) {}

  get configuredSources(): AlertSource[] {
    return this.adapters.map((a) => a.source);
  }

  get liveSourcesConfigured(): boolean {
    return this.adapters.some((a) => !a.source.isDemo && a.source.enabled);
  }

  async registerSources(): Promise<void> {
    for (const { source: s } of this.adapters) {
      await this.db.query(
        `INSERT INTO alert_sources (id, name, kind, provenance, url, is_demo, enabled)
         VALUES ($1,$2,$3,$4,$5,$6,$7)
         ON CONFLICT (id) DO UPDATE SET name=EXCLUDED.name, kind=EXCLUDED.kind, provenance=EXCLUDED.provenance,
           url=EXCLUDED.url, is_demo=EXCLUDED.is_demo, enabled=EXCLUDED.enabled, updated_at=now()`,
        [s.id, s.name, s.kind, s.provenance, s.url ?? null, s.isDemo, s.enabled],
      );
    }
    // Sources no longer configured are disabled: their alerts are hidden (revoked authorisation).
    const ids = this.adapters.map((a) => a.source.id);
    await this.db.query("UPDATE alert_sources SET enabled=false, updated_at=now() WHERE NOT (id = ANY($1))", [ids]);
  }

  async syncAll(now: Date = new Date()): Promise<SyncResult[]> {
    const results: SyncResult[] = [];
    for (const adapter of this.adapters) results.push(await this.syncOne(adapter, now));
    return results;
  }

  private async syncOne(adapter: AlertSourceAdapter, now: Date): Promise<SyncResult> {
    const sourceId = adapter.source.id;
    const result: SyncResult = { sourceId, ok: false, newAlertIds: [], updatedAlertIds: [], skipped: 0 };
    await this.db.query("UPDATE alert_sources SET last_attempt_at=$2 WHERE id=$1", [sourceId, now]);
    if (!adapter.source.enabled) return result;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    let items: NormalizedAlert[];
    try {
      items = await adapter.fetchAlerts(now, controller.signal);
    } catch {
      // Source unavailable or delayed: keep previous alerts, health will turn stale/unavailable.
      return result;
    } finally {
      clearTimeout(timer);
    }
    const zones = await this.db.query<{ id: string; region_id: string }>("SELECT id, region_id FROM zones");
    const zoneRegion = new Map(zones.rows.map((z) => [z.id, z.region_id]));

    for (const item of items) {
      const validZones = item.zoneIds.filter((z) => zoneRegion.get(z) === item.regionId);
      if (validZones.length === 0) {
        result.skipped += 1; // unknown area: never guess a location
        continue;
      }
      const id = `${sourceId}:${item.externalId}`.replace(/[^A-Za-z0-9_:-]/g, "_");
      const existing = await this.db.query<{ updated_at: Date }>("SELECT updated_at FROM alerts WHERE id=$1", [id]);
      const prev = existing.rows[0];
      // Conflicting versions: the most recently updated version wins.
      if (prev && prev.updated_at.getTime() >= new Date(item.updatedAt).getTime()) continue;
      await this.db.query(
        `INSERT INTO alerts (id, region_id, source_id, external_id, type, severity, status, title, body,
            official_guidance, published_at, expires_at, is_demo, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$11,$14)
         ON CONFLICT (id) DO UPDATE SET type=EXCLUDED.type, severity=EXCLUDED.severity, status=EXCLUDED.status,
            title=EXCLUDED.title, body=EXCLUDED.body, official_guidance=EXCLUDED.official_guidance,
            published_at=EXCLUDED.published_at, expires_at=EXCLUDED.expires_at, updated_at=EXCLUDED.updated_at`,
        [
          id,
          item.regionId,
          sourceId,
          item.externalId,
          item.type,
          item.severity,
          item.status,
          item.title,
          item.body,
          item.officialGuidance ?? null,
          item.publishedAt,
          item.expiresAt ?? null,
          adapter.source.isDemo,
          item.updatedAt,
        ],
      );
      await this.db.query("DELETE FROM alert_zones WHERE alert_id=$1", [id]);
      for (const z of validZones) {
        await this.db.query("INSERT INTO alert_zones (alert_id, zone_id) VALUES ($1,$2)", [id, z]);
      }
      (prev ? result.updatedAlertIds : result.newAlertIds).push(id);
    }
    await this.db.query("UPDATE alert_sources SET last_success_at=$2 WHERE id=$1", [sourceId, now]);
    result.ok = true;
    return result;
  }

  async statuses(now: Date = new Date()): Promise<SourceStatus[]> {
    const { rows } = await this.db.query<{
      id: string;
      enabled: boolean;
      last_success_at: Date | null;
      last_attempt_at: Date | null;
    }>("SELECT id, enabled, last_success_at, last_attempt_at FROM alert_sources");
    return rows.map((r) => {
      const health = r.enabled ? evaluateFreshness(r.last_success_at, now) : "not_configured";
      return {
        sourceId: r.id,
        health,
        lastSuccessAt: r.last_success_at?.toISOString() ?? null,
        lastAttemptAt: r.last_attempt_at?.toISOString() ?? null,
        message:
          health === "ok"
            ? "Receiving data."
            : health === "stale"
              ? "No recent update from this source."
              : health === "unavailable"
                ? "This source cannot be reached at the moment."
                : "This source is not enabled.",
      };
    });
  }
}

export function buildAdapters(config: {
  demoModeEnabled: boolean;
  officialSourceFeeds: { id: string; url: string }[];
}): AlertSourceAdapter[] {
  const adapters: AlertSourceAdapter[] = [];
  if (config.demoModeEnabled) for (const s of DEMO_SOURCES) adapters.push(new DemoAlertSource(s));
  for (const feed of config.officialSourceFeeds) {
    const now = new Date().toISOString();
    adapters.push(
      new JsonFeedAlertSource(
        {
          id: feed.id,
          name: feed.id,
          kind: "official_authority",
          // Operators must replace this with the real authorisation reference (see docs/SOURCES.md).
          provenance: "Configured official feed. Authorisation reference must be documented by the operator.",
          url: feed.url,
          isDemo: false,
          enabled: true,
          createdAt: now,
          updatedAt: now,
        },
        feed.url,
      ),
    );
  }
  return adapters;
}
