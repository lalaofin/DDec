import { useState } from "react";
import { Text, View } from "react-native";
import { formatDateTime, type StatsResponse } from "@ddec/shared";
import { useApi } from "@/lib/api";
import { useCurrentRegion } from "@/lib/prefs";
import { CategoryBadge, Choice, ErrorState, H1, H2, Loading, Notice, P, Screen, s } from "@/components/ui";

export default function HistoryScreen() {
  const { region } = useCurrentRegion();
  const [weeks, setWeeks] = useState(8);
  const q = useApi<StatsResponse>(region ? `/v1/stats?regionId=${encodeURIComponent(region.id)}&weeks=${weeks}` : null);
  const st = q.data?.statistics;
  return (
    <Screen>
      <H1>History</H1>
      <Notice>
        Retrospective weekly totals for the whole region only. They describe the past, do not predict anything, and cannot tell you
        whether a place is safe.
      </Notice>
      {!region && <Notice>Choose a region in Settings to see its history.</Notice>}
      {region && (
        <>
          {[4, 8, 12].map((w) => (
            <Choice key={w} kind="radio" label={`Last ${w} complete weeks`} selected={weeks === w} onPress={() => setWeeks(w)} />
          ))}
          {q.loading && !q.data && <Loading />}
          {q.error && <ErrorState error={q.error} onRetry={q.reload} fromCache={q.fromCache} />}
          {st && (
            <>
              {st.isDemo && (
                <View>
                  <CategoryBadge category="demo" />
                  <P>These statistics are synthetic demonstration figures, not real data.</P>
                </View>
              )}
              <P muted>
                {region.name}: {formatDateTime(st.periodStart)} to {formatDateTime(st.periodEnd)} (end excluded)
              </P>
              {st.buckets.map((b) => (
                <View
                  key={b.weekStart}
                  accessible
                  accessibilityLabel={`Week starting ${b.weekStart.slice(0, 10)}: ${b.reportsReceived.label} reports received, ${b.incidentsConfirmed.label} incidents confirmed`}
                  style={[s.card, { flexDirection: "row", justifyContent: "space-between" }]}
                >
                  <Text style={[s.p, s.bold]}>{b.weekStart.slice(0, 10)}</Text>
                  <Text style={s.p}>Reports: {b.reportsReceived.label}</Text>
                  <Text style={s.p}>Confirmed: {b.incidentsConfirmed.label}</Text>
                </View>
              ))}
              <P>
                Totals: {st.totals.reportsReceived.label} reports received, {st.totals.incidentsConfirmed.label} incidents confirmed.
              </P>
              <H2>How these figures are calculated</H2>
              <P>{st.method}</P>
            </>
          )}
        </>
      )}
    </Screen>
  );
}
