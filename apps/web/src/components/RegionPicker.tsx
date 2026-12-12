"use client";
import { useRegions } from "@/lib/regions";
import { Loading, ErrorState } from "./States";

export function RegionPicker({ value, onChange }: { value: string | null; onChange: (id: string | null) => void }) {
  const regions = useRegions();
  if (regions.loading && !regions.data) return <Loading label="Loading regions…" />;
  return (
    <div>
      {regions.error && <ErrorState error={regions.error} onRetry={regions.reload} fromCache={regions.fromCache} />}
      <label htmlFor="region">
        Country or region
        <span className="hint">Used only to choose which alerts and guidance to show. You can change it at any time.</span>
      </label>
      <select id="region" value={value ?? ""} onChange={(e) => onChange(e.target.value || null)}>
        <option value="">No region selected (general guidance only)</option>
        {regions.data?.regions.map((r) => (
          <option key={r.id} value={r.id}>
            {r.isDemo ? "DEMO – " : ""}
            {r.name}
          </option>
        ))}
      </select>
      {regions.data && regions.data.regions.every((r) => r.isDemo) && (
        <p className="notice small">
          No real region is configured on this server yet. Only fictional demo regions are available.
        </p>
      )}
    </div>
  );
}
