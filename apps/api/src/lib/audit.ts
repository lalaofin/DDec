import type { Db } from "../db";
import type pg from "pg";

/**
 * Records a sensitive action. Only identifiers and action names are stored:
 * never report content, descriptions, emails, IP addresses or locations.
 */
export async function audit(
  db: Db | pg.PoolClient,
  actorId: string | null,
  action: string,
  targetType: string,
  targetId: string | null,
): Promise<void> {
  await db.query("INSERT INTO audit_events (actor_id, action, target_type, target_id) VALUES ($1,$2,$3,$4)", [
    actorId,
    action,
    targetType,
    targetId,
  ]);
}
