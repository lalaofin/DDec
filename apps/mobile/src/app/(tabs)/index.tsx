import { useEffect, useState } from "react";
import { Link } from "expo-router";
import { bundledGuidanceFor, t, type AlertsResponse, type MetaResponse } from "@ddec/shared";
import { api, useApi } from "@/lib/api";
import { usePrefs, useCurrentRegion } from "@/lib/prefs";
import { AlertCard } from "@/components/AlertCard";
import { GuidanceList } from "@/components/GuidanceList";
import { ErrorState, H1, H2, HealthNotice, Loading, Notice, P, Screen, s } from "@/components/ui";
import { Text } from "react-native";

export default function Home() {
  const { prefs, user } = usePrefs();
  const { region, loading } = useCurrentRegion();
  const L = prefs.language;
  const meta = useApi<MetaResponse>("/v1/meta");
  const alerts = useApi<AlertsResponse>(region ? `/v1/alerts?regionId=${encodeURIComponent(region.id)}` : null);
  const [follows, setFollows] = useState<string[]>([]);

  useEffect(() => {
    if (user) api<{ alertIds: string[] }>("/v1/me/follows").then((r) => setFollows(r.alertIds)).catch(() => {});
  }, [user]);

  async function toggleFollow(id: string) {
    const on = follows.includes(id);
    await api(`/v1/me/follows/${encodeURIComponent(id)}`, { method: on ? "DELETE" : "PUT" }).catch(() => {});
    setFollows((f) => (on ? f.filter((x) => x !== id) : [...f, id]));
  }

  const liveUnavailable = meta.data && !meta.data.liveSourcesConfigured && !region?.isDemo;

  return (
    <Screen>
      <H1>{region ? `Alerts – ${region.name}` : "Alerts"}</H1>
      <Notice>
        <Text style={[s.p, s.bold]}>{t(L, "notice.noGuarantee")}</Text>
      </Notice>
      {meta.error && <ErrorState error={meta.error} onRetry={meta.reload} fromCache={meta.fromCache} />}
      {liveUnavailable && (
        <>
          <HealthNotice health="not_configured" />
          <P>{t(L, "notice.liveUnavailable")}</P>
          <GuidanceList items={bundledGuidanceFor(L)} />
        </>
      )}
      {!region && !loading && !liveUnavailable && (
        <Notice>
          <Link href="/settings" style={[s.p, { color: "#0B4F8A", textDecorationLine: "underline" }]}>
            Choose your region to see alerts
          </Link>
        </Notice>
      )}
      {region && (
        <>
          <H2>Active alerts</H2>
          {alerts.loading && !alerts.data && <Loading />}
          {alerts.error && <ErrorState error={alerts.error} onRetry={alerts.reload} fromCache={alerts.fromCache} />}
          {alerts.data && (
            <>
              <HealthNotice
                health={alerts.data.overallHealth}
                lastSuccessAt={alerts.data.sourceStatus.map((x) => x.lastSuccessAt).filter(Boolean).sort().at(-1) ?? null}
              />
              {alerts.data.alerts.length === 0 ? (
                <Notice>{t(L, "state.empty")}</Notice>
              ) : (
                alerts.data.alerts.map((a) => (
                  <AlertCard
                    key={a.id}
                    alert={a}
                    source={alerts.data!.sources.find((x) => x.id === a.sourceId)}
                    zones={region.zones}
                    following={follows.includes(a.id)}
                    onToggleFollow={user ? () => toggleFollow(a.id) : undefined}
                  />
                ))
              )}
            </>
          )}
        </>
      )}
    </Screen>
  );
}
