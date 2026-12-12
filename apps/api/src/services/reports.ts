import {
  HOUR,
  DAY,
  isLikelyDuplicate,
  roundReportWindow,
  type ObservationReport,
  type ReportInput,
  type ReportState,
} from "@ddec/shared";
import type { Db } from "../db";
import { hmac } from "../lib/crypto";
import { HttpError, notFound } from "../lib/errors";
import { audit } from "../lib/audit";
import { stripJpegMetadata } from "../lib/jpeg";

export const REPORT_LIMITS = { perHour: 5, perDay: 20 };
export const PHOTO_MAX_BYTES = 2 * 1024 * 1024;

interface ReportRow {
  id: string;
  region_id: string;
  zone_id: string;
  category: ObservationReport["category"];
  window_start: Date;
  window_end: Date;
  description: string | null;
  state: ReportState;
  is_demo: boolean;
  has_photo: boolean;
  created_at: Date;
  updated_at: Date;
}

const SELECT = `SELECT r.*, EXISTS (SELECT 1 FROM report_photos p WHERE p.report_id = r.id) AS has_photo
                FROM observation_reports r`;

export function toReport(r: ReportRow): ObservationReport {
  return {
    id: r.id,
    regionId: r.region_id,
    zoneId: r.zone_id,
    category: r.category,
    windowStart: r.window_start.toISOString(),
    windowEnd: r.window_end.toISOString(),
    description: r.description,
    hasPhoto: r.has_photo,
    state: r.state,
    isDemo: r.is_demo,
    createdAt: r.created_at.toISOString(),
    updatedAt: r.updated_at.toISOString(),
  };
}

/** Private reporting. Reports are linked to accounts only through a keyed pseudonym. */
export class ReportService {
  constructor(
    private db: Db,
    private reporterSecret: string,
  ) {}

  reporterRef(userId: string): string {
    return hmac(this.reporterSecret, `reporter:${userId}`);
  }

  async create(userId: string, input: ReportInput, now = new Date()) {
    const ref = this.reporterRef(userId);

    const zone = await this.db.query<{ is_demo: boolean }>(
      "SELECT r.is_demo FROM zones z JOIN regions r ON r.id = z.region_id WHERE z.id=$1 AND z.region_id=$2",
      [input.zoneId, input.regionId],
    );
    const zoneRow = zone.rows[0];
    if (!zoneRow) throw new HttpError(400, "invalid_area", "Choose an area from the list.", { zoneId: "Unknown area" });

    // Abuse protection: per-account rate limits.
    const counts = await this.db.query<{ last_hour: string; last_day: string }>(
      `SELECT count(*) FILTER (WHERE created_at > $2) AS last_hour, count(*) FILTER (WHERE created_at > $3) AS last_day
       FROM observation_reports WHERE reporter_ref=$1`,
      [ref, new Date(now.getTime() - HOUR), new Date(now.getTime() - DAY)],
    );
    const c = counts.rows[0]!;
    if (Number(c.last_hour) >= REPORT_LIMITS.perHour || Number(c.last_day) >= REPORT_LIMITS.perDay) {
      throw new HttpError(429, "report_limit", "You have sent many reports recently. Please wait before sending another.");
    }

    const window = roundReportWindow(input.windowStart, input.windowEnd);

    // Repeated submissions from the same account are refused.
    const recent = await this.db.query<{ zone_id: string; category: string; window_start: Date; window_end: Date }>(
      `SELECT zone_id, category, window_start, window_end FROM observation_reports
       WHERE reporter_ref=$1 AND created_at > $2 AND state <> 'rejected'`,
      [ref, new Date(now.getTime() - DAY)],
    );
    const candidate = {
      zoneId: input.zoneId,
      category: input.category,
      windowStart: window.start.toISOString(),
      windowEnd: window.end.toISOString(),
    };
    const ownDuplicate = recent.rows.some((r) =>
      isLikelyDuplicate(candidate, {
        zoneId: r.zone_id,
        category: r.category,
        windowStart: r.window_start.toISOString(),
        windowEnd: r.window_end.toISOString(),
      }),
    );
    if (ownDuplicate) {
      throw new HttpError(409, "duplicate_report", "You already sent a similar report for this area and time. Thank you.");
    }

    const res = await this.db.query<ReportRow>(
      `INSERT INTO observation_reports (reporter_ref, region_id, zone_id, category, window_start, window_end, description, is_demo)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       RETURNING *, false AS has_photo`,
      [ref, input.regionId, input.zoneId, input.category, window.start, window.end, input.description || null, zoneRow.is_demo],
    );
    const row = res.rows[0]!;
    await audit(this.db, userId, "report.created", "report", row.id);
    return toReport(row);
  }

  async listOwn(userId: string): Promise<ObservationReport[]> {
    const res = await this.db.query<ReportRow>(`${SELECT} WHERE r.reporter_ref=$1 ORDER BY r.created_at DESC`, [
      this.reporterRef(userId),
    ]);
    return res.rows.map(toReport);
  }

  /** Returns 404 (not 403) for other people's reports so their existence is not revealed. */
  async getOwn(userId: string, reportId: string): Promise<ReportRow> {
    if (!/^[0-9a-f-]{36}$/i.test(reportId)) throw notFound("Report");
    const res = await this.db.query<ReportRow>(`${SELECT} WHERE r.id=$1 AND r.reporter_ref=$2`, [
      reportId,
      this.reporterRef(userId),
    ]);
    const row = res.rows[0];
    if (!row) throw notFound("Report");
    return row;
  }

  async deleteOwn(userId: string, reportId: string) {
    await this.getOwn(userId, reportId);
    await this.db.query("DELETE FROM observation_reports WHERE id=$1", [reportId]);
    await audit(this.db, userId, "report.deleted_by_owner", "report", reportId);
  }

  async attachPhoto(userId: string, reportId: string, body: Buffer) {
    const report = await this.getOwn(userId, reportId);
    if (report.state !== "under_review") {
      throw new HttpError(409, "report_closed", "Photos can only be added while a report is under review.");
    }
    if (body.length > PHOTO_MAX_BYTES) throw new HttpError(413, "photo_too_large", "The photo is too large (max 2 MB).");
    let clean: Buffer;
    try {
      clean = stripJpegMetadata(body);
    } catch {
      throw new HttpError(400, "invalid_photo", "Only JPEG photos are accepted.");
    }
    await this.db.query(
      `INSERT INTO report_photos (report_id, content, mime_type) VALUES ($1,$2,'image/jpeg')
       ON CONFLICT (report_id) DO UPDATE SET content=EXCLUDED.content, updated_at=now()`,
      [reportId, clean],
    );
    await audit(this.db, userId, "report.photo_attached", "report", reportId);
  }

  async deleteAllForUser(userId: string) {
    await this.db.query("DELETE FROM observation_reports WHERE reporter_ref=$1", [this.reporterRef(userId)]);
  }
}
