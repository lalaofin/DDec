import type { ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View, type AccessibilityRole } from "react-native";
import { STATUS_STYLES, SOURCE_HEALTH_LABELS, formatDateTime, t, type DisplayCategory, type SourceHealth } from "@ddec/shared";
import { usePrefs, useCurrentRegion } from "@/lib/prefs";
import type { ApiRequestError } from "@/lib/api";

/** Text uses system font scaling (allowFontScaling defaults to true) so larger text settings apply. */

export function Screen({ children }: { children: ReactNode }) {
  const { region } = useCurrentRegion();
  const { prefs } = usePrefs();
  return (
    <ScrollView contentContainerStyle={s.screen} keyboardShouldPersistTaps="handled">
      {region?.isDemo && (
        <View style={s.demoBanner} accessibilityRole="text">
          <Text style={s.demoText}>◇ {t(prefs.language, "demo.banner")}</Text>
        </View>
      )}
      {children}
    </ScrollView>
  );
}

export const H1 = ({ children }: { children: ReactNode }) => (
  <Text style={s.h1} accessibilityRole="header">
    {children}
  </Text>
);
export const H2 = ({ children }: { children: ReactNode }) => (
  <Text style={s.h2} accessibilityRole="header">
    {children}
  </Text>
);
export const P = ({ children, muted }: { children: ReactNode; muted?: boolean }) => (
  <Text style={[s.p, muted && s.muted]}>{children}</Text>
);

export function Notice({ children, tone = "info" }: { children: ReactNode; tone?: "info" | "warn" | "error" }) {
  return (
    <View style={[s.notice, tone === "warn" && s.noticeWarn, tone === "error" && s.noticeError]} accessibilityRole={tone === "info" ? undefined : "alert"}>
      {typeof children === "string" ? <Text style={s.p}>{children}</Text> : children}
    </View>
  );
}

export function Button({
  label,
  onPress,
  variant = "primary",
  disabled,
  hint,
}: {
  label: string;
  onPress: () => void;
  variant?: "primary" | "secondary" | "danger";
  disabled?: boolean;
  hint?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [s.btn, variant === "secondary" && s.btnSecondary, variant === "danger" && s.btnDanger, (pressed || disabled) && { opacity: 0.7 }]}
    >
      <Text style={[s.btnText, variant === "secondary" && { color: "#0B4F8A" }]}>{label}</Text>
    </Pressable>
  );
}

export function Choice({
  label,
  hint,
  selected,
  onPress,
  kind,
}: {
  label: string;
  hint?: string;
  selected: boolean;
  onPress: () => void;
  kind: "radio" | "checkbox";
}) {
  const role: AccessibilityRole = kind === "radio" ? "radio" : "checkbox";
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={role}
      accessibilityState={kind === "radio" ? { selected } : { checked: selected }}
      accessibilityLabel={label}
      accessibilityHint={hint}
      style={s.choice}
    >
      <Text style={s.choiceMark} importantForAccessibility="no">
        {kind === "radio" ? (selected ? "◉" : "○") : selected ? "☑" : "☐"}
      </Text>
      <View style={{ flex: 1 }}>
        <Text style={s.p}>{label}</Text>
        {hint ? <Text style={[s.small, s.muted]}>{hint}</Text> : null}
      </View>
    </Pressable>
  );
}

export function CategoryBadge({ category }: { category: DisplayCategory }) {
  const st = STATUS_STYLES[category];
  return (
    <View style={[s.badge, { borderColor: st.color, borderStyle: category === "demo" ? "dashed" : category === "under_review" ? "dotted" : "solid" }]}>
      <Text style={[s.badgeText, { color: st.color }]}>
        {st.symbol} {st.label}
      </Text>
    </View>
  );
}

export function Loading() {
  const { prefs } = usePrefs();
  return (
    <Text style={s.muted} accessibilityLiveRegion="polite">
      {t(prefs.language, "state.loading")}
    </Text>
  );
}

export function ErrorState({ error, onRetry, fromCache }: { error: ApiRequestError; onRetry: () => void; fromCache?: boolean }) {
  return (
    <Notice tone="error">
      <Text style={s.p}>
        <Text style={s.bold}>{fromCache ? "Showing saved information. " : "Information unavailable. "}</Text>
        {error.message}
        {fromCache ? " What you see may be out of date." : ""}
      </Text>
      <Button label="Retry" variant="secondary" onPress={onRetry} />
    </Notice>
  );
}

export function HealthNotice({ health, lastSuccessAt }: { health: SourceHealth; lastSuccessAt?: string | null }) {
  const h = SOURCE_HEALTH_LABELS[health];
  return (
    <Notice tone={health === "ok" ? "info" : "warn"}>
      <Text style={s.p}>
        <Text style={s.bold}>
          {health === "ok" ? "✔" : health === "stale" ? "⏱" : "⚠"} Data status: {h.label}.{" "}
        </Text>
        {h.detail}
        {lastSuccessAt ? ` Last update received: ${formatDateTime(lastSuccessAt)}.` : ""}
      </Text>
    </Notice>
  );
}

export const s = StyleSheet.create({
  screen: { padding: 16, paddingBottom: 48, gap: 8 },
  h1: { fontSize: 26, fontWeight: "700", marginVertical: 8, color: "#111" },
  h2: { fontSize: 20, fontWeight: "700", marginTop: 16, marginBottom: 4, color: "#111" },
  p: { fontSize: 16, lineHeight: 24, color: "#111" },
  small: { fontSize: 14 },
  muted: { color: "#555" },
  bold: { fontWeight: "700" },
  notice: { borderLeftWidth: 5, borderLeftColor: "#767676", backgroundColor: "#f3f3f3", padding: 12, marginVertical: 8, gap: 8 },
  noticeWarn: { borderLeftColor: "#8A5A00", backgroundColor: "#fff4d6" },
  noticeError: { borderLeftColor: "#A4000F", backgroundColor: "#fde8ea" },
  demoBanner: { borderWidth: 3, borderStyle: "dashed", borderColor: "#4A4A4A", padding: 10, backgroundColor: "#eee" },
  demoText: { fontWeight: "700", textAlign: "center", color: "#222", fontSize: 16 },
  btn: { minHeight: 48, justifyContent: "center", paddingHorizontal: 16, borderRadius: 6, backgroundColor: "#0B4F8A", borderWidth: 2, borderColor: "#0B4F8A", marginVertical: 4 },
  btnSecondary: { backgroundColor: "#fff" },
  btnDanger: { backgroundColor: "#A4000F", borderColor: "#A4000F" },
  btnText: { color: "#fff", fontWeight: "700", fontSize: 16, textAlign: "center" },
  choice: { flexDirection: "row", alignItems: "flex-start", gap: 10, minHeight: 48, paddingVertical: 8 },
  choiceMark: { fontSize: 22, width: 28, color: "#111" },
  badge: { alignSelf: "flex-start", borderWidth: 2, borderRadius: 4, paddingHorizontal: 8, paddingVertical: 2, marginRight: 6, marginBottom: 4, backgroundColor: "#fff" },
  badgeText: { fontWeight: "700", fontSize: 14 },
  card: { borderWidth: 2, borderColor: "#767676", borderRadius: 8, padding: 12, marginVertical: 8, gap: 4 },
  cardDemo: { borderStyle: "dashed", backgroundColor: "#fafafa" },
  input: { borderWidth: 2, borderColor: "#767676", borderRadius: 4, padding: 10, fontSize: 16, minHeight: 48, color: "#111" },
  label: { fontSize: 16, fontWeight: "700", marginTop: 12 },
});
