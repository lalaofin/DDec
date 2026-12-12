/**
 * Core domain types shared by the API, web and mobile apps.
 *
 * Design rules (see docs/DATA_MODEL.md):
 *  - Every entity has a stable string id plus createdAt/updatedAt (ISO 8601, UTC).
 *  - Nothing in these types carries a latitude/longitude. Places are expressed
 *    only as coarse Zones that belong to a Region.
 *  - Fictional data is always marked with `isDemo: true`.
 */

export type ISODateString = string;

export interface Timestamps {
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

export const LANGUAGES = ["en", "fr"] as const;
export type Language = (typeof LANGUAGES)[number];

/** A country or large region. */
export interface Region extends Timestamps {
  id: string;
  name: string;
  countryCode: string;
  isDemo: boolean;
  /** Coarse sub-areas. Intentionally large (district-sized or bigger). */
  zones: Zone[];
}

/**
 * A coarse, named area used for alerts, reports and the map. `grid` is a
 * position in a simplified tile layout (not geographic coordinates).
 * `approxCentroid` is only used on the device to map a rounded location to the
 * nearest zone; it is rounded to 1 decimal degree (~11 km) and never sent back.
 */
export interface Zone {
  id: string;
  regionId: string;
  name: string;
  grid: { col: number; row: number };
  approxCentroid?: { lat: number; lon: number };
}

/** Who produced a piece of information. */
export type SourceKind = "official_authority" | "humanitarian_org" | "demo";

export interface AlertSource extends Timestamps {
  id: string;
  name: string;
  kind: SourceKind;
  /** Human-readable provenance shown to users (who, under what authorisation). */
  provenance: string;
  url?: string;
  isDemo: boolean;
  /** Whether use of this source has been authorised and is currently enabled. */
  enabled: boolean;
}

export type SourceHealth = "ok" | "stale" | "unavailable" | "not_configured";

export interface SourceStatus {
  sourceId: string;
  health: SourceHealth;
  lastSuccessAt: ISODateString | null;
  lastAttemptAt: ISODateString | null;
  /** Generic, non-internal description suitable for display. */
  message: string;
}

/**
 * Verification status. Kept deliberately small so the UI can always explain
 * it in words and with an icon, never with colour alone.
 *  - official:     issued directly by an authorised official source
 *  - confirmed:    an incident confirmed by a competent source
 *  - unconfirmed:  information that has not been verified (incl. reports under review)
 *  - rejected:     reviewed and not accepted (never shown publicly)
 *  - duplicate:    merged into another report (never shown publicly)
 */
export const VERIFICATION_STATUSES = [
  "official",
  "confirmed",
  "unconfirmed",
  "rejected",
  "duplicate",
] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

export const ALERT_TYPES = ["official_information", "incident", "report_summary"] as const;
export type AlertType = (typeof ALERT_TYPES)[number];

export const SEVERITIES = ["advisory", "warning", "urgent"] as const;
export type Severity = (typeof SEVERITIES)[number];

export interface Alert extends Timestamps {
  id: string;
  regionId: string;
  /** Approximate affected zones. Never a point or a path. */
  zoneIds: string[];
  sourceId: string;
  type: AlertType;
  severity: Severity;
  status: VerificationStatus;
  title: string;
  body: string;
  /** Official guidance attached by the source, if any. */
  officialGuidance?: string;
  publishedAt: ISODateString;
  expiresAt?: ISODateString | null;
  isDemo: boolean;
}

export const OBSERVATION_CATEGORIES = [
  "aerial_object_seen",
  "aerial_object_heard",
  "explosion_or_impact_heard",
  "debris_seen",
  /** Chosen by the user after the optional on-device acoustic cue. Never sent automatically. */
  "acoustic_cue",
  "other",
] as const;
export type ObservationCategory = (typeof OBSERVATION_CATEGORIES)[number];

export const REPORT_STATES = ["under_review", "confirmed", "rejected", "duplicate"] as const;
export type ReportState = (typeof REPORT_STATES)[number];

/** A report as its author sees it. Never exposed to other users individually. */
export interface ObservationReport extends Timestamps {
  id: string;
  regionId: string;
  zoneId: string;
  category: ObservationCategory;
  /** Time window rounded to 15 minutes. */
  windowStart: ISODateString;
  windowEnd: ISODateString;
  description?: string | null;
  hasPhoto: boolean;
  state: ReportState;
  isDemo: boolean;
}

export interface SafetyGuidance extends Timestamps {
  id: string;
  /** null means general guidance, not specific to any region. */
  regionId: string | null;
  language: Language;
  title: string;
  /** Ordered steps, each a short sentence. */
  steps: string[];
  sourceName: string;
  sourceUrl?: string;
  /** Date the source issued or last reviewed the guidance. */
  issuedAt: ISODateString | null;
  validatedByCompetentOrg: boolean;
  isDemo: boolean;
}

export const NOTIFICATION_CATEGORIES = [
  "official_alerts",
  "followed_alert_updates",
  "important_guidance",
  "data_availability",
] as const;
export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number];

export type NotificationPreferences = Record<NotificationCategory, boolean>;

export type UserRole = "user" | "moderator" | "admin";

export interface PublicUser {
  id: string;
  email: string;
  role: UserRole;
  regionId: string | null;
  language: Language;
  createdAt: ISODateString;
}

export const MODERATION_DECISIONS = ["confirm", "reject", "mark_duplicate"] as const;
export type ModerationDecision = (typeof MODERATION_DECISIONS)[number];

export interface ModerationEvent {
  id: string;
  reportId: string;
  moderatorId: string;
  decision: ModerationDecision;
  /** Required for "confirm": reference to the competent source that confirmed it. */
  sourceReference?: string | null;
  createdAt: ISODateString;
}

/** Sensitive action log. Never contains report content or locations. */
export interface AuditEvent {
  id: string;
  actorId: string | null;
  action: string;
  targetType: string;
  targetId: string | null;
  createdAt: ISODateString;
}

export type DisplayCategory = "official" | "confirmed" | "under_review" | "demo";
