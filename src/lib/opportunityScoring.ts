import type {
  OpportunityRelevance,
  OpportunityRelevanceDimension,
  OpportunityRelevanceDimensionKey,
  OpportunityScore,
  SearchResult,
} from "../types";
import { compactText } from "./utils";

const relevanceLabels: Record<OpportunityRelevanceDimensionKey, string> = {
  search_intent: "Search intent",
  campaign_fit: "Campaign fit",
  audience_fit: "Audience",
  source_fit: "Source",
  freshness: "Freshness",
  safety: "Safety",
};

const relevanceKeys = new Set(Object.keys(relevanceLabels));

export function clampScore(value: unknown, fallback = 50) {
  const score = Number(value);
  if (!Number.isFinite(score)) return fallback;
  return Math.max(0, Math.min(100, Math.round(score)));
}

function compactList(values: unknown, max = 4) {
  if (!Array.isArray(values)) return [];
  return values
    .map((value) => String(value || "").replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .slice(0, max);
}

function isRelevanceKey(value: unknown): value is OpportunityRelevanceDimensionKey {
  return typeof value === "string" && relevanceKeys.has(value);
}

function normalizeDimension(value: unknown): OpportunityRelevanceDimension | undefined {
  if (!value || typeof value !== "object") return undefined;
  const raw = value as Record<string, unknown>;
  const key = isRelevanceKey(raw.key) ? raw.key : undefined;
  if (!key) return undefined;

  return {
    key,
    label: String(raw.label || relevanceLabels[key]),
    score: clampScore(raw.score),
    evidence: compactText(String(raw.evidence || "No specific evidence provided."), 120),
  };
}

export function normalizeRelevance(value: unknown, scores: { fitScore: number; riskScore: number }): OpportunityRelevance {
  const raw = value && typeof value === "object" ? value as Record<string, unknown> : {};
  const parsedDimensions = Array.isArray(raw.dimensions)
    ? raw.dimensions.map(normalizeDimension).filter((item): item is OpportunityRelevanceDimension => Boolean(item))
    : [];
  const dimensions = parsedDimensions.length
    ? parsedDimensions
    : [
        {
          key: "search_intent" as const,
          label: relevanceLabels.search_intent,
          score: scores.fitScore,
          evidence: "Saved before detailed intent scoring; sync this search to refresh evidence.",
        },
        {
          key: "campaign_fit" as const,
          label: relevanceLabels.campaign_fit,
          score: scores.fitScore,
          evidence: "Overall fit score from campaign and search context.",
        },
        {
          key: "audience_fit" as const,
          label: relevanceLabels.audience_fit,
          score: scores.fitScore,
          evidence: "Saved before audience-specific scoring; sync this search to refresh evidence.",
        },
        {
          key: "source_fit" as const,
          label: relevanceLabels.source_fit,
          score: scores.fitScore,
          evidence: "Saved before source-specific scoring; sync this search to refresh evidence.",
        },
        {
          key: "freshness" as const,
          label: relevanceLabels.freshness,
          score: scores.fitScore,
          evidence: "Saved before freshness-specific scoring; sync this search to refresh evidence.",
        },
        {
          key: "safety" as const,
          label: relevanceLabels.safety,
          score: 100 - scores.riskScore,
          evidence: "Inverse of the outreach risk score.",
        },
      ];

  return {
    dimensions: dimensions.slice(0, 6),
    positiveSignals: compactList(raw.positiveSignals),
    concerns: compactList(raw.concerns),
  };
}

export function normalizeOpportunityScore(
  parsed: Partial<OpportunityScore>,
  opportunity: SearchResult,
): OpportunityScore {
  const riskScore = clampScore(parsed.riskScore, 50);
  const riskLabel =
    parsed.riskLabel === "low" || parsed.riskLabel === "medium" || parsed.riskLabel === "high"
      ? parsed.riskLabel
      : riskScore >= 55
        ? "high"
        : riskScore >= 28
          ? "medium"
          : "low";
  const fitScore = clampScore(parsed.fitScore, 50);

  return {
    summary: compactText(String(parsed.summary || opportunity.content || opportunity.title), 240),
    matchReason: compactText(String(parsed.matchReason || "Relevant discussion that needs manual review."), 260),
    fitScore,
    riskScore,
    riskLabel,
    suggestedAction: compactText(String(parsed.suggestedAction || "Review manually and reply only if useful."), 220),
    relevance: normalizeRelevance(parsed.relevance, { fitScore, riskScore }),
  };
}
