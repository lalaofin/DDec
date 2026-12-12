import { Text, View } from "react-native";
import { MAP_STATUSES, STATUS_STYLES, formatDateTime, type MapAggregate, type Zone } from "@ddec/shared";
import { s } from "./ui";

/**
 * Zone tile layout: no basemap, no points, no user position, no movement.
 * Each tile is a single accessible element whose label reads its values.
 */
export function ZoneGrid({ zones, aggregate, isDemo }: { zones: Zone[]; aggregate: MapAggregate; isDemo: boolean }) {
  const rows = Math.max(...zones.map((z) => z.grid.row)) + 1;
  const cols = Math.max(...zones.map((z) => z.grid.col)) + 1;
  return (
    <View style={{ gap: 6 }}>
      {Array.from({ length: rows }, (_, r) => (
        <View key={r} style={{ flexDirection: "row", gap: 6 }}>
          {Array.from({ length: cols }, (_, c) => {
            const z = zones.find((x) => x.grid.row === r && x.grid.col === c);
            if (!z) return <View key={c} style={{ flex: 1 }} />;
            const cell = aggregate.cells.find((x) => x.zoneId === z.id);
            const parts = MAP_STATUSES.filter((st) => (cell?.counts[st] ?? 0) > 0).map(
              (st) => `${cell!.counts[st]} ${STATUS_STYLES[st].label}`,
            );
            const label =
              `${z.name}: ` +
              (parts.length ? parts.join(", ") : "no published information") +
              (cell?.latestBucketStart ? `. Most recent period starting ${formatDateTime(cell.latestBucketStart)}` : "") +
              (isDemo && cell?.containsDemo ? ". Demonstration data." : "");
            return (
              <View
                key={c}
                accessible
                accessibilityLabel={label}
                style={{
                  flex: 1,
                  minHeight: 96,
                  borderWidth: 2,
                  borderRadius: 6,
                  padding: 6,
                  borderColor: parts.length ? "#333" : "#bbb",
                  borderStyle: isDemo && cell?.containsDemo ? "dashed" : "solid",
                  backgroundColor: parts.length ? "#fff" : "#f6f6f6",
                }}
              >
                <Text style={[s.small, s.bold]}>{z.name}</Text>
                {MAP_STATUSES.map((st) =>
                  (cell?.counts[st] ?? 0) > 0 ? (
                    <Text key={st} style={[s.small, s.bold, { color: STATUS_STYLES[st].color }]}>
                      {STATUS_STYLES[st].symbol} {cell!.counts[st]} {STATUS_STYLES[st].short}
                    </Text>
                  ) : null,
                )}
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}
