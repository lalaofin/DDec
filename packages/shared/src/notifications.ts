import type { NotificationCategory, NotificationPreferences } from "./types";

/**
 * Restrained defaults: only official alerts are on, and nothing is sent until
 * the user grants the OS permission. Every category can be switched off.
 */
export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  official_alerts: true,
  followed_alert_updates: true,
  important_guidance: false,
  data_availability: false,
};

/** Notification copy must be identifiable and non-alarmist. */
export function notificationTitle(category: NotificationCategory, isDemo: boolean): string {
  const prefix = isDemo ? "[DEMO – fictional] " : "";
  switch (category) {
    case "official_alerts":
      return `${prefix}Official alert update`;
    case "followed_alert_updates":
      return `${prefix}Update to an alert you follow`;
    case "important_guidance":
      return `${prefix}Safety guidance updated`;
    case "data_availability":
      return `${prefix}Alert data availability changed`;
  }
}

/** Rate-limit: at most this many notifications per category per hour per user. */
export const NOTIFICATION_MAX_PER_HOUR = 4;
