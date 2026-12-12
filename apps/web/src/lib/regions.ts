"use client";
import type { Region, RegionsResponse } from "@ddec/shared";
import { useApi } from "./api";
import { usePrefs } from "./prefs";

export function useRegions() {
  return useApi<RegionsResponse>("/v1/regions");
}

export function useCurrentRegion(): { region: Region | null; loading: boolean } {
  const { prefs } = usePrefs();
  const regions = useRegions();
  return {
    region: regions.data?.regions.find((r) => r.id === prefs.regionId) ?? null,
    loading: regions.loading,
  };
}
