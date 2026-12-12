import {
  applyModerationDecision,
  InvalidTransitionError,
  isLikelyDuplicate,
  type ModerationQueueItem,
  type ReportState,
} from "@ddec/shared";
import type { Db } from "../db";
import { withTransaction } from "../db";
import { HttpError, notFound, forbidden } from "../lib/errors";
import { audit } from "../lib/audit";
import type { ReportService } from "./reports";

/**
 * Human moderation of reports. Moderators never see who sent a report.
 * Confirmation requires a reference to a competent source; moderators cannot
 * moderate their own reports. Every decision is recorded as a ModerationEvent
 * and an AuditEvent (without content).
 */
export class ModerationService {
  constructor(
    private db: Db,
    private reports: ReportService,
  ) {}

  async queue(regionId?: string): Promise<ModerationQueueItem[]> {
    const res = await this.db.query<{
      id: string;
      region_id: string;
      zone_id: string;
      category: ModerationQueueItem["category"];
      window_start: Date;
      window_end: Date;
      description: string | null;
      has_photo: boolean;
      created_at: Date;
    }>(
      `SELECT r.id, r.region_id, r.zone_id, r.category, r.window_start, r.window_end, r.description, r.created_at,
              EXISTS (SELECT 1 FROM report_photos p WHERE p.report_id = r.id) AS has_photo
       FROM observation_reports r
       WHERE r.state='under_review' AND ($1::text IS NULL OR r.region_id=$1)
       ORDER BY r.created_at ASC LIMIT 200`,
      [regionId ?? null],
    );
    const rows = res.rows;
    return rows.map((r) => ({
      id: r.id,
      regionId: r.region_id,
      zoneId: r.zone_id,
      category: r.category,
      windowStart: r.window_start.toISOString(),
      windowEnd: r.window_end.toISOString(),
      description: r.description,
      hasPhoto: r.has_photo,
      receivedAt: r.created_at.toISOString(),
      similarCount: rows.filter(
        (o) =>
          o.id !== r.id &&
          isLikelyDuplicate(
            { zoneId: r.zone_id, category: r.category, windowStart: r.window_start.toISOString(), windowEnd: r.window_end.toISOString() },
            { zoneId: o.zone_id, category: o.category, windowStart: o.window_start.toISOString(), windowEnd: o.window_end.toISOString() },
          ),
      ).length,
    }));
  }

  async decide(
    moderatorId: string,
    reportId: string,
    input: { decision: "confirm" | "reject" | "mark_duplicate"; sourceReference?: string | null; duplicateOfId?: string | null },
  ): Promise<ReportState> {
    if (!/^[0-9a-f-]{36}$/i.test(reportId)) throw notFound("Report");
    return withTransaction(this.db, async (client) => {
      const res = await client.query<{ state: ReportState; reporter_ref: string; region_id: string }>(
        "SELECT state, reporter_ref, region_id FROM observation_reports WHERE id=$1 FOR UPDATE",
        [reportId],
      );
      const report = res.rows[0];
      if (!report) throw notFound("Report");
      if (report.reporter_ref === this.reports.reporterRef(moderatorId)) throw forbidden();
      if (input.decision === "mark_duplicate") {
        if (!input.duplicateOfId || input.duplicateOfId === reportId || !/^[0-9a-f-]{36}$/i.test(input.duplicateOfId)) {
          throw new HttpError(400, "invalid_duplicate", "Choose the original report.");
        }
        const orig = await client.query("SELECT 1 FROM observation_reports WHERE id=$1 AND region_id=$2", [
          input.duplicateOfId,
          report.region_id,
        ]);
        if (!orig.rowCount) throw new HttpError(400, "invalid_duplicate", "Choose the original report.");
      }
      let next: ReportState;
      try {
        next = applyModerationDecision(report.state, input.decision, input);
      } catch (e) {
        if (e instanceof InvalidTransitionError) throw new HttpError(409, "invalid_transition", e.message);
        throw e;
      }
      await client.query(
        "UPDATE observation_reports SET state=$2, duplicate_of=$3, decided_at=now(), updated_at=now() WHERE id=$1",
        [reportId, next, input.decision === "mark_duplicate" ? input.duplicateOfId : null],
      );
      await client.query(
        "INSERT INTO moderation_events (report_id, moderator_id, decision, source_reference) VALUES ($1,$2,$3,$4)",
        [reportId, moderatorId, input.decision, input.sourceReference ?? null],
      );
      await audit(client, moderatorId, `moderation.${input.decision}`, "report", reportId);
      return next;
    });
  }

  async photo(moderatorId: string, reportId: string): Promise<Buffer> {
    if (!/^[0-9a-f-]{36}$/i.test(reportId)) throw notFound("Photo");
    const res = await this.db.query<{ content: Buffer }>("SELECT content FROM report_photos WHERE report_id=$1", [reportId]);
    const row = res.rows[0];
    if (!row) throw notFound("Photo");
    await audit(this.db, moderatorId, "moderation.photo_viewed", "report", reportId);
    return row.content;
  }
}
