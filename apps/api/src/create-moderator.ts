/**
 * Promotes an existing account to moderator. Usage:
 *   pnpm --filter @ddec/api create-moderator someone@example.org
 * Moderator accounts must only be given to trained people (see docs/MODERATION.md).
 */
import { loadConfig } from "./config";
import { createDb } from "./db";
import { audit } from "./lib/audit";

const email = process.argv[2]?.trim().toLowerCase();
if (!email) {
  console.error("Usage: create-moderator <email>");
  process.exit(1);
}
const db = createDb(loadConfig().databaseUrl);
const res = await db.query<{ id: string }>("UPDATE users SET role='moderator', updated_at=now() WHERE email=$1 RETURNING id", [email]);
if (!res.rows[0]) console.error("No account with that email.");
else {
  await audit(db, null, "role.granted_moderator", "user", res.rows[0].id);
  console.log("Account promoted to moderator.");
}
await db.end();
