import { Text, View } from "react-native";
import { SEVERITY_LABELS, formatDateTime, statusToDisplayCategory, type Alert, type AlertSource, type Zone } from "@ddec/shared";
import { Button, CategoryBadge, Notice, s } from "./ui";

export function AlertCard({
  alert,
  source,
  zones,
  following,
  onToggleFollow,
}: {
  alert: Alert;
  source?: AlertSource;
  zones: Zone[];
  following?: boolean;
  onToggleFollow?: () => void;
}) {
  const cat = statusToDisplayCategory(alert.status, false);
  const areas = alert.zoneIds.map((id) => zones.find((z) => z.id === id)?.name ?? "Unknown area").join(", ");
  return (
    <View style={[s.card, alert.isDemo && s.cardDemo]}>
      <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
        {alert.isDemo && <CategoryBadge category="demo" />}
        {cat && <CategoryBadge category={cat} />}
      </View>
      <Text style={s.h2} accessibilityRole="header">
        {alert.title}
      </Text>
      <Text style={s.p}>{alert.body}</Text>
      <Text style={s.p}>
        <Text style={s.bold}>Approximate area: </Text>
        {areas}
      </Text>
      <Text style={s.p}>
        <Text style={s.bold}>Level: </Text>
        {SEVERITY_LABELS[alert.severity]}
      </Text>
      <Text style={s.p}>
        <Text style={s.bold}>Source: </Text>
        {source?.name ?? alert.sourceId}
      </Text>
      <Text style={s.p}>
        <Text style={s.bold}>Published: </Text>
        {formatDateTime(alert.publishedAt)}
      </Text>
      <Text style={s.p}>
        <Text style={s.bold}>Last update: </Text>
        {formatDateTime(alert.updatedAt)}
      </Text>
      {alert.status === "unconfirmed" && <Notice tone="warn">This information has not been confirmed. Do not treat it as fact.</Notice>}
      {alert.officialGuidance ? (
        <Notice>
          <Text style={s.p}>
            <Text style={s.bold}>Official guidance: </Text>
            {alert.officialGuidance}
          </Text>
        </Notice>
      ) : null}
      {onToggleFollow && (
        <Button
          variant="secondary"
          label={following ? "Stop following this alert" : "Follow updates to this alert"}
          onPress={onToggleFollow}
        />
      )}
    </View>
  );
}
