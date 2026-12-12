import type { NotificationCategory } from "@ddec/shared";

export const NOTIFICATION_LABELS: Record<NotificationCategory, { label: string; hint: string }> = {
  official_alerts: { label: "Official alerts", hint: "New alerts from authorised sources for your region." },
  followed_alert_updates: { label: "Updates to alerts you follow", hint: "Only for alerts you chose to follow." },
  important_guidance: { label: "Important safety guidance", hint: "When guidance for your region changes." },
  data_availability: { label: "Data availability", hint: "When alert sources become unavailable or out of date." },
};
