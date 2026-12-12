import { useState } from "react";
import { Text } from "react-native";
import { ALERT_TYPES, MAP_STATUSES, PERIODS, STATUS_STYLES, formatDateTime, t, type AlertType, type MapResponse, type MapStatus, type Period } from "@ddec/shared";
import { useApi } from "@/lib/api";
import { usePrefs, useCurrentRegion } from "@/lib/prefs";
import { ZoneGrid } from "@/components/ZoneGrid";
import { Choice, ErrorState, H1, H2, Loading, Notice, P, Screen, s } from "@/components/ui";

const PERIOD_LABELS: Record<Period, string> = { "24h": "Last 24 hours", "7d": "Last 7 days", "30d": "Last 30 days" };
const TYPE_LABELS: Record<AlertType, string> = {
  official_information: "Official information",
  incident: "Incidents",
  report_summary: "Reports from residents",
};

export default function MapScreen() {
  const { prefs } = usePrefs();
  const { region } = useCurrentRegion();
  const [period, setPeriod] = useState<Period>("7d");
  const [statuses, setStatuses] = useState<MapStatus[]>([...MAP_STATUSES]);
  const [types, setTypes] = useState<AlertType[]>([...ALERT_TYPES]);
  const toggle = <T,>(l: T[], v: T) => (l.includes(v) ? l.filter((x) => x !== v) : [...l, v]);
  const map = useApi<MapResponse>(
    region && statuses.length && types.length
      ? `/v1/map?regionId=${encodeURIComponent(region.id)}&period=${period}&statuses=${statuses.join(",")}&types=${types.join(",")}`
      : null,
  );

  return (
    <Screen>
      <H1>Approximate areas</H1>
      <Notice tone="warn">
        <Text style={[s.p, s.bold]}>{t(prefs.language, "notice.map")}</Text>
      </Notice>
      {!region && <Notice>Choose a region in Settings to see the map.</Notice>}
      {region && (
        <>
          <H2>Time period</H2>
          {PERIODS.map((p) => (
            <Choice key={p} kind="radio" label={PERIOD_LABELS[p]} selected={period === p} onPress={() => setPeriod(p)} />
          ))}
          <H2>Verification status</H2>
          {MAP_STATUSES.map((st) => (
            <Choice
              key={st}
              kind="checkbox"
              label={`${STATUS_STYLES[st].symbol} ${STATUS_STYLES[st].label}`}
              selected={statuses.includes(st)}
              onPress={() => setStatuses(toggle(statuses, st))}
            />
          ))}
          <H2>Type of information</H2>
          {ALERT_TYPES.map((ty) => (
            <Choice key={ty} kind="checkbox" label={TYPE_LABELS[ty]} selected={types.includes(ty)} onPress={() => setTypes(toggle(types, ty))} />
          ))}
          {(!statuses.length || !types.length) && <Notice>Select at least one status and one type.</Notice>}
          {map.loading && !map.data && <Loading />}
          {map.error && <ErrorState error={map.error} onRetry={map.reload} fromCache={map.fromCache} />}
          {map.data && (
            <>
              <ZoneGrid zones={region.zones} aggregate={map.data.aggregate} isDemo={map.data.isDemo} />
              <P muted>
                Generated {formatDateTime(map.data.aggregate.generatedAt)}. Unconfirmed reports and confirmed incidents are delayed by
                at least {map.data.aggregate.policy.underReviewDelayMinutes} minutes and unconfirmed reports appear only when at least{" "}
                {map.data.aggregate.policy.minReportsPerCell} exist for an area.
              </P>
            </>
          )}
        </>
      )}
    </Screen>
  );
}
