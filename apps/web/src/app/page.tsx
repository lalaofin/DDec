"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { bundledGuidanceFor, t, type AlertsResponse, type MetaResponse } from "@ddec/shared";
import { api, useApi } from "@/lib/api";
import { usePrefs } from "@/lib/prefs";
import { useCurrentRegion } from "@/lib/regions";
import { AlertCard } from "@/components/AlertCard";
import { Empty, ErrorState, HealthNotice, Loading } from "@/components/States";
import { GuidanceList } from "@/components/GuidanceList";

export default function Home() {
  const { prefs, user } = usePrefs();
  const { region, loading: regionLoading } = useCurrentRegion();
  const meta = useApi<MetaResponse>("/v1/meta");
  const alerts = useApi<AlertsResponse>(region ? `/v1/alerts?regionId=${encodeURIComponent(region.id)}` : null);
  const [follows, setFollows] = useState<string[]>([]);
  const L = prefs.language;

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
    <>
      <h1>{region ? `Alerts – ${region.name}` : "Alerts"}</h1>
      <p className="notice">
        <strong>{t(L, "notice.noGuarantee")}</strong>
      </p>

      {meta.error && <ErrorState error={meta.error} onRetry={meta.reload} fromCache={meta.fromCache} />}

      {liveUnavailable && (
        <>
          <HealthNotice health="not_configured" />
          <p>{t(L, "notice.liveUnavailable")}</p>
          <GuidanceList items={bundledGuidanceFor(L)} />
          {meta.data?.demoModeEnabled && (
            <p>
              Want to see how the app works? <Link href="/settings">Choose a demo region in Settings</Link> (fictional data).
            </p>
          )}
        </>
      )}

      {!region && !regionLoading && !liveUnavailable && (
        <Empty>
          No region selected. <Link href="/settings">Choose your region</Link> to see alerts.
        </Empty>
      )}

      {region && (
        <section aria-labelledby="active-h">
          <h2 id="active-h">Active alerts</h2>
          {alerts.loading && !alerts.data && <Loading />}
          {alerts.error && <ErrorState error={alerts.error} onRetry={alerts.reload} fromCache={alerts.fromCache} />}
          {alerts.data && (
            <>
              <HealthNotice
                health={alerts.data.overallHealth}
                lastSuccessAt={alerts.data.sourceStatus.map((s) => s.lastSuccessAt).filter(Boolean).sort().at(-1) ?? null}
              />
              <p className="small muted">Checked {new Date(alerts.data.fetchedAt).toISOString().slice(11, 16)} UTC.</p>
              {alerts.data.alerts.length === 0 ? (
                <Empty>{t(L, "state.empty")}</Empty>
              ) : (
                alerts.data.alerts.map((a) => (
                  <AlertCard
                    key={a.id}
                    alert={a}
                    source={alerts.data!.sources.find((s) => s.id === a.sourceId)}
                    zones={region.zones}
                    following={follows.includes(a.id)}
                    onToggleFollow={user ? () => toggleFollow(a.id) : undefined}
                  />
                ))
              )}
            </>
          )}
        </section>
      )}
    </>
  );
}
