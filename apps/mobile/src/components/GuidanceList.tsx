import { Text, View } from "react-native";
import { formatDateTime, type SafetyGuidance } from "@ddec/shared";
import { CategoryBadge, s } from "./ui";

export function GuidanceList({ items }: { items: SafetyGuidance[] }) {
  return (
    <>
      {items.map((g) => (
        <View key={g.id} style={[s.card, g.isDemo && s.cardDemo]}>
          {g.isDemo && <CategoryBadge category="demo" />}
          <Text style={s.h2} accessibilityRole="header">
            {g.title}
          </Text>
          {g.steps.map((st, i) => (
            <Text key={i} style={s.p}>
              {i + 1}. {st}
            </Text>
          ))}
          <Text style={[s.small, s.muted]}>Source: {g.sourceName}</Text>
          <Text style={[s.small, s.muted]}>Date: {g.issuedAt ? formatDateTime(g.issuedAt) : "Not dated by a source"}</Text>
          <Text style={[s.small, s.muted]}>
            {g.regionId ? "Specific to this region" : "General guidance – not specific to your region"}
          </Text>
          <Text style={[s.small, s.muted]}>
            {g.validatedByCompetentOrg ? "Validated by a competent organisation" : "Not yet validated by a competent organisation"}
          </Text>
        </View>
      ))}
    </>
  );
}
