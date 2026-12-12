import type { SourceHealth } from "./types";
import { MINUTE, toDate } from "./time";

export interface FreshnessPolicy {
  staleAfterMinutes: number;
  unavailableAfterMinutes: number;
}

export const DEFAULT_FRESHNESS: FreshnessPolicy = {
  staleAfterMinutes: 30,
  unavailableAfterMinutes: 180,
};

/** Classifies how fresh a source's data is. Never returns "ok" without a recent success. */
export function evaluateFreshness(
  lastSuccessAt: string | Date | null,
  now: Date = new Date(),
  policy: FreshnessPolicy = DEFAULT_FRESHNESS,
): SourceHealth {
  if (!lastSuccessAt) return "unavailable";
  const age = now.getTime() - toDate(lastSuccessAt).getTime();
  if (age > policy.unavailableAfterMinutes * MINUTE) return "unavailable";
  if (age > policy.staleAfterMinutes * MINUTE) return "stale";
  return "ok";
}

/** Combine several source healths into a single, conservative overall status. */
export function overallHealth(healths: SourceHealth[]): SourceHealth {
  if (healths.length === 0) return "not_configured";
  if (healths.every((h) => h === "not_configured")) return "not_configured";
  if (healths.includes("unavailable")) return "unavailable";
  if (healths.includes("stale")) return "stale";
  return "ok";
}
