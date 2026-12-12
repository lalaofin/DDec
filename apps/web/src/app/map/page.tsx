"use client";
import Link from "next/link";
import { useState } from "react";
import {
  ALERT_TYPES,
  MAP_STATUSES,
  PERIODS,
  STATUS_STYLES,
  formatDateTime,
  t,
  type AlertType,
  type MapResponse,
  type MapStatus,
  type Period,
} from "@ddec/shared";
import { useApi } from "@/lib/api";
import { usePrefs } from "@/lib/prefs";
import { useCurrentRegion } from "@/lib/regions";
import { ZoneGrid, MapLegend } from "@/components/ZoneGrid";
import { Empty, ErrorState, Loading } from "@/components/States";

const PERIOD_LABELS: Record<Period, string> = { "24h": "Last 24 hours", "7d": "Last 7 days", "30d": "Last 30 days" };
const TYPE_LABELS: Record<AlertType, string> = {
  official_information: "Official information",
  incident: "Incidents",
  report_summary: "Reports from residents",
};

export default function MapPage() {
  const { prefs } = usePrefs();
  const { region, loading } = useCurrentRegion();
  const [period, setPeriod] = useState<Period>("7d");
  const [statuses, setStatuses] = useState<MapStatus[]>([...MAP_STATUSES]);
  const [types, setTypes] = useState<AlertType[]>([...ALERT_TYPES]);

  const qs =
    region && statuses.length && types.length
      ? `/v1/map?regionId=${encodeURIComponent(region.id)}&period=${period}&statuses=${statuses.join(",")}&types=${types.join(",")}`
      : null;
  const map = useApi<MapResponse>(qs);

  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  return (
    <>
      <h1>Map of approximate areas</h1>
      <p className="notice">
        <strong>{t(prefs.language, "notice.map")}</strong>
      </p>
      {!region && !loading && (
        <Empty>
          <Link href="/settings">Choose a region</Link> to see the map.
        </Empty>
      )}
      {region && (
        <>
          <form className="filters" aria-label="Map filters" onSubmit={(e) => e.preventDefault()}>
            <fieldset>
              <legend>Time period</legend>
              {PERIODS.map((p) => (
                <label key={p}>
                  <input type="radio" name="period" checked={period === p} onChange={() => setPeriod(p)} />
                  {PERIOD_LABELS[p]}
                </label>
              ))}
            </fieldset>
            <fieldset>
              <legend>Verification status</legend>
              {MAP_STATUSES.map((s) => (
                <label key={s}>
                  <input type="checkbox" checked={statuses.includes(s)} onChange={() => setStatuses(toggle(statuses, s))} />
                  <span aria-hidden="true">{STATUS_STYLES[s].symbol} </span>
                  {STATUS_STYLES[s].label}
                </label>
              ))}
            </fieldset>
            <fieldset>
              <legend>Type of information</legend>
              {ALERT_TYPES.map((ty) => (
                <label key={ty}>
                  <input type="checkbox" checked={types.includes(ty)} onChange={() => setTypes(toggle(types, ty))} />
                  {TYPE_LABELS[ty]}
                </label>
              ))}
            </fieldset>
          </form>

          {(!statuses.length || !types.length) && <Empty>Select at least one status and one type.</Empty>}
          {map.loading && !map.data && <Loading />}
          {map.error && <ErrorState error={map.error} onRetry={map.reload} fromCache={map.fromCache} />}
          {map.data && (
            <>
              <MapLegend isDemo={map.data.isDemo} />
              <ZoneGrid zones={region.zones} aggregate={map.data.aggregate} isDemo={map.data.isDemo} />
              <p className="small muted">
                Generated {formatDateTime(map.data.aggregate.generatedAt)}. Unconfirmed reports and confirmed incidents are
                delayed by at least {map.data.aggregate.policy.underReviewDelayMinutes} minutes (included up to{" "}
                {formatDateTime(map.data.aggregate.dataUpTo.under_review)}). Unconfirmed reports are shown only when at least{" "}
                {map.data.aggregate.policy.minReportsPerCell} exist for an area. Times are grouped into{" "}
                {map.data.aggregate.policy.timeBucketHours}-hour windows.
              </p>
            </>
          )}
        </>
      )}
    </>
  );
}
