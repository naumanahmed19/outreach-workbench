import type { Campaign, CampaignFreshnessWindow, CampaignSuggestion, OldThreadBehavior, SearchSource } from "../types";
import { normalizeWebsiteUrl } from "./campaignIcons";
import { mergeSearchSuggestions, sanitizeSearchSuggestions } from "./searchSuggestions";
import { legacyCommunitiesFromSourceTargets, normalizeCampaignSourceTargets } from "./sourceTargets";
import { uniqueStrings } from "./utils";

const allowedSources: SearchSource[] = ["reddit", "hacker_news", "stackoverflow", "facebook_groups", "custom_web"];
const allowedFreshnessWindows: CampaignFreshnessWindow[] = ["day", "week", "month", "quarter", "year", "all"];
const allowedOldThreadBehaviors: OldThreadBehavior[] = ["hide", "lower_fit_score", "mark_risk_high", "allow_warn"];

function cleanString(value: unknown) {
  return typeof value === "string" ? value.trim() : undefined;
}

function cleanStringArray(value: unknown) {
  if (!Array.isArray(value)) return undefined;
  return uniqueStrings(value.map((item) => (typeof item === "string" ? item : "")).filter(Boolean));
}

function cleanSources(value: unknown) {
  if (!Array.isArray(value)) return undefined;
  const sources = uniqueStrings(value.map((item) => (typeof item === "string" ? item : "")).filter(Boolean)).filter(
    (source): source is SearchSource => allowedSources.includes(source as SearchSource),
  );
  return sources.length ? sources : undefined;
}

function cleanFreshnessWindow(value: unknown) {
  return typeof value === "string" && allowedFreshnessWindows.includes(value as CampaignFreshnessWindow)
    ? (value as CampaignFreshnessWindow)
    : undefined;
}

function cleanOldThreadBehavior(value: unknown) {
  return typeof value === "string" && allowedOldThreadBehaviors.includes(value as OldThreadBehavior)
    ? (value as OldThreadBehavior)
    : undefined;
}

export function sanitizeCampaignSuggestion(value: unknown): CampaignSuggestion {
  const input = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  return {
    name: cleanString(input.name),
    description: cleanString(input.description),
    websiteUrl: normalizeWebsiteUrl(cleanString(input.websiteUrl) || ""),
    targetAudience: cleanString(input.targetAudience),
    enabledSearchSources: cleanSources(input.enabledSearchSources),
    sourceTargets: normalizeCampaignSourceTargets(input.sourceTargets, cleanStringArray(input.targetCommunities) || []),
    freshnessWindow: cleanFreshnessWindow(input.freshnessWindow),
    oldThreadBehavior: cleanOldThreadBehavior(input.oldThreadBehavior),
    excludedThreadPatterns: cleanStringArray(input.excludedThreadPatterns),
    targetTopics: cleanStringArray(input.targetTopics),
    positiveSignals: cleanStringArray(input.positiveSignals),
    negativeSignals: cleanStringArray(input.negativeSignals),
    allowedLinks: cleanStringArray(input.allowedLinks),
    blockedLinks: cleanStringArray(input.blockedLinks),
    tonePreferences: cleanString(input.tonePreferences),
    noLinkFallbackPreference: cleanString(input.noLinkFallbackPreference),
    targetCommunities: cleanStringArray(input.targetCommunities),
    campaignCooldowns: cleanString(input.campaignCooldowns),
    searchSuggestions: sanitizeSearchSuggestions(input.searchSuggestions),
  };
}

export function mergeCampaignSuggestion(campaign: Campaign, suggestion: CampaignSuggestion): Campaign {
  const sourceTargets = suggestion.sourceTargets?.length ? suggestion.sourceTargets : campaign.sourceTargets;
  return {
    ...campaign,
    name: suggestion.name || campaign.name,
    description: suggestion.description || campaign.description,
    websiteUrl: suggestion.websiteUrl || campaign.websiteUrl,
    targetAudience: suggestion.targetAudience || campaign.targetAudience,
    enabledSearchSources: suggestion.enabledSearchSources?.length
      ? suggestion.enabledSearchSources
      : campaign.enabledSearchSources,
    freshnessWindow: suggestion.freshnessWindow || campaign.freshnessWindow,
    oldThreadBehavior: suggestion.oldThreadBehavior || campaign.oldThreadBehavior,
    excludedThreadPatterns: suggestion.excludedThreadPatterns ?? campaign.excludedThreadPatterns,
    targetTopics: suggestion.targetTopics ?? campaign.targetTopics,
    positiveSignals: suggestion.positiveSignals ?? campaign.positiveSignals,
    negativeSignals: suggestion.negativeSignals ?? campaign.negativeSignals,
    allowedLinks: suggestion.allowedLinks ?? campaign.allowedLinks,
    blockedLinks: suggestion.blockedLinks ?? campaign.blockedLinks,
    tonePreferences: suggestion.tonePreferences || campaign.tonePreferences,
    noLinkFallbackPreference: suggestion.noLinkFallbackPreference || campaign.noLinkFallbackPreference,
    sourceTargets,
    targetCommunities: suggestion.targetCommunities ?? legacyCommunitiesFromSourceTargets(sourceTargets),
    campaignCooldowns: suggestion.campaignCooldowns || campaign.campaignCooldowns,
    searchSuggestions: suggestion.searchSuggestions?.length
      ? mergeSearchSuggestions(campaign.searchSuggestions, suggestion.searchSuggestions)
      : campaign.searchSuggestions,
  };
}

export function campaignSuggestionPrompt(input: string, campaign?: Campaign) {
  return `Fill an Outreach Workbench campaign setup form from the user's brief.

Return strict JSON only. No markdown, no comments.

Fields:
{
  "name": string,
  "description": string,
  "websiteUrl": string,
  "targetAudience": string,
  "enabledSearchSources": array containing any of "reddit", "hacker_news", "stackoverflow", "facebook_groups", "custom_web",
  "sourceTargets": array of objects with { "source": one enabled source, "label": string, "url": optional string, "tags": optional string[], "enabled": true },
  "freshnessWindow": one of "day", "week", "month", "quarter", "year", "all",
  "oldThreadBehavior": one of "hide", "lower_fit_score", "mark_risk_high", "allow_warn",
  "excludedThreadPatterns": string[],
  "targetTopics": string[],
  "positiveSignals": string[],
  "negativeSignals": string[],
  "allowedLinks": string[],
  "blockedLinks": string[],
  "tonePreferences": string,
  "noLinkFallbackPreference": string,
  "targetCommunities": string[],
  "campaignCooldowns": string,
  "searchSuggestions": array of objects with { "query": string, "reason": string, "kind": "core" | "fresh" | "source", "source": optional enabled source }
}

Guidelines:
- Make the campaign focused enough to search discussion threads.
- Prefer practical, helpful, non-promotional outreach.
- Keep final posting manual; do not propose automation, mass posting, account rotation, CAPTCHA bypassing, or proxy usage.
- Negative signals should catch poor-fit threads, rule-sensitive situations, and promotional risk.
- If the user mentions communities, sources, groups, forums, links, or countries, reflect them in sourceTargets.
- If the user provides a product or website URL, set websiteUrl to the canonical URL and include it in allowedLinks when outreach may link to it.
- If website context is supplied, use its title, description, headings, and excerpt to infer the real offer before filling fields.
- Infer the campaign intent from the context: whether the website offers a product/tool, provides a service, seeks service providers, publishes content/resources, or researches a community. Encode that intent in description, targetAudience, targetTopics, positiveSignals, negativeSignals, and searchSuggestions.
- When the website offers or provides a service/tool, search for people asking for help, recommendations, alternatives, examples, templates, calculators, or solutions to the problem it solves. Do not target threads where other providers are merely advertising the same service.
- When the campaign is looking for service providers, search for people offering/providing that service and filter out buyers who are only asking for help.
- Use sourceTargets for platform-specific places: Reddit subreddits, Stack Overflow tags, Hacker News keywords, Facebook Group names/URLs, or custom forum domains.
- Add 5 to 8 searchSuggestions that the user could save and re-check later. Make them specific, varied, and grounded in the campaign audience, topics, and sourceTargets.
- Search suggestions should include natural user phrasing for the inferred intent, such as "looking for", "recommend", "how do I", "need help with", "alternative to", or provider-specific phrases when the campaign is explicitly seeking providers.
- Search suggestion kinds mean: "core" for obvious evergreen searches, "fresh" for latest/new questions, and "source" for community/source-specific searches.
- If sources are unclear, choose Reddit plus any clearly relevant developer/community source.
- Choose freshnessWindow based on the campaign: use "day" or "week" for breaking/latest needs, "quarter" for outreach to recent discussions, "year" for evergreen advice, and "all" only for evergreen reference threads.
- Use oldThreadBehavior "lower_fit_score" by default, "hide" when the user explicitly needs latest posts, "mark_risk_high" for sensitive or fast-changing topics, and "allow_warn" for evergreen templates or examples.
- Add excludedThreadPatterns for recurring low-intent threads such as "monthly question thread", "weekly discussion", "daily thread", or "megathread" only when they would be poor outreach targets for this campaign.
- Use empty arrays when the brief gives no allowed or blocked links.

User brief:
${input}

Current campaign, if this is a refinement:
${campaign ? JSON.stringify(campaign, null, 2) : "None"}`;
}
