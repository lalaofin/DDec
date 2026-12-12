"use client";
import Link from "next/link";
import { useState } from "react";
import { formatDateTime, type StatsResponse } from "@ddec/shared";
import { useApi } from "@/lib/api";
import { useCurrentRegion } from "@/lib/regions";
import { CategoryBadge } from "@/components/StatusBadge";
import { Empty, ErrorState, Loading } from "@/components/States";

export default function HistoryPage() {
  const { region, loading } = useCurrentRegion();
  const [weeks, setWeeks] = useState(8);
  const s = useApi<StatsResponse>(region ? `/v1/stats?regionId=${encodeURIComponent(region.id)}&weeks=${weeks}` : null);
  const st = s.data?.statistics;
  const max = st ? Math.max(1, ...st.buckets.map((b) => Math.max(b.reportsReceived.value ?? 0, b.incidentsConfirmed.value ?? 0))) : 1;

  return (
    <>
      <h1>History</h1>
      <p className="notice">
        Retrospective weekly totals for the whole region only. These figures describe the past; they do not predict anything and
        cannot tell you whether a place is safe.
      </p>
      {!region && !loading && (
        <Empty>
          <Link href="/settings">Choose a region</Link> to see its history.
        </Empty>
      )}
      {region && (
        <>
          <label htmlFor="weeks">Period</label>
          <select id="weeks" value={weeks} onChange={(e) => setWeeks(Number(e.target.value))}>
            <option value={4}>Last 4 complete weeks</option>
            <option value={8}>Last 8 complete weeks</option>
            <option value={12}>Last 12 complete weeks</option>
          </select>
          {s.loading && !s.data && <Loading />}
          {s.error && <ErrorState error={s.error} onRetry={s.reload} fromCache={s.fromCache} />}
          {st && (
            <>
              {st.isDemo && (
                <p>
                  <CategoryBadge category="demo" /> These statistics are synthetic demonstration figures, not real data.
                </p>
              )}
              <table className="data-table">
                <caption>
                  {region.name}: {formatDateTime(st.periodStart)} to {formatDateTime(st.periodEnd)} (end excluded)
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Week starting</th>
                    <th scope="col">Reports received</th>
                    <th scope="col">Incidents confirmed</th>
                  </tr>
                </thead>
                <tbody>
                  {st.buckets.map((b) => (
                    <tr key={b.weekStart}>
                      <th scope="row">{b.weekStart.slice(0, 10)}</th>
                      <td>
                        <span className="bar" style={{ width: `${((b.reportsReceived.value ?? 0) / max) * 8}rem` }} aria-hidden="true" />{" "}
                        {b.reportsReceived.label}
                      </td>
                      <td>
                        <span
                          className="bar bar-confirmed"
                          style={{ width: `${((b.incidentsConfirmed.value ?? 0) / max) * 8}rem` }}
                          aria-hidden="true"
                        />{" "}
                        {b.incidentsConfirmed.label}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <th scope="row">Total</th>
                    <td>{st.totals.reportsReceived.label}</td>
                    <td>{st.totals.incidentsConfirmed.label}</td>
                  </tr>
                </tfoot>
              </table>
              <h2>How these figures are calculated</h2>
              <p>{st.method}</p>
              <p>
                Source: reports sent through this app and incidents confirmed by competent sources configured for this region.
                Area: the whole region. No external statistics are used.
              </p>
            </>
          )}
        </>
      )}
    </>
  );
}
