import { Redirect } from "expo-router";
import { Tabs } from "expo-router/js-tabs";
import { Text } from "react-native";
import { t, type MessageKey } from "@ddec/shared";
import { usePrefs } from "@/lib/prefs";

const TABS: { name: string; key: MessageKey; icon: string }[] = [
  { name: "index", key: "nav.home", icon: "⚠" },
  { name: "map", key: "nav.map", icon: "▦" },
  { name: "report", key: "nav.report", icon: "✎" },
  { name: "guidance", key: "nav.guidance", icon: "☂" },
  { name: "history", key: "nav.stats", icon: "▤" },
  { name: "settings", key: "nav.settings", icon: "⚙" },
];

export default function TabsLayout() {
  const { prefs, ready } = usePrefs();
  if (ready && !prefs.onboarded) return <Redirect href="/onboarding" />;
  return (
    <Tabs screenOptions={{ tabBarActiveTintColor: "#0B4F8A", tabBarInactiveTintColor: "#555", tabBarLabelStyle: { fontSize: 12, lineHeight: 16 }, tabBarStyle: { minHeight: 64 } }}>
      {TABS.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{
            title: t(prefs.language, tab.key),
            tabBarAccessibilityLabel: t(prefs.language, tab.key),
            tabBarIcon: ({ color }) => (
              <Text style={{ color, fontSize: 18, lineHeight: 22 }} importantForAccessibility="no">
                {tab.icon}
              </Text>
            ),
          }}
        />
      ))}
    </Tabs>
  );
}
