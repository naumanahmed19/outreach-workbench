import type { FacebookCaptureMode, OpportunityContentKind } from "../types";

export const defaultFacebookCaptureMode: FacebookCaptureMode = "posts";

export function normalizeFacebookCaptureMode(value: unknown): FacebookCaptureMode {
  return value === "posts_and_comments" ? "posts_and_comments" : defaultFacebookCaptureMode;
}

export function normalizeOpportunityContentKind(value: unknown): OpportunityContentKind {
  return value === "comment" ? "comment" : "post";
}
