/** Time helpers. All values are UTC ISO strings. */

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

export function toDate(value: string | Date): Date {
  return value instanceof Date ? value : new Date(value);
}

/** Round a time down to a multiple of `minutes` (UTC). */
export function roundDown(value: string | Date, minutes: number): Date {
  const ms = toDate(value).getTime();
  const step = minutes * MINUTE;
  return new Date(Math.floor(ms / step) * step);
}

/** Round a time up to a multiple of `minutes` (UTC). */
export function roundUp(value: string | Date, minutes: number): Date {
  const ms = toDate(value).getTime();
  const step = minutes * MINUTE;
  return new Date(Math.ceil(ms / step) * step);
}

export const PERIODS = ["24h", "7d", "30d"] as const;
export type Period = (typeof PERIODS)[number];

export function periodMs(period: Period): number {
  switch (period) {
    case "24h":
      return DAY;
    case "7d":
      return 7 * DAY;
    case "30d":
      return 30 * DAY;
  }
}

/**
 * Rounds a report time window outward to 15-minute boundaries so the stored
 * value is approximate rather than exact.
 */
export function roundReportWindow(start: string | Date, end: string | Date) {
  return { start: roundDown(start, 15), end: roundUp(end, 15) };
}
