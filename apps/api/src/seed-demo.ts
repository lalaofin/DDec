import { loadConfig } from "./config";
import { createDb } from "./db";
import { runMigrations } from "./migrate";
import { seedDemo } from "./seed";

const config = loadConfig();
const db = createDb(config.databaseUrl);
await runMigrations(db);
await seedDemo(db);
console.log("Demo data (fictional) seeded.");
await db.end();
