import type {
  DisplayCategory,
  ModerationDecision,
  ReportState,
  VerificationStatus,
} from "./types";

/** Statuses that may ever be shown to the public. */
export const PUBLIC_STATUSES: readonly VerificationStatus[] = ["official", "confirmed", "unconfirmed"];

export function isPublicStatus(status: VerificationStatus): boolean {
  return PUBLIC_STATUSES.includes(status);
}

export function reportStateToStatus(state: ReportState): VerificationStatus {
  switch (state) {
    case "under_review":
      return "unconfirmed";
    case "confirmed":
      return "confirmed";
    case "rejected":
      return "rejected";
    case "duplicate":
      return "duplicate";
  }
}

export function statusToDisplayCategory(status: VerificationStatus, isDemo: boolean): DisplayCategory | null {
  if (isDemo) return "demo";
  if (status === "official") return "official";
  if (status === "confirmed") return "confirmed";
  if (status === "unconfirmed") return "under_review";
  return null;
}

export class InvalidTransitionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidTransitionError";
  }
}

/**
 * Report validation process (human moderation):
 *   under_review --confirm (requires a competent-source reference)--> confirmed
 *   under_review --reject--> rejected
 *   under_review --mark_duplicate (requires duplicateOfId)--> duplicate
 * Final states cannot be changed through moderation.
 */
export function applyModerationDecision(
  current: ReportState,
  decision: ModerationDecision,
  details: { sourceReference?: string | null; duplicateOfId?: string | null } = {},
): ReportState {
  if (current !== "under_review") {
    throw new InvalidTransitionError("Only reports under review can be moderated.");
  }
  switch (decision) {
    case "confirm":
      if (!details.sourceReference || details.sourceReference.trim().length < 3) {
        throw new InvalidTransitionError(
          "Confirming a report requires a reference to the competent source that confirmed it.",
        );
      }
      return "confirmed";
    case "reject":
      return "rejected";
    case "mark_duplicate":
      if (!details.duplicateOfId) {
        throw new InvalidTransitionError("Marking a duplicate requires the original report id.");
      }
      return "duplicate";
  }
}
