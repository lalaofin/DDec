import { Stack } from "expo-router";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { PrefsProvider } from "@/lib/prefs";

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <PrefsProvider>
        <StatusBar style="dark" />
        <Stack>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="onboarding" options={{ title: "Welcome", headerBackVisible: false }} />
          <Stack.Screen name="account" options={{ title: "Account" }} />
          <Stack.Screen name="listen" options={{ title: "Listening (experimental)" }} />
        </Stack>
      </PrefsProvider>
    </SafeAreaProvider>
  );
}
