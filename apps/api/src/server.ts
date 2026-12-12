import { loadConfig } from "./config";
import { createDb } from "./db";
import { runMigrations } from "./migrate";
import { buildApp } from "./app";
import { seedDemo } from "./seed";

const config = loadConfig();
const db = createDb(config.databaseUrl);
await runMigrations(db);
if (config.demoModeEnabled) await seedDemo(db);

const { app, services } = await buildApp({ config, db });
await services.sources.registerSources();

async function sync() {
  try {
    const results = await services.sources.syncAll();
    const newAlerts = results.flatMap((r) => r.newAlertIds);
    const updated = results.flatMap((r) => r.updatedAlertIds);
    if (newAlerts.length) {
      const rows = await db.query<{ id: string; region_id: string; is_demo: boolean }>(
        "SELECT id, region_id, is_demo FROM alerts WHERE id = ANY($1)",
        [newAlerts],
      );
      await services.notifications.notifyNewAlerts(rows.rows.map((r) => ({ alertId: r.id, regionId: r.region_id, isDemo: r.is_demo })));
    }
    if (updated.length) await services.notifications.notifyFollowedUpdates(updated);
    app.log.info({ sources: results.length, ok: results.filter((r) => r.ok).length }, "source sync");
  } catch {
    app.log.error("source sync failed");
  }
}
await sync();
const timer = setInterval(sync, 5 * 60_000);

await app.listen({ port: config.port, host: "0.0.0.0" });

for (const sig of ["SIGINT", "SIGTERM"] as const) {
  process.on(sig, async () => {
    clearInterval(timer);
    await app.close();
    await db.end();
    process.exit(0);
  });
}
