import type {
  Alert,
  AlertSource,
  Language,
  NotificationPreferences,
  ObservationReport,
  PublicUser,
  Region,
  SafetyGuidance,
  SourceHealth,
  SourceStatus,
} from "./types";
import type { MapAggregate, RegionStatistics } from "./aggregation";

/** Response shapes of the HTTP API (v1). */

export interface ApiError {
  error: { code: string; message: string; fields?: Record<string, string> };
}

export interface MetaResponse {
  demoModeEnabled: boolean;
  liveSourcesConfigured: boolean;
  overallHealth: SourceHealth;
  retention: RetentionPolicyDescription;
  apiVersion: "v1";
}

export interface RetentionPolicyDescription {
  reportsDays: number;
  photosDays: number;
  rejectedReportContentDays: number;
  sessionsDays: number;
  auditDays: number;
  summary: string;
}

export interface RegionsResponse {
  regions: Region[];
}

export interface AlertsResponse {
  regionId: string;
  alerts: Alert[];
  sources: AlertSource[];
  sourceStatus: SourceStatus[];
  overallHealth: SourceHealth;
  fetchedAt: string;
  isDemo: boolean;
}

export interface MapResponse {
  regionId: string;
  aggregate: MapAggregate;
  isDemo: boolean;
}

export interface GuidanceResponse {
  guidance: SafetyGuidance[];
  regionSpecificAvailable: boolean;
}

export interface StatsResponse {
  statistics: RegionStatistics;
}

export interface SessionResponse {
  user: PublicUser;
  /** Returned only to native clients that request bearer tokens. */
  token?: string;
  expiresAt: string;
}

export interface MeResponse {
  user: PublicUser;
  notifications: NotificationPreferences;
}

export interface MyReportsResponse {
  reports: ObservationReport[];
}

export interface CreateReportResponse {
  report: ObservationReport;
  /** True if a very similar report from this account already exists. */
  possibleDuplicate: boolean;
}

export interface ModerationQueueItem {
  id: string;
  regionId: string;
  zoneId: string;
  category: ObservationReport["category"];
  windowStart: string;
  windowEnd: string;
  description: string | null;
  hasPhoto: boolean;
  receivedAt: string;
  similarCount: number;
}

export interface ModerationQueueResponse {
  items: ModerationQueueItem[];
}

export interface ExportResponse {
  exportedAt: string;
  user: PublicUser;
  notifications: NotificationPreferences;
  reports: ObservationReport[];
  language: Language;
}
