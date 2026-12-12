import type { Alert, AlertSource, ObservationReport, Region, SafetyGuidance, Zone } from "./types";
import type { StatsInputIncident, StatsInputReport } from "./aggregation";
import { DAY, HOUR, roundDown } from "./time";

/**
 * DEMONSTRATION DATA — ENTIRELY FICTIONAL.
 *
 * Every place, organisation, alert, report, guidance item and number below is
 * invented for demonstration. All of it has `isDemo: true` and is labelled in
 * the UI. Zone centroids sit in open ocean near 0°,0° on purpose, so a real
 * device location can never match a demo zone.
 */

export const DEMO_LABEL = "DEMO – fictional data";
export const DEMO_EPOCH = "2026-01-01T00:00:00.000Z";

const ts = { createdAt: DEMO_EPOCH, updatedAt: DEMO_EPOCH };

function grid(regionId: string, names: string[], cols: number, baseLat: number): Zone[] {
  return names.map((name, i) => ({
    id: `${regionId}-z${i + 1}`,
    regionId,
    name,
    grid: { col: i % cols, row: Math.floor(i / cols) },
    approxCentroid: { lat: baseLat - Math.floor(i / cols) * 0.5, lon: -20 + (i % cols) * 0.5 },
  }));
}

export const DEMO_REGIONS: Region[] = [
  {
    id: "demo-northvale",
    name: "Northvale (fictional demo region)",
    countryCode: "ZZ",
    isDemo: true,
    ...ts,
    zones: grid(
      "demo-northvale",
      ["Harrow Hills", "Upper Brook", "Kestrel Plain", "Old Mill", "Central Northvale", "Riverside", "Ashby Fields", "Southgate", "Lowmere"],
      3,
      1.0,
    ),
  },
  {
    id: "demo-eastmarch",
    name: "Eastmarch (fictional demo region)",
    countryCode: "ZZ",
    isDemo: true,
    ...ts,
    zones: grid("demo-eastmarch", ["Fernwood", "Coldwater", "Eastmarch Town", "Pine Ridge", "Saltmarsh", "Greyhaven"], 3, -2.0),
  },
];

export const DEMO_SOURCES: AlertSource[] = [
  {
    id: "demo-civil-protection",
    name: "Northvale Civil Protection Office (fictional)",
    kind: "demo",
    provenance: "Fictional organisation invented for demo mode. It does not exist.",
    isDemo: true,
    enabled: true,
    ...ts,
  },
  {
    id: "demo-relief-network",
    name: "Eastmarch Relief Network (fictional)",
    kind: "demo",
    provenance: "Fictional humanitarian organisation invented for demo mode. It does not exist.",
    isDemo: true,
    enabled: true,
    ...ts,
  },
];

/** Demo alerts are generated relative to `now` so the demo always looks current. */
export function buildDemoAlerts(now: Date = new Date()): Alert[] {
  const at = (msAgo: number) => roundDown(new Date(now.getTime() - msAgo), 15).toISOString();
  const base = { isDemo: true as const, regionId: "demo-northvale", sourceId: "demo-civil-protection" };
  return [
    {
      ...base,
      id: "demo-alert-1",
      zoneIds: ["demo-northvale-z4", "demo-northvale-z5"],
      type: "official_information",
      severity: "warning",
      status: "official",
      title: "[DEMO] Shelter advisory for central districts",
      body: "Fictional example. Residents of the listed areas are advised to stay indoors, away from windows, until an update is issued.",
      officialGuidance: "Fictional example: follow instructions from local authorities and stay in an interior room.",
      publishedAt: at(40 * 60_000),
      createdAt: at(40 * 60_000),
      updatedAt: at(10 * 60_000),
      expiresAt: new Date(now.getTime() + 6 * HOUR).toISOString(),
    },
    {
      ...base,
      id: "demo-alert-2",
      zoneIds: ["demo-northvale-z8"],
      type: "incident",
      severity: "advisory",
      status: "confirmed",
      title: "[DEMO] Confirmed incident: debris reported, area cordoned",
      body: "Fictional example. A competent authority confirmed an incident in this area. Do not approach or touch any debris.",
      publishedAt: at(2 * DAY),
      createdAt: at(2 * DAY),
      updatedAt: at(2 * DAY - 3 * HOUR),
      expiresAt: null,
    },
    {
      ...base,
      id: "demo-alert-3",
      zoneIds: ["demo-northvale-z2"],
      type: "report_summary",
      severity: "advisory",
      status: "unconfirmed",
      title: "[DEMO] Several unverified reports under review",
      body: "Fictional example. Multiple residents reported hearing a loud noise. This has NOT been confirmed.",
      publishedAt: at(5 * HOUR),
      createdAt: at(5 * HOUR),
      updatedAt: at(4 * HOUR),
      expiresAt: null,
    },
    {
      ...base,
      regionId: "demo-eastmarch",
      sourceId: "demo-relief-network",
      id: "demo-alert-4",
      zoneIds: ["demo-eastmarch-z3"],
      type: "official_information",
      severity: "advisory",
      status: "official",
      title: "[DEMO] Shelter locations reopened",
      body: "Fictional example. Community shelters in Eastmarch Town are open again.",
      publishedAt: at(9 * HOUR),
      createdAt: at(9 * HOUR),
      updatedAt: at(9 * HOUR),
      expiresAt: null,
    },
  ];
}

/** Example reports in every state, for demo mode and moderation screens. */
export function buildDemoReports(now: Date = new Date()): (ObservationReport & { receivedAt: string })[] {
  const w = (hoursAgo: number) => {
    const end = roundDown(new Date(now.getTime() - hoursAgo * HOUR), 15);
    return {
      windowStart: new Date(end.getTime() - 30 * 60_000).toISOString(),
      windowEnd: end.toISOString(),
      receivedAt: end.toISOString(),
      createdAt: end.toISOString(),
      updatedAt: end.toISOString(),
    };
  };
  const base = { regionId: "demo-northvale", isDemo: true as const, hasPhoto: false };
  return [
    { ...base, ...w(3), id: "demo-report-1", zoneId: "demo-northvale-z2", category: "explosion_or_impact_heard", state: "under_review", description: "[DEMO] Fictional: loud bang heard." },
    { ...base, ...w(3.5), id: "demo-report-2", zoneId: "demo-northvale-z2", category: "explosion_or_impact_heard", state: "under_review", description: null },
    { ...base, ...w(4), id: "demo-report-3", zoneId: "demo-northvale-z2", category: "aerial_object_heard", state: "under_review", description: null },
    { ...base, ...w(50), id: "demo-report-4", zoneId: "demo-northvale-z8", category: "debris_seen", state: "confirmed", description: "[DEMO] Fictional: debris in a field." },
    { ...base, ...w(30), id: "demo-report-5", zoneId: "demo-northvale-z6", category: "aerial_object_seen", state: "rejected", description: "[DEMO] Fictional: turned out to be a bird." },
    { ...base, ...w(1.5), id: "demo-report-6", zoneId: "demo-northvale-z9", category: "other", state: "under_review", description: null },
  ];
}

/** Synthetic historical counts for the statistics screen. Clearly demo. */
export function buildDemoStatsInputs(now: Date = new Date()): {
  reports: StatsInputReport[];
  incidents: StatsInputIncident[];
} {
  const reports: StatsInputReport[] = [];
  const incidents: StatsInputIncident[] = [];
  // deterministic pseudo-pattern, no randomness
  const weeklyReports = [4, 7, 2, 9, 5, 11, 6, 8, 3, 10, 5, 7];
  const weeklyIncidents = [0, 3, 0, 4, 1, 5, 3, 3, 0, 4, 2, 3];
  for (let w = 0; w < weeklyReports.length; w++) {
    const weekAnchor = now.getTime() - (w + 1) * 7 * DAY;
    for (let i = 0; i < weeklyReports[w]!; i++) {
      reports.push({ receivedAt: new Date(weekAnchor + i * 3 * HOUR).toISOString(), state: i % 3 === 0 ? "rejected" : "confirmed", isDemo: true });
    }
    for (let i = 0; i < weeklyIncidents[w]!; i++) {
      incidents.push({ confirmedAt: new Date(weekAnchor + i * 5 * HOUR).toISOString(), isDemo: true });
    }
  }
  return { reports, incidents };
}

/** Fictional guidance for demo regions. */
export const DEMO_GUIDANCE: SafetyGuidance[] = [
  {
    id: "demo-guidance-northvale",
    regionId: "demo-northvale",
    language: "en",
    title: "[DEMO] Northvale shelter guidance (fictional)",
    steps: [
      "Fictional example: when the Northvale siren sounds, go to the nearest designated shelter.",
      "Fictional example: if no shelter is near, stay in an interior room away from windows.",
      "Fictional example: wait for the all-clear from the Civil Protection Office.",
    ],
    sourceName: "Northvale Civil Protection Office (fictional)",
    issuedAt: "2026-01-01T00:00:00.000Z",
    validatedByCompetentOrg: false,
    isDemo: true,
    ...ts,
  },
];
