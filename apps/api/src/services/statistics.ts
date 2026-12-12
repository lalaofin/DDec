import {
  aggregateForMap,
  aggregateStatistics,
  buildDemoStatsInputs,
  type MapFilters,
  type MapInputItem,
} from "@ddec/shared";
import type { Db } from "../db";

/**
 * Statistical aggregation for the map and the history screen. Raw rows never
 * leave this service; only aggregates computed by the shared, tested rules.
 */
export class StatisticsService {
  constructor(private db: Db) {}

  async mapAggregate(regionId: string, zoneIds: string[], filters: MapFilters, now = new Date()) {
    const alerts = await this.db.query<{
      status: string;
      type: MapInputItem["type"];
      published_at: Date;
      is_demo: boolean;
      zone_ids: string[];
    }>(
      `SELECT a.status, a.type, a.published_at, a.is_demo, array_agg(az.zone_id) AS zone_ids
       FROM alerts a JOIN alert_sources s ON s.id = a.source_id AND s.enabled
       JOIN alert_zones az ON az.alert_id = a.id
       WHERE a.region_id = $1 AND a.status IN ('official','confirmed','unconfirmed')
       GROUP BY a.id`,
      [regionId],
    );
    const reports = await this.db.query<{ state: string; window_end: Date; zone_id: string; is_demo: boolean }>(
      `SELECT state, window_end, zone_id, is_demo FROM observation_reports
       WHERE region_id = $1 AND state IN ('under_review','confirmed')`,
      [regionId],
    );
    const items: MapInputItem[] = [
      ...alerts.rows.map((a) => ({
        zoneIds: a.zone_ids,
        status: a.status as MapInputItem["status"],
        type: a.type,
        at: a.published_at.toISOString(),
        isDemo: a.is_demo,
      })),
      ...reports.rows.map((r) => ({
        zoneIds: [r.zone_id],
        status: (r.state === "confirmed" ? "confirmed" : "unconfirmed") as MapInputItem["status"],
        type: (r.state === "confirmed" ? "incident" : "report_summary") as MapInputItem["type"],
        at: r.window_end.toISOString(),
        isDemo: r.is_demo,
      })),
    ];
    return aggregateForMap(items, zoneIds, filters, now);
  }

  async regionStatistics(regionId: string, weeks: number, isDemoRegion: boolean, now = new Date()) {
    const reports = await this.db.query<{ created_at: Date; state: "under_review" | "confirmed" | "rejected" | "duplicate"; is_demo: boolean }>(
      "SELECT created_at, state, is_demo FROM observation_reports WHERE region_id=$1",
      [regionId],
    );
    const confirmedReports = await this.db.query<{ decided_at: Date; is_demo: boolean }>(
      "SELECT decided_at, is_demo FROM observation_reports WHERE region_id=$1 AND state='confirmed' AND decided_at IS NOT NULL",
      [regionId],
    );
    const incidentAlerts = await this.db.query<{ published_at: Date; is_demo: boolean }>(
      `SELECT a.published_at, a.is_demo FROM alerts a JOIN alert_sources s ON s.id=a.source_id AND s.enabled
       WHERE a.region_id=$1 AND a.type='incident' AND a.status='confirmed'`,
      [regionId],
    );
    const inputs = {
      reports: reports.rows.map((r) => ({ receivedAt: r.created_at.toISOString(), state: r.state, isDemo: r.is_demo })),
      incidents: [
        ...confirmedReports.rows.map((r) => ({ confirmedAt: r.decided_at.toISOString(), isDemo: r.is_demo })),
        ...incidentAlerts.rows.map((a) => ({ confirmedAt: a.published_at.toISOString(), isDemo: a.is_demo })),
      ],
    };
    if (isDemoRegion) {
      // Synthetic demonstration history, clearly flagged as demo.
      const demo = buildDemoStatsInputs(now);
      inputs.reports.push(...demo.reports);
      inputs.incidents.push(...demo.incidents);
    }
    const stats = aggregateStatistics(regionId, inputs.reports, inputs.incidents, weeks, now);
    if (isDemoRegion) stats.isDemo = true;
    return stats;
  }
}
