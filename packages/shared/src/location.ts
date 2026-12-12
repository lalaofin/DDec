import type { Zone } from "./types";

/**
 * Device-side helper: maps an (already coarse) device location to the nearest
 * zone. Only the returned zone id should ever leave the device. The input is
 * rounded to 1 decimal degree (~11 km) before any comparison, and the original
 * coordinates must be discarded by the caller immediately afterwards.
 */
export function roundCoordinate(value: number): number {
  return Math.round(value * 10) / 10;
}

const EARTH_RADIUS_KM = 6371;

function distanceKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

export function nearestZoneId(
  coords: { lat: number; lon: number },
  zones: Zone[],
  maxDistanceKm = 60,
): string | null {
  const rounded = { lat: roundCoordinate(coords.lat), lon: roundCoordinate(coords.lon) };
  let best: { id: string; d: number } | null = null;
  for (const zone of zones) {
    if (!zone.approxCentroid) continue;
    const d = distanceKm(rounded, zone.approxCentroid);
    if (d <= maxDistanceKm && (!best || d < best.d)) best = { id: zone.id, d };
  }
  return best?.id ?? null;
}

const COORDINATE_PATTERN = /-?\d{1,3}[.,]\d{3,}\s*[,;/ ]\s*-?\d{1,3}[.,]\d{3,}/;
const DMS_PATTERN = /\d{1,3}\s*°\s*\d{1,2}\s*['′]/;
const PLUS_CODE_PATTERN = /\b[23456789CFGHJMPQRVWX]{4,8}\+[23456789CFGHJMPQRVWX]{2,3}\b/i;
const URL_PATTERN = /(https?:\/\/|www\.)\S+/i;

/**
 * Free-text descriptions must not carry precise locations or links (for
 * example map links). Returns true if the text looks like it contains one.
 */
export function containsPreciseLocation(text: string): boolean {
  return (
    COORDINATE_PATTERN.test(text) || DMS_PATTERN.test(text) || PLUS_CODE_PATTERN.test(text) || URL_PATTERN.test(text)
  );
}
