"use client";
import { t, type GuidanceResponse } from "@ddec/shared";
import { useApi } from "@/lib/api";
import { usePrefs } from "@/lib/prefs";
import { GuidanceList } from "@/components/GuidanceList";
import { ErrorState, Loading } from "@/components/States";
import { bundledGuidanceFor } from "@ddec/shared";

export default function GuidancePage() {
  const { prefs } = usePrefs();
  const q = `/v1/guidance?language=${prefs.language}${prefs.regionId ? `&regionId=${encodeURIComponent(prefs.regionId)}` : ""}`;
  const g = useApi<GuidanceResponse>(q);
  // Bundled guidance is always available, even offline.
  const items = g.data?.guidance ?? bundledGuidanceFor(prefs.language);
  return (
    <>
      <h1>{t(prefs.language, "nav.guidance")}</h1>
      <p className="notice">
        <strong>Always follow instructions from official authorities and emergency services first.</strong> Take shelter, move away
        from danger, and never approach, touch, pick up or try to disable a device or debris.
      </p>
      {g.loading && !g.data && <Loading />}
      {g.error && <ErrorState error={g.error} onRetry={g.reload} fromCache={g.fromCache} />}
      {g.data && !g.data.regionSpecificAvailable && (
        <p className="notice">No guidance validated for your region is available yet. The guidance below is general.</p>
      )}
      <GuidanceList items={items} />
    </>
  );
}
