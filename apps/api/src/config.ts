import { z } from "zod";

const bool = z
  .string()
  .optional()
  .transform((v) => v === "true" || v === "1");

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  REPORTER_REF_SECRET: z.string().min(32, "REPORTER_REF_SECRET must be at least 32 characters"),
  TOKEN_PEPPER: z.string().min(32, "TOKEN_PEPPER must be at least 32 characters"),
  API_PORT: z.coerce.number().int().default(4000),
  CORS_ORIGINS: z.string().default("http://localhost:3000"),
  DEMO_MODE_ENABLED: bool,
  OFFICIAL_SOURCE_FEEDS: z.string().optional().default(""),
});

export type Config = {
  nodeEnv: "development" | "test" | "production";
  databaseUrl: string;
  reporterRefSecret: string;
  tokenPepper: string;
  port: number;
  corsOrigins: string[];
  demoModeEnabled: boolean;
  officialSourceFeeds: { id: string; url: string }[];
};

/** Reads configuration from environment variables. Secrets never have defaults. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    // Report which variables are wrong, never their values.
    const names = parsed.error.issues.map((i) => i.path.join(".")).join(", ");
    throw new Error(`Invalid configuration for: ${names}. See .env.example.`);
  }
  const c = parsed.data;
  return {
    nodeEnv: c.NODE_ENV,
    databaseUrl: c.DATABASE_URL,
    reporterRefSecret: c.REPORTER_REF_SECRET,
    tokenPepper: c.TOKEN_PEPPER,
    port: c.API_PORT,
    corsOrigins: c.CORS_ORIGINS.split(",").map((s) => s.trim()).filter(Boolean),
    demoModeEnabled: c.DEMO_MODE_ENABLED,
    // Format: "sourceId=https://feed.example/alerts.json,otherId=https://..."
    officialSourceFeeds: c.OFFICIAL_SOURCE_FEEDS.split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .map((pair) => {
        const [id, url] = pair.split("=");
        return { id: id ?? "", url: url ?? "" };
      })
      .filter((f) => f.id && f.url.startsWith("https://")),
  };
}

export const RETENTION = {
  reportsDays: 180,
  photosDays: 30,
  rejectedReportContentDays: 30,
  sessionsDays: 30,
  auditDays: 365,
  deliveriesDays: 30,
};
