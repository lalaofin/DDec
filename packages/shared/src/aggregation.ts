import type { AlertType, VerificationStatus } from "./types";
import { DAY, MINUTE, Period, periodMs, roundDown, toDate } from "./time";

/**
 * Aggregation rules for the map and statistics.
 *
 * The goal is to make published data informative at area level while making
 * it unsuitable for locating or following a device, an operator or a person:
 *  - everything is counted per coarse zone (map) or per whole region (stats);
 *  - reports under review and confirmed incidents are delayed;
 *  - reports under review are hidden unless at least `minReportsPerCell`
 *    exist for the same zone, period and filter;
 *  - times are reduced to coarse buckets; no ordering or sequence across
 *    zones is published, so no path can be reconstructed.
 */
export interface AggregationPolicy {
  minReportsPerCell: number;
  underReviewDelayMinutes: number;
  confirmedDelayMinutes: number;
  timeBucketHours: number;
  /** Statistics below this value are shown as "fewer than N". */
  statsSuppressBelow: number;
}

export const DEFAULT_AGGREGATION_POLICY: AggregationPolicy = {
  minReportsPerCell: 3,
  underReviewDelayMinutes: 60,
  confirmedDelayMinutes: 60,
  timeBucketHours: 6,
  statsSuppressBelow: 3,
};

export type MapStatus = "official" | "confirmed" | "under_review";
export const MAP_STATUSES: readonly MapStatus[] = ["official", "confirmed", "under_review"];

export interface MapInputItem {
  zoneIds: string[];
  status: VerificationStatus;
  type: AlertType;
  /** When the information was published (alerts) or the window end (reports). */
  at: string;
  isDemo: boolean;
}

export interface MapFilters {
  period: Period;
  statuses: MapStatus[];
  types: AlertType[];
}

export interface MapCell {
  zoneId: string;
  counts: Record<MapStatus, number>;
  /** Start of the most recent time bucket that contributed (coarse). */
  latestBucketStart: string | null;
  containsDemo: boolean;
}

export interface MapAggregate {
  cells: MapCell[];
  generatedAt: string;
  /** Newest data that can appear, given delays (for display). */
  dataUpTo: Record<MapStatus, string>;
  policy: AggregationPolicy;
}

function toMapStatus(status: VerificationStatus): MapStatus | null {
  if (status === "official") return "official";
  if (status === "confirmed") return "confirmed";
  if (status === "unconfirmed") return "under_review";
  return null; // rejected / duplicate are never published
}

export function aggregateForMap(
  items: MapInputItem[],
  zoneIds: string[],
  filters: MapFilters,
  now: Date = new Date(),
  policy: AggregationPolicy = DEFAULT_AGGREGATION_POLICY,
): MapAggregate {
  const from = now.getTime() - periodMs(filters.period);
  const cutoff: Record<MapStatus, number> = {
    official: now.getTime(),
    confirmed: now.getTime() - policy.confirmedDelayMinutes * MINUTE,
    under_review: now.getTime() - policy.underReviewDelayMinutes * MINUTE,
  };
  const knownZones = new Set(zoneIds);
  const cells = new Map<string, MapCell>();
  for (const zoneId of zoneIds) {
    cells.set(zoneId, {
      zoneId,
      counts: { official: 0, confirmed: 0, under_review: 0 },
      latestBucketStart: null,
      containsDemo: false,
    });
  }

  for (const item of items) {
    const status = toMapStatus(item.status);
    if (!status || !filters.statuses.includes(status)) continue;
    if (!filters.types.includes(item.type)) continue;
    const t = toDate(item.at).getTime();
    if (Number.isNaN(t) || t < from || t > cutoff[status]) continue;
    const bucket = roundDown(item.at, policy.timeBucketHours * 60).toISOString();
    for (const zoneId of new Set(item.zoneIds)) {
      if (!knownZones.has(zoneId)) continue;
      const cell = cells.get(zoneId)!;
      cell.counts[status] += 1;
      if (!cell.latestBucketStart || bucket > cell.latestBucketStart) cell.latestBucketStart = bucket;
      if (item.isDemo) cell.containsDemo = true;
    }
  }

  // k-threshold suppression for unverified reports.
  for (const cell of cells.values()) {
    if (cell.counts.under_review < policy.minReportsPerCell) cell.counts.under_review = 0;
    const total = cell.counts.official + cell.counts.confirmed + cell.counts.under_review;
    if (total === 0) {
      cell.latestBucketStart = null;
      cell.containsDemo = false;
    }
  }

  return {
    cells: [...cells.values()],
    generatedAt: now.toISOString(),
    dataUpTo: {
      official: new Date(cutoff.official).toISOString(),
      confirmed: new Date(cutoff.confirmed).toISOString(),
      under_review: new Date(cutoff.under_review).toISOString(),
    },
    policy,
  };
}

/* ---------------- Retrospective statistics ---------------- */

export interface StatsInputReport {
  receivedAt: string;
  state: "under_review" | "confirmed" | "rejected" | "duplicate";
  isDemo: boolean;
}
export interface StatsInputIncident {
  confirmedAt: string;
  isDemo: boolean;
}

/** A count that may be suppressed for privacy. `value` is null when suppressed. */
export interface SafeCount {
  value: number | null;
  suppressed: boolean;
  /** Display text, e.g. "12" or "fewer than 3". */
  label: string;
}

export interface StatsBucket {
  weekStart: string;
  reportsReceived: SafeCount;
  incidentsConfirmed: SafeCount;
}

export interface RegionStatistics {
  regionId: string;
  periodStart: string;
  periodEnd: string;
  buckets: StatsBucket[];
  totals: { reportsReceived: SafeCount; incidentsConfirmed: SafeCount };
  isDemo: boolean;
  method: string;
}

export function safeCount(n: number, suppressBelow: number): SafeCount {
  if (n > 0 && n < suppressBelow) return { value: null, suppressed: true, label: `fewer than ${suppressBelow}` };
  return { value: n, suppressed: false, label: String(n) };
}

function weekStart(d: Date): Date {
  // ISO week starting Monday 00:00 UTC
  const day = (d.getUTCDay() + 6) % 7;
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day));
}

/**
 * Weekly, region-wide, retrospective counts. The current (incomplete) week is
 * excluded so that the output is never "live".
 */
export function aggregateStatistics(
  regionId: string,
  reports: StatsInputReport[],
  incidents: StatsInputIncident[],
  weeks: number,
  now: Date = new Date(),
  policy: AggregationPolicy = DEFAULT_AGGREGATION_POLICY,
): RegionStatistics {
  const end = weekStart(now); // exclusive: current week is not included
  const start = new Date(end.getTime() - weeks * 7 * DAY);
  const buckets: { weekStart: Date; reports: number; incidents: number }[] = [];
  for (let i = 0; i < weeks; i++) {
    buckets.push({ weekStart: new Date(start.getTime() + i * 7 * DAY), reports: 0, incidents: 0 });
  }
  const idx = (t: Date) => Math.floor((t.getTime() - start.getTime()) / (7 * DAY));
  let isDemo = false;

  for (const r of reports) {
    const t = toDate(r.receivedAt);
    if (t < start || t >= end) continue;
    if (r.state === "duplicate") continue; // duplicates are not counted twice
    const b = buckets[idx(t)];
    if (b) b.reports += 1;
    if (r.isDemo) isDemo = true;
  }
  for (const inc of incidents) {
    const t = toDate(inc.confirmedAt);
    if (t < start || t >= end) continue;
    const b = buckets[idx(t)];
    if (b) b.incidents += 1;
    if (inc.isDemo) isDemo = true;
  }
  const totalReports = buckets.reduce((s, b) => s + b.reports, 0);
  const totalIncidents = buckets.reduce((s, b) => s + b.incidents, 0);
  return {
    regionId,
    periodStart: start.toISOString(),
    periodEnd: end.toISOString(),
    buckets: buckets.map((b) => ({
      weekStart: b.weekStart.toISOString(),
      reportsReceived: safeCount(b.reports, policy.statsSuppressBelow),
      incidentsConfirmed: safeCount(b.incidents, policy.statsSuppressBelow),
    })),
    totals: {
      reportsReceived: safeCount(totalReports, policy.statsSuppressBelow),
      incidentsConfirmed: safeCount(totalIncidents, policy.statsSuppressBelow),
    },
    isDemo,
    method:
      "Counts per ISO week (Monday 00:00 UTC) for the whole region. Reports received include all " +
      "reports except those merged as duplicates, whatever their verification outcome. Incidents " +
      "confirmed counts reports confirmed by moderators against a competent source and confirmed " +
      `incident alerts. The current week is excluded. Values between 1 and ${policy.statsSuppressBelow - 1} ` +
      "are suppressed.",
  };
}

/* ---------------- Duplicate detection ---------------- */

export interface DuplicateCandidate {
  zoneId: string;
  category: string;
  windowStart: string;
  windowEnd: string;
}

/** Same zone + category with time windows overlapping or within `gapMinutes`. */
export function isLikelyDuplicate(a: DuplicateCandidate, b: DuplicateCandidate, gapMinutes = 120): boolean {
  if (a.zoneId !== b.zoneId || a.category !== b.category) return false;
  const gap = gapMinutes * MINUTE;
  const aS = toDate(a.windowStart).getTime();
  const aE = toDate(a.windowEnd).getTime();
  const bS = toDate(b.windowStart).getTime();
  const bE = toDate(b.windowEnd).getTime();
  return aS <= bE + gap && bS <= aE + gap;
}
