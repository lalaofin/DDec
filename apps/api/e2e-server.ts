/** Starts the API on a freshly reset test database (used by web end-to-end tests only). */
import { createDb } from "./src/db";
import { runMigrations } from "./src/migrate";
import { seedDemo } from "./src/seed";
import { loadConfig } from "./src/config";
import { buildApp } from "./src/app";

const config = loadConfig();
if (!/test/.test(config.databaseUrl)) throw new Error("e2e server refuses to run on a non-test database");
const db = createDb(config.databaseUrl);
await db.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
await runMigrations(db);
await seedDemo(db);
const { app, services } = await buildApp({ config, db });
await services.sources.registerSources();
await services.sources.syncAll();
await app.listen({ port: config.port, host: "127.0.0.1" });
