import type { Campaign, SearchSource, SearchSuggestion, SearchSuggestionKind } from "../types";
import { sourceLabels, sourceTargetContext } from "./sourceTargets";
import { createId, uniqueStrings } from "./utils";

const allowedKinds: SearchSuggestionKind[] = ["core", "fresh", "source"];
const allowedSources: SearchSource[] = ["reddit", "hacker_news", "stackoverflow", "facebook_groups", "custom_web"];

function cleanString(value: unknown) {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
}

function normalizePrompt(value: string) {
  return value.toLowerCase().replace(/\s+/g, " ").trim();
}

function cleanKind(value: unknown): SearchSuggestionKind {
  return typeof value === "string" && allowedKinds.includes(value as SearchSuggestionKind)
    ? (value as SearchSuggestionKind)
    : "core";
}

function cleanSource(value: unknown): SearchSource | undefined {
  return typeof value === "string" && allowedSources.includes(value as SearchSource)
    ? (value as SearchSource)
    : undefined;
}

export function sanitizeSearchSuggestions(value: unknown, existingPrompts: string[] = []): SearchSuggestion[] {
  if (!Array.isArray(value)) return [];
  const existing = new Set(existingPrompts.map(normalizePrompt));
  const seen = new Set<string>();
  const now = new Date().toISOString();

  const suggestions: SearchSuggestion[] = [];

  for (const rawItem of value) {
    if (!rawItem || typeof rawItem !== "object") continue;
    const item = rawItem as Record<string, unknown>;
    const query = cleanString(item.query);
    const normalized = normalizePrompt(query);
    if (!query || normalized.length < 3 || seen.has(normalized) || existing.has(normalized)) continue;
    seen.add(normalized);
    suggestions.push({
      id: cleanString(item.id) || createId("suggestion"),
      query,
      reason: cleanString(item.reason) || "Suggested from campaign context",
      source: cleanSource(item.source),
      kind: cleanKind(item.kind),
      createdAt: cleanString(item.createdAt) || now,
    });
  }

  return suggestions.slice(0, 24);
}

export function mergeSearchSuggestions(current: SearchSuggestion[] = [], next: SearchSuggestion[] = []) {
  const merged: SearchSuggestion[] = [];
  const seen = new Set<string>();

  for (const suggestion of [...current, ...next]) {
    const normalized = normalizePrompt(suggestion.query);
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    merged.push(suggestion);
  }

  return merged.slice(0, 36);
}

export function searchSuggestionPrompt(campaign: Campaign, existingPrompts: string[] = [], count = 8) {
  const promptCount = Math.max(4, Math.min(count, 12));
  const existing = uniqueStrings([
    ...existingPrompts,
    ...(campaign.searchSuggestions || []).map((suggestion) => suggestion.query),
  ]);

  return `Generate ${promptCount} high-quality saved-search suggestions for this Outreach Workbench campaign.

Return strict JSON only: an array of objects.

Each object must use:
{
  "query": string,
  "reason": string,
  "kind": "core" | "fresh" | "source",
  "source": optional one of "reddit", "hacker_news", "stackoverflow", "facebook_groups", "custom_web"
}

Guidelines:
- These are search prompts a human can run to find discussion threads where a helpful manual reply may fit.
- Be specific to the campaign's audience, topics, sources, target communities, countries, and intent.
- Avoid duplicating existing saved searches or suggestions.
- Prefer natural language that real users would write in posts.
- Include a balanced mix of core searches, fresh/latest angles, and source-specific searches.
- Source-specific suggestions should include the source field and should reflect enabled sources only.
- Do not include spammy, salesy, or promotional wording.
- Do not include URLs unless the user is clearly searching for a specific public thread URL.

Enabled sources:
${campaign.enabledSearchSources.map((source) => `${source}: ${sourceLabels[source]}`).join("\n")}

Source targets:
${sourceTargetContext(campaign) || "None"}

Existing saved searches and suggestions to avoid:
${existing.length ? existing.map((item) => `- ${item}`).join("\n") : "None"}

Campaign:
${JSON.stringify(
  {
    name: campaign.name,
    description: campaign.description,
    targetAudience: campaign.targetAudience,
    targetTopics: campaign.targetTopics,
    positiveSignals: campaign.positiveSignals,
    negativeSignals: campaign.negativeSignals,
    freshnessWindow: campaign.freshnessWindow,
  },
  null,
  2,
)}`;
}
