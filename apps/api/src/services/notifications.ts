import {
  HOUR,
  NOTIFICATION_MAX_PER_HOUR,
  DEFAULT_NOTIFICATION_PREFERENCES,
  NOTIFICATION_CATEGORIES,
  notificationTitle,
  type NotificationCategory,
  type NotificationPreferences,
} from "@ddec/shared";
import type { Db } from "../db";

/** Delivery channel (e.g. Expo push, web push). Must not log message content. */
export interface NotificationTransport {
  /** Returns false when the user has no reachable channel. Throws on delivery failure. */
  send(userId: string, title: string, body: string): Promise<boolean>;
}

/** Default transport: no push provider configured, nothing is sent. */
export class NoopTransport implements NotificationTransport {
  async send(): Promise<boolean> {
    return false;
  }
}

export type DeliveryStatus = "sent" | "failed" | "skipped_preference" | "skipped_rate_limit" | "skipped_no_channel";

export class NotificationService {
  constructor(
    private db: Db,
    private transport: NotificationTransport,
  ) {}

  async getPreferences(userId: string): Promise<NotificationPreferences> {
    const res = await this.db.query<{ category: NotificationCategory; enabled: boolean }>(
      "SELECT category, enabled FROM notification_preferences WHERE user_id=$1",
      [userId],
    );
    const prefs = { ...DEFAULT_NOTIFICATION_PREFERENCES };
    for (const r of res.rows) prefs[r.category] = r.enabled;
    return prefs;
  }

  async setPreferences(userId: string, partial: Partial<NotificationPreferences>) {
    for (const cat of NOTIFICATION_CATEGORIES) {
      const v = partial[cat];
      if (typeof v !== "boolean") continue;
      await this.db.query(
        `INSERT INTO notification_preferences (user_id, category, enabled) VALUES ($1,$2,$3)
         ON CONFLICT (user_id, category) DO UPDATE SET enabled=EXCLUDED.enabled, updated_at=now()`,
        [userId, cat, v],
      );
    }
    return this.getPreferences(userId);
  }

  /**
   * Sends a restrained, clearly identified notification. Respects preferences
   * and a per-category hourly cap, retries once, and records the outcome
   * (without content) so undelivered notifications are visible to operators.
   */
  async notify(
    userId: string,
    category: NotificationCategory,
    body: string,
    opts: { referenceId?: string; isDemo?: boolean; now?: Date } = {},
  ): Promise<DeliveryStatus> {
    const now = opts.now ?? new Date();
    const prefs = await this.getPreferences(userId);
    let status: DeliveryStatus;
    let attempts = 0;
    if (!prefs[category]) {
      status = "skipped_preference";
    } else {
      const recent = await this.db.query<{ n: string }>(
        "SELECT count(*) AS n FROM notification_deliveries WHERE user_id=$1 AND category=$2 AND status='sent' AND created_at > $3",
        [userId, category, new Date(now.getTime() - HOUR)],
      );
      if (Number(recent.rows[0]!.n) >= NOTIFICATION_MAX_PER_HOUR) {
        status = "skipped_rate_limit";
      } else {
        status = "failed";
        const title = notificationTitle(category, opts.isDemo ?? false);
        for (attempts = 1; attempts <= 2; attempts++) {
          try {
            status = (await this.transport.send(userId, title, body)) ? "sent" : "skipped_no_channel";
            break;
          } catch {
            status = "failed";
          }
        }
        attempts = Math.min(attempts, 2);
      }
    }
    await this.db.query(
      "INSERT INTO notification_deliveries (user_id, category, reference_id, status, attempts) VALUES ($1,$2,$3,$4,$5)",
      [userId, category, opts.referenceId ?? null, status, Math.max(attempts, 1)],
    );
    return status;
  }

  /** Fan-out helpers used after a source sync. */
  async notifyNewAlerts(regionAlerts: { alertId: string; regionId: string; isDemo: boolean }[]) {
    for (const a of regionAlerts) {
      const users = await this.db.query<{ id: string }>("SELECT id FROM users WHERE region_id=$1", [a.regionId]);
      for (const u of users.rows) {
        await this.notify(u.id, "official_alerts", "A new alert was published for your region. Open the app for details and official guidance.", {
          referenceId: a.alertId,
          isDemo: a.isDemo,
        });
      }
    }
  }

  async notifyFollowedUpdates(alertIds: string[]) {
    for (const alertId of alertIds) {
      const followers = await this.db.query<{ user_id: string; is_demo: boolean }>(
        "SELECT f.user_id, a.is_demo FROM alert_follows f JOIN alerts a ON a.id=f.alert_id WHERE f.alert_id=$1",
        [alertId],
      );
      for (const f of followers.rows) {
        await this.notify(f.user_id, "followed_alert_updates", "An alert you follow was updated. Open the app to see what changed.", {
          referenceId: alertId,
          isDemo: f.is_demo,
        });
      }
    }
  }
}
