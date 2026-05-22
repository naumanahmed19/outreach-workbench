import type { Campaign, CampaignSourceTarget, SearchSuggestion } from "../types";
import { hasNoWebsiteLeadIntent, inferLocalLeadFiltersFromText } from "./localLeadFilters";
import { targetFromLine } from "./sourceTargets";
import { compactText, createId, nowIso, uniqueStrings } from "./utils";

function isConsumerAudience(value: string) {
  return /\b(people|consumers|customers|patients|students|families|professionals|expats|immigrants|residents|living|relocating|asking|looking|need|needing)\b/i.test(
    value,
  );
}

function firstUsefulLine(value: string) {
  return value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line && !/^https?:\/\//i.test(line));
}

function cleanLocalBusinessQuery(value: string) {
  return compactText(
    (firstUsefulLine(value) || value)
      .replace(/^find\s+(?:me\s+)?/i, "")
      .replace(/^local\s+(?:business(?:es)?|leads?)\s*:?\s*/i, "")
      .replace(/^places?\s*:?\s*/i, "")
      .replace(/^google\s+(?:places|maps)\s*:?\s*/i, "")
      .replace(/\b(?:business(?:es)?|individuals?|companies?)\s+(?:who|that|which)\s+(?:do|does|did)\s+not\s+have\s+(?:a\s+)?(?:web\s*sites?|sites?|online presence)(?:\s+listed\s+on\s+google\s+maps?)?\b/gi, "businesses")
      .replace(/\b(?:who|that|which)\s+(?:do|does|did)\s+not\s+have\s+(?:a\s+)?(?:web\s*sites?|sites?|online presence)(?:\s+listed\s+on\s+google\s+maps?)?\b/gi, "")
      .replace(/\b(?:do|does|did|has|have|having)\s+not\s+have\s+(?:a\s+)?(?:web\s*sites?|sites?|online presence)(?:\s+listed\s+on\s+google\s+maps?)?\b/gi, "")
      .replace(/\b(?:doesn't|don't|didn't|hasn't|haven't)\s+have\s+(?:a\s+)?(?:web\s*sites?|sites?|online presence)(?:\s+listed\s+on\s+google\s+maps?)?\b/gi, "")
      .replace(/\b(?:without|with no|no|missing|lacking)\s+(?:a\s+)?(?:web\s*sites?|sites?|online presence)\b/gi, "")
      .replace(/\b(?:listed\s+on\s+)?google\s+(?:maps|places)\b/gi, "")
      .replace(/\b(?:with|must have)\s+(?:website|phone|phone numbers?|reviews?|rating)\b.*$/i, "")
      .replace(/\b(?:right|same|matching)\s+categor(?:y|ies)\b/gi, "")
      .replace(/\bcategory\s+must\s+match\b/gi, "")
      .replace(/\b(?:as leads?|for outreach|to contact)\b/gi, "")
      .replace(/\s+/g, " ")
      .trim(),
    120,
  );
}

function sentenceCase(value: string) {
  const trimmed = value.trim();
  return trimmed ? `${trimmed.slice(0, 1).toUpperCase()}${trimmed.slice(1)}` : trimmed;
}

function localBusinessTargets(campaign: Campaign, query: string): CampaignSourceTarget[] {
  const seen = new Set<string>();
  const existing = (campaign.sourceTargets || [])
    .filter((target) => target.source === "google_places")
    .map((target) => ({
      ...target,
      label: cleanLocalBusinessQuery(target.label || target.url || ""),
    }))
    .filter((target) => {
      const key = target.label.trim().toLowerCase();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  if (!query) return existing;
  const hasQuery = seen.has(query.toLowerCase());
  const nextTarget = hasQuery ? undefined : targetFromLine("google_places", query);
  return nextTarget ? [...existing, nextTarget] : existing;
}

function localBusinessSuggestions(current: SearchSuggestion[], query: string): SearchSuggestion[] {
  if (!query) return current;
  const now = nowIso();
  const noWebsiteIntent = hasNoWebsiteLeadIntent(query);
  const next: SearchSuggestion[] = [
    {
      id: createId("suggestion"),
      query,
      reason: "Primary local business category and location from the campaign brief.",
      source: "google_places",
      kind: "core",
      createdAt: now,
    },
    {
      id: createId("suggestion"),
      query: noWebsiteIntent ? query : `${query} with website`,
      reason: noWebsiteIntent
        ? "Prioritize businesses whose Google listing does not expose a website."
        : "Prioritize businesses with a website for manual contact enrichment.",
      source: "google_places",
      kind: "source",
      createdAt: now,
    },
  ];
  const seen = new Set<string>();
  return [...current, ...next]
    .filter((suggestion) => {
      const key = suggestion.query.trim().toLowerCase();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 36);
}

function localBusinessQuery(campaign: Campaign, brief: string) {
  const existingTarget = campaign.sourceTargets?.find((target) => target.source === "google_places")?.label;
  return cleanLocalBusinessQuery(brief || existingTarget || campaign.name);
}

function isDefaultTone(value: string) {
  return !value.trim() || /helpful,\s*concise,\s*and\s*non-promotional/i.test(value);
}

function isDefaultNoLinkFallback(value: string) {
  return !value.trim() || /practical no-link answer/i.test(value);
}

export function isLocalBusinessOnlyCampaign(campaign: Pick<Campaign, "enabledSearchSources">) {
  return campaign.enabledSearchSources.length === 1 && campaign.enabledSearchSources[0] === "google_places";
}

export function applyLocalBusinessCampaignDefaults(campaign: Campaign, brief = ""): Campaign {
  if (!isLocalBusinessOnlyCampaign(campaign)) return campaign;

  const query = localBusinessQuery(campaign, brief);
  const localLeadFilters = inferLocalLeadFiltersFromText(`${brief} ${query} ${campaign.description}`, campaign.localLeadFilters);
  const noWebsiteIntent = localLeadFilters.preferNoWebsite;
  const audience = query ? sentenceCase(query) : "Local businesses matching this category and location";
  const nextTopics = uniqueStrings([query, ...campaign.targetTopics].filter(Boolean));
  const shouldReplaceAudience = !campaign.targetAudience || isConsumerAudience(campaign.targetAudience);
  const shouldReplaceDescription = !campaign.description || isConsumerAudience(campaign.description);

  return {
    ...campaign,
    type: "lead_research",
    enabledSearchSources: ["google_places"],
    localLeadFilters,
    targetAudience: shouldReplaceAudience ? audience : campaign.targetAudience,
    description: shouldReplaceDescription
      ? `Find ${query || "matching local businesses"} as local business leads, review their public website and contact paths, and prepare manual outreach.`
      : campaign.description,
    sourceTargets: localBusinessTargets(campaign, query),
    targetTopics: nextTopics,
    positiveSignals: uniqueStrings([
      ...campaign.positiveSignals,
      ...(noWebsiteIntent ? ["no website listed", "has phone"] : ["has website", "has phone"]),
      "active local business",
    ]),
    negativeSignals: uniqueStrings([
      ...campaign.negativeSignals,
      ...(noWebsiteIntent ? ["has website listed"] : []),
      "closed permanently",
      "chain headquarters only",
      "unrelated category",
    ]),
    tonePreferences: isDefaultTone(campaign.tonePreferences)
      ? "Friendly, concise, specific to the business, and low-pressure. Avoid hype and do not imply prior contact."
      : campaign.tonePreferences,
    noLinkFallbackPreference: isDefaultNoLinkFallback(campaign.noLinkFallbackPreference)
      ? "If a link is not useful, write a short manual outreach message that asks for the right contact path or suggests a simple next step."
      : campaign.noLinkFallbackPreference,
    campaignCooldowns:
      campaign.campaignCooldowns ||
      "Keep outreach manual. Avoid contacting the same business repeatedly without a clear reason.",
    searchSuggestions: localBusinessSuggestions(campaign.searchSuggestions || [], query),
  };
}
