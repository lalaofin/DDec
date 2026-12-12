import { useState } from "react";
import { Text } from "react-native";
import { router } from "expo-router";
import { LANGUAGES, NOTIFICATION_CATEGORIES, t, type Language } from "@ddec/shared";
import { usePrefs, useRegions } from "@/lib/prefs";
import { NOTIFICATION_LABELS } from "@/lib/labels";
import { Button, Choice, H1, H2, Notice, P, Screen, s } from "@/components/ui";

export default function Onboarding() {
  const { prefs, update } = usePrefs();
  const regions = useRegions();
  const [regionId, setRegionId] = useState<string | null>(prefs.regionId);
  const [language, setLanguage] = useState<Language>(prefs.language);
  const [notifications, setNotifications] = useState(prefs.notifications);
  const L = language;

  function finish(demo: boolean) {
    update({ onboarded: true, regionId: demo ? "demo-northvale" : regionId, language, notifications });
    router.replace("/");
  }

  return (
    <Screen>
      <H1>{t(L, "onboarding.title")}</H1>
      <P>{t(L, "onboarding.intro")}</P>
      <Notice>
        <Text style={[s.p, s.bold]}>{t(L, "notice.noGuarantee")}</Text>
      </Notice>
      <H2>Where alerts come from</H2>
      <P>{t(L, "onboarding.sources")}</P>
      <H2>What we ask for and why</H2>
      <P>{t(L, "onboarding.data")}</P>
      <P>• No continuous or background location access, ever.</P>
      <P>• We never show your position, or anyone else&apos;s, on a map.</P>
      <P>• Reports are private, reviewed by moderators and only published as approximate, delayed counts.</P>

      <H2>Language</H2>
      {LANGUAGES.map((l) => (
        <Choice key={l} kind="radio" label={l === "en" ? "English" : "Français"} selected={language === l} onPress={() => setLanguage(l)} />
      ))}
      <H2>Region</H2>
      <Choice kind="radio" label="No region (general guidance only)" selected={regionId === null} onPress={() => setRegionId(null)} />
      {regions.data?.regions.map((r) => (
        <Choice key={r.id} kind="radio" label={`${r.isDemo ? "DEMO – " : ""}${r.name}`} selected={regionId === r.id} onPress={() => setRegionId(r.id)} />
      ))}
      <H2>Notifications</H2>
      {NOTIFICATION_CATEGORIES.map((c) => (
        <Choice
          key={c}
          kind="checkbox"
          label={NOTIFICATION_LABELS[c].label}
          hint={NOTIFICATION_LABELS[c].hint}
          selected={notifications[c]}
          onPress={() => setNotifications({ ...notifications, [c]: !notifications[c] })}
        />
      ))}
      <P muted>Accounts are optional. You only need one to send reports.</P>
      <Button label={t(L, "action.continue")} onPress={() => finish(false)} />
      <Button variant="secondary" label={t(L, "action.tryDemo")} onPress={() => finish(true)} />
    </Screen>
  );
}
