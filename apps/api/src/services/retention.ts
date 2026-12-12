import { RETENTION } from "../config";
import type { Db } from "../db";

/**
 * Applies data-retention rules (documented in docs/PRIVACY.md). Run daily.
 * Returns counts only.
 */
export async function applyRetention(db: Db, now = new Date()) {
  const days = (n: number) => new Date(now.getTime() - n * 86_400_000);
  const photos = await db.query("DELETE FROM report_photos WHERE created_at < $1", [days(RETENTION.photosDays)]);
  const rejectedContent = await db.query(
    "UPDATE observation_reports SET description=NULL, updated_at=now() WHERE state IN ('rejected','duplicate') AND decided_at < $1 AND description IS NOT NULL",
    [days(RETENTION.rejectedReportContentDays)],
  );
  // Seeded fictional examples are kept; every user-submitted report (including in demo regions) expires.
  const reports = await db.query("DELETE FROM observation_reports WHERE created_at < $1 AND reporter_ref <> 'demo-seed'", [
    days(RETENTION.reportsDays),
  ]);
  const sessions = await db.query("DELETE FROM sessions WHERE expires_at < $1", [now]);
  const recovery = await db.query("DELETE FROM recovery_tokens WHERE expires_at < $1", [now]);
  const audit = await db.query("DELETE FROM audit_events WHERE created_at < $1", [days(RETENTION.auditDays)]);
  const deliveries = await db.query("DELETE FROM notification_deliveries WHERE created_at < $1", [
    days(RETENTION.deliveriesDays),
  ]);
  return {
    photosDeleted: photos.rowCount ?? 0,
    rejectedDescriptionsCleared: rejectedContent.rowCount ?? 0,
    reportsDeleted: reports.rowCount ?? 0,
    sessionsDeleted: sessions.rowCount ?? 0,
    recoveryTokensDeleted: recovery.rowCount ?? 0,
    auditEventsDeleted: audit.rowCount ?? 0,
    deliveriesDeleted: deliveries.rowCount ?? 0,
  };
}

export function retentionDescription() {
  return {
    reportsDays: RETENTION.reportsDays,
    photosDays: RETENTION.photosDays,
    rejectedReportContentDays: RETENTION.rejectedReportContentDays,
    sessionsDays: RETENTION.sessionsDays,
    auditDays: RETENTION.auditDays,
    summary:
      `Reports are deleted after ${RETENTION.reportsDays} days. Photos are deleted after ${RETENTION.photosDays} days. ` +
      `Descriptions of rejected or duplicate reports are erased ${RETENTION.rejectedReportContentDays} days after review. ` +
      `Sessions expire after ${RETENTION.sessionsDays} days. Security logs (no personal content) are kept ${RETENTION.auditDays} days. ` +
      "You can delete your reports or your whole account at any time.",
  };
}
