import { z } from "zod";
import {
  ALERT_TYPES,
  LANGUAGES,
  MODERATION_DECISIONS,
  NOTIFICATION_CATEGORIES,
  OBSERVATION_CATEGORIES,
} from "./types";
import { MAP_STATUSES } from "./aggregation";
import { DAY, HOUR, MINUTE, PERIODS } from "./time";
import { containsPreciseLocation } from "./location";

/**
 * Input validation shared by clients (for immediate feedback) and the server
 * (authoritative). The server must always re-validate.
 */

const id = z.string().min(1).max(64).regex(/^[A-Za-z0-9_-]+$/, "Invalid identifier");

export const emailSchema = z.email().max(254).transform((e) => e.trim().toLowerCase());
export const passwordSchema = z
  .string()
  .min(12, "Use at least 12 characters.")
  .max(128, "Use at most 128 characters.");

export const registerInput = z.object({ email: emailSchema, password: passwordSchema });
export const loginInput = z.object({ email: emailSchema, password: z.string().min(1).max(128) });
export const recoveryRequestInput = z.object({ email: emailSchema });
export const recoveryConfirmInput = z.object({
  token: z.string().min(20).max(200),
  newPassword: passwordSchema,
});

export const DESCRIPTION_MAX = 280;
export const MAX_REPORT_WINDOW_MS = 6 * HOUR;
export const MAX_REPORT_AGE_MS = 7 * DAY;

export function reportInputSchema(now: () => Date = () => new Date()) {
  return z
    .object({
      regionId: id,
      zoneId: id,
      category: z.enum(OBSERVATION_CATEGORIES),
      windowStart: z.iso.datetime(),
      windowEnd: z.iso.datetime(),
      description: z
        .string()
        .trim()
        .max(DESCRIPTION_MAX, `Keep the description under ${DESCRIPTION_MAX} characters.`)
        .optional()
        .nullable()
        .refine((v) => !v || !containsPreciseLocation(v), {
          message: "Please don't include coordinates, map codes or links. Choose the area instead.",
        }),
      /** Client confirms it has read that a report is not a confirmation. */
      acknowledgedNotConfirmation: z.literal(true),
    })
    .superRefine((v, ctx) => {
      const s = new Date(v.windowStart).getTime();
      const e = new Date(v.windowEnd).getTime();
      const n = now().getTime();
      if (e < s) ctx.addIssue({ code: "custom", path: ["windowEnd"], message: "End must be after start." });
      if (e - s > MAX_REPORT_WINDOW_MS)
        ctx.addIssue({ code: "custom", path: ["windowEnd"], message: "Choose a time range of 6 hours or less." });
      if (e > n + 5 * MINUTE)
        ctx.addIssue({ code: "custom", path: ["windowEnd"], message: "The time range cannot be in the future." });
      if (s < n - MAX_REPORT_AGE_MS)
        ctx.addIssue({ code: "custom", path: ["windowStart"], message: "Reports must be about the last 7 days." });
    });
}
export type ReportInput = z.infer<ReturnType<typeof reportInputSchema>>;

export const notificationPreferencesSchema = z.object(
  Object.fromEntries(NOTIFICATION_CATEGORIES.map((c) => [c, z.boolean()])) as Record<
    (typeof NOTIFICATION_CATEGORIES)[number],
    z.ZodBoolean
  >,
);

export const preferencesInput = z.object({
  regionId: id.nullable().optional(),
  language: z.enum(LANGUAGES).optional(),
  notifications: notificationPreferencesSchema.partial().optional(),
});

export const moderationDecisionInput = z.object({
  decision: z.enum(MODERATION_DECISIONS),
  sourceReference: z.string().trim().max(500).optional().nullable(),
  duplicateOfId: id.optional().nullable(),
});

const csv = <T extends readonly [string, ...string[]]>(values: T) =>
  z
    .string()
    .optional()
    .transform((s) => (s ? s.split(",").filter(Boolean) : [...values]))
    .pipe(z.array(z.enum(values)).min(1));

export const mapQuery = z.object({
  regionId: id,
  period: z.enum(PERIODS).default("7d"),
  statuses: csv(MAP_STATUSES as unknown as readonly ["official", "confirmed", "under_review"]),
  types: csv(ALERT_TYPES),
});

export const statsQuery = z.object({
  regionId: id,
  weeks: z.coerce.number().int().min(4).max(26).default(8),
});

export const alertsQuery = z.object({ regionId: id });
export const guidanceQuery = z.object({ regionId: id.optional(), language: z.enum(LANGUAGES).default("en") });
