import type { DisplayCategory, ObservationCategory, ReportState, Severity, SourceHealth, VerificationStatus } from "./types";
import type { MapStatus } from "./aggregation";

/**
 * Visual vocabulary for statuses. Each status has a text label AND a distinct
 * symbol AND a pattern name, so meaning never depends on colour alone.
 * Colours meet WCAG AA contrast (≥ 4.5:1) against white for text.
 */
export interface StatusStyle {
  label: string;
  symbol: string;
  /** Short word used by screen readers and in tables. */
  short: string;
  color: string;
  pattern: "solid" | "striped" | "dotted" | "hatched";
}

export const STATUS_STYLES: Record<DisplayCategory, StatusStyle> = {
  official: { label: "Official information", short: "Official", symbol: "■", color: "#0B4F8A", pattern: "solid" },
  confirmed: { label: "Confirmed by a competent source", short: "Confirmed", symbol: "✔", color: "#6B3FA0", pattern: "striped" },
  under_review: { label: "Unconfirmed – under review", short: "Unconfirmed", symbol: "?", color: "#8A5A00", pattern: "dotted" },
  demo: { label: "Demonstration data (fictional)", short: "DEMO", symbol: "◇", color: "#4A4A4A", pattern: "hatched" },
};

export function mapStatusStyle(s: MapStatus): StatusStyle {
  return STATUS_STYLES[s];
}

export function verificationLabel(status: VerificationStatus): string {
  switch (status) {
    case "official":
      return STATUS_STYLES.official.label;
    case "confirmed":
      return STATUS_STYLES.confirmed.label;
    case "unconfirmed":
      return STATUS_STYLES.under_review.label;
    case "rejected":
      return "Not confirmed after review";
    case "duplicate":
      return "Merged with another report";
  }
}

export const REPORT_STATE_LABELS: Record<ReportState, string> = {
  under_review: "Under review – not a confirmation",
  confirmed: "Confirmed by a competent source",
  rejected: "Not confirmed after review",
  duplicate: "Merged with a similar report",
};

export const OBSERVATION_CATEGORY_LABELS: Record<ObservationCategory, string> = {
  aerial_object_seen: "Aerial object seen",
  aerial_object_heard: "Aerial object heard",
  explosion_or_impact_heard: "Explosion or impact heard",
  debris_seen: "Debris seen (do not approach)",
  acoustic_cue: "Engine-like sound noticed by the app's listening feature (unverified)",
  other: "Other observation",
};

export const SEVERITY_LABELS: Record<Severity, string> = {
  advisory: "Advisory",
  warning: "Warning",
  urgent: "Urgent",
};

export const SOURCE_HEALTH_LABELS: Record<SourceHealth, { label: string; detail: string }> = {
  ok: { label: "Up to date", detail: "Data was received from the source recently." },
  stale: { label: "May be out of date", detail: "The source has not updated recently. Information may be delayed." },
  unavailable: { label: "Unavailable", detail: "The source cannot be reached. Alerts may be missing." },
  not_configured: {
    label: "Live alerts unavailable",
    detail: "No authorised live source is configured. Follow your official alert systems and local instructions.",
  },
};

/** Standing disclaimer shown on the home screen and map. */
export const NO_GUARANTEE_NOTICE =
  "No alert does not mean no danger. This app does not replace official alert systems or local emergency instructions.";
export const MAP_NOTICE =
  "This map is informational. Areas are approximate, information may be incomplete or delayed, and it never shows people or movement.";
export const REPORT_NOT_CONFIRMATION_NOTICE =
  "A report is not a confirmation. It stays private and is checked by moderators. Do not approach, follow or keep filming anything to make a report. Your safety comes first.";

export function formatRelative(iso: string, now: Date = new Date()): string {
  const diff = Math.round((now.getTime() - new Date(iso).getTime()) / 60_000);
  if (diff < 1) return "just now";
  if (diff < 60) return `${diff} min ago`;
  const h = Math.floor(diff / 60);
  if (h < 48) return `${h} h ago`;
  return `${Math.floor(h / 24)} days ago`;
}

export function formatDateTime(iso: string): string {
  // Stable, locale-independent output in UTC to avoid hydration mismatches.
  return new Date(iso).toISOString().replace("T", " ").slice(0, 16) + " UTC";
}
