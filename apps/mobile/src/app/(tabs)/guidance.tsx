import { Text } from "react-native";
import { bundledGuidanceFor, t, type GuidanceResponse } from "@ddec/shared";
import { useApi } from "@/lib/api";
import { usePrefs } from "@/lib/prefs";
import { GuidanceList } from "@/components/GuidanceList";
import { ErrorState, H1, Loading, Notice, Screen, s } from "@/components/ui";

export default function GuidanceScreen() {
  const { prefs } = usePrefs();
  const g = useApi<GuidanceResponse>(
    `/v1/guidance?language=${prefs.language}${prefs.regionId ? `&regionId=${encodeURIComponent(prefs.regionId)}` : ""}`,
  );
  return (
    <Screen>
      <H1>{t(prefs.language, "nav.guidance")}</H1>
      <Notice>
        <Text style={[s.p, s.bold]}>
          Always follow official authorities and emergency services first. Take shelter, move away from danger, and never approach,
          touch, pick up or try to disable a device or debris.
        </Text>
      </Notice>
      {g.loading && !g.data && <Loading />}
      {g.error && <ErrorState error={g.error} onRetry={g.reload} fromCache={g.fromCache} />}
      {g.data && !g.data.regionSpecificAvailable && (
        <Notice>No guidance validated for your region is available yet. The guidance below is general.</Notice>
      )}
      <GuidanceList items={g.data?.guidance ?? bundledGuidanceFor(prefs.language)} />
    </Screen>
  );
}
