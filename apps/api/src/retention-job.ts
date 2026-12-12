import { loadConfig } from "./config";
import { createDb } from "./db";
import { applyRetention } from "./services/retention";

const db = createDb(loadConfig().databaseUrl);
console.log(await applyRetention(db));
await db.end();
