"use client";
import { MAP_STATUSES, STATUS_STYLES, formatDateTime, type MapAggregate, type MapStatus, type Zone } from "@ddec/shared";

/**
 * Aggregated "map": a simplified tile layout of coarse zones. It has no
 * basemap, no points, no user position and no movement. Every value shown
 * in a tile is also in the table below it for assistive technologies.
 */
export function ZoneGrid({ zones, aggregate, isDemo }: { zones: Zone[]; aggregate: MapAggregate; isDemo: boolean }) {
  const cols = Math.max(...zones.map((z) => z.grid.col)) + 1;
  const cellFor = (id: string) => aggregate.cells.find((c) => c.zoneId === id);
  const total = (id: string) => {
    const c = cellFor(id);
    return c ? c.counts.official + c.counts.confirmed + c.counts.under_review : 0;
  };

  return (
    <div>
      <div
        className="zone-grid"
        style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
        aria-hidden="true"
        data-testid="zone-grid"
      >
        {zones.map((z) => {
          const c = cellFor(z.id);
          return (
            <div
              key={z.id}
              className={`zone ${total(z.id) > 0 ? "zone-active" : ""} ${isDemo && c?.containsDemo ? "zone-demo" : ""}`}
              style={{ gridColumn: z.grid.col + 1, gridRow: z.grid.row + 1 }}
            >
              <div className="zone-name">{z.name}</div>
              {MAP_STATUSES.map((s) =>
                c && c.counts[s] > 0 ? (
                  <div key={s} className={`zone-count zone-${s}`} style={{ color: STATUS_STYLES[s].color }}>
                    {STATUS_STYLES[s].symbol} {c.counts[s]} {STATUS_STYLES[s].short}
                  </div>
                ) : null,
              )}
              {total(z.id) === 0 && <div className="muted small">No published information</div>}
            </div>
          );
        })}
      </div>

      <table className="data-table">
        <caption>
          Information per area{isDemo ? " (DEMO – fictional data)" : ""}. Areas without published information are listed with zero.
        </caption>
        <thead>
          <tr>
            <th scope="col">Area</th>
            {MAP_STATUSES.map((s: MapStatus) => (
              <th scope="col" key={s}>
                {STATUS_STYLES[s].label}
              </th>
            ))}
            <th scope="col">Most recent period</th>
          </tr>
        </thead>
        <tbody>
          {zones.map((z) => {
            const c = cellFor(z.id);
            return (
              <tr key={z.id}>
                <th scope="row">{z.name}</th>
                {MAP_STATUSES.map((s) => (
                  <td key={s}>{c?.counts[s] ?? 0}</td>
                ))}
                <td>{c?.latestBucketStart ? `${formatDateTime(c.latestBucketStart)} (${aggregate.policy.timeBucketHours} h window)` : "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function MapLegend({ isDemo }: { isDemo: boolean }) {
  return (
    <ul className="legend" aria-label="Legend">
      {MAP_STATUSES.map((s) => (
        <li key={s}>
          <span className={`legend-swatch zone-${s}`} style={{ borderColor: STATUS_STYLES[s].color }} aria-hidden="true">
            {STATUS_STYLES[s].symbol}
          </span>
          {STATUS_STYLES[s].label}
        </li>
      ))}
      {isDemo && (
        <li>
          <span className="legend-swatch zone-demo" aria-hidden="true">
            {STATUS_STYLES.demo.symbol}
          </span>
          {STATUS_STYLES.demo.label}
        </li>
      )}
    </ul>
  );
}
