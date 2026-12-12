import { useEffect, useState } from "react";
import { Linking, Share, Text } from "react-native";
import { Link } from "expo-router";
import * as Notifications from "expo-notifications";
import * as Location from "expo-location";
import { DEMO_SOURCES, LANGUAGES, NOTIFICATION_CATEGORIES, type ExportResponse, type MetaResponse } from "@ddec/shared";
import { api, useApi } from "@/lib/api";
import { usePrefs, useRegions } from "@/lib/prefs";
import { NOTIFICATION_LABELS } from "@/lib/labels";
import { Button, Choice, ErrorState, H1, H2, Notice, P, Screen, s } from "@/components/ui";

export default function SettingsScreen() {
  const { prefs, update, user, setUser, signOut } = usePrefs();
  const regions = useRegions();
  const meta = useApi<MetaResponse>("/v1/meta");
  const [notifPerm, setNotifPerm] = useState("unknown");
  const [locPerm, setLocPerm] = useState("unknown");
  const [msg, setMsg] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    Notifications.getPermissionsAsync().then((p) => setNotifPerm(p.status)).catch(() => {});
    Location.getForegroundPermissionsAsync().then((p) => setLocPerm(p.status)).catch(() => {});
  }, []);

  async function exportData() {
    const data = await api<ExportResponse>("/v1/me/export");
    await Share.share({ message: JSON.stringify(data, null, 2), title: "My data" });
  }

  async function deleteAccount() {
    await api("/v1/me", { method: "DELETE" });
    await signOut();
    setUser(null);
    setConfirmDelete(false);
    setMsg("Your account and all your reports were deleted.");
  }

  return (
    <Screen>
      <H1>Settings</H1>
      {msg && <Notice>{msg}</Notice>}

      <H2>Region</H2>
      {regions.error && <ErrorState error={regions.error} onRetry={regions.reload} fromCache={regions.fromCache} />}
      <Choice kind="radio" label="No region (general guidance only)" selected={prefs.regionId === null} onPress={() => update({ regionId: null })} />
      {regions.data?.regions.map((r) => (
        <Choice
          key={r.id}
          kind="radio"
          label={`${r.isDemo ? "DEMO – " : ""}${r.name}`}
          selected={prefs.regionId === r.id}
          onPress={() => update({ regionId: r.id })}
        />
      ))}

      <H2>Language</H2>
      {LANGUAGES.map((l) => (
        <Choice key={l} kind="radio" label={l === "en" ? "English" : "Français"} selected={prefs.language === l} onPress={() => update({ language: l })} />
      ))}

      <H2>Notifications</H2>
      <P>System permission: {notifPerm}</P>
      {notifPerm !== "granted" && (
        <Button
          variant="secondary"
          label="Allow notifications"
          onPress={async () => setNotifPerm((await Notifications.requestPermissionsAsync()).status)}
        />
      )}
      {NOTIFICATION_CATEGORIES.map((c) => (
        <Choice
          key={c}
          kind="checkbox"
          label={NOTIFICATION_LABELS[c].label}
          hint={NOTIFICATION_LABELS[c].hint}
          selected={prefs.notifications[c]}
          onPress={() => update({ notifications: { ...prefs.notifications, [c]: !prefs.notifications[c] } })}
        />
      ))}
      <P muted>Push delivery requires a provider configured on the server. Until then, preferences are saved but nothing is sent.</P>

      <H2>Location</H2>
      <P>
        Permission: {locPerm}. The app never uses background or continuous location. It only asks when you tap &quot;Use my
        approximate location once&quot; in a report, converts it to a broad area on the phone, and discards it.
      </P>
      <Button variant="secondary" label="Open system settings to change permissions" onPress={() => Linking.openSettings()} />

      <H2>Listening feature (experimental)</H2>
      <P>
        Off by default. Status: {prefs.acousticCueEnabled ? "allowed by you" : "off"}. Audio is analysed on the phone only while the
        Listening screen is open. Nothing is recorded or uploaded.
      </P>
      <Link href="/listen" style={[s.p, { color: "#0B4F8A", textDecorationLine: "underline" }]}>
        Open the listening feature
      </Link>

      <H2>Sources used</H2>
      {meta.data && (
        <>
          {!meta.data.liveSourcesConfigured && <P>No authorised live alert source is configured. Live alerts are unavailable.</P>}
          {meta.data.demoModeEnabled && DEMO_SOURCES.map((x) => <P key={x.id}>DEMO: {x.name} – {x.provenance}</P>)}
          <P>General safety guidance bundled with the app (pending validation by a competent organisation).</P>
        </>
      )}

      <H2>Account and your data</H2>
      {user ? (
        <>
          <P>Signed in as {user.email}.</P>
          <Button variant="secondary" label="Export my data" onPress={exportData} />
          <Button variant="secondary" label="Sign out" onPress={signOut} />
          <Button variant="danger" label="Delete my account" onPress={() => setConfirmDelete(true)} />
          {confirmDelete && (
            <Notice tone="error">
              <Text style={[s.p, s.bold]}>Delete your account and all your reports permanently? This cannot be undone.</Text>
              <Button variant="danger" label="Yes, delete everything" onPress={deleteAccount} />
              <Button variant="secondary" label="Cancel" onPress={() => setConfirmDelete(false)} />
            </Notice>
          )}
        </>
      ) : (
        <Link href="/account" style={[s.p, { color: "#0B4F8A", textDecorationLine: "underline" }]}>
          Sign in or create an account (only needed to send reports)
        </Link>
      )}

      <H2>Data retention and map limits</H2>
      {meta.data && <P>{meta.data.retention.summary}</P>}
      <P>
        The map only shows broad areas and counts. Unconfirmed reports appear only when at least 3 exist for an area, after a delay of
        at least one hour. It never shows people, precise places, trajectories or real-time movement, and may be incomplete.
      </P>
    </Screen>
  );
}
