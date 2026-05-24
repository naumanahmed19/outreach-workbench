import type { Campaign, CampaignFreshnessWindow, CampaignSuggestion, CampaignType, FacebookCaptureMode, LocalLeadFilters, OldThreadBehavior, SearchSource } from "../types";
import { isCampaignType } from "../data/campaignTypes";
import { normalizeWebsiteUrl } from "./campaignIcons";
import { normalizeFacebookCaptureMode } from "./facebookCapture";
import { normalizeLocalLeadFilters } from "./localLeadFilters";
import { sanitizeReplyTemplates } from "./replyTemplates";
import { mergeSearchSuggestions, sanitizeSearchSuggestions } from "./searchSuggestions";
import { legacyCommunitiesFromSourceTargets, normalizeCampaignSourceTargets } from "./sourceTargets";
import { uniqueStrings } from "./utils";

const allowedSources: SearchSource[] = [
  "reddit",
  "hacker_news",
  "stackoverflow",
  "facebook_groups",
  "google_places",
];
const allowedFreshnessWindows: CampaignFreshnessWindow[] = ["day", "week", "month", "quarter", "year", "all"];
const allowedOldThreadBehaviors: OldThreadBehavior[] = ["hide", "lower_fit_score", "mark_risk_high", "allow_warn"];
const allowedFacebookCaptureModes: FacebookCaptureMode[] = ["posts", "posts_and_comments"];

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

function cleanFacebookCaptureMode(value: unknown) {
  return typeof value === "string" && allowedFacebookCaptureModes.includes(value as FacebookCaptureMode)
    ? normalizeFacebookCaptureMode(value)
    : undefined;
}

function cleanCampaignType(value: unknown): CampaignType | undefined {
  return isCampaignType(value) ? value : undefined;
}

function cleanLocalLeadFilters(value: unknown): LocalLeadFilters | undefined {
  return value && typeof value === "object" ? normalizeLocalLeadFilters(value) : undefined;
}

export function sanitizeCampaignSuggestion(value: unknown): CampaignSuggestion {
  const input = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  return {
    name: cleanString(input.name),
    type: cleanCampaignType(input.type),
    description: cleanString(input.description),
    websiteUrl: normalizeWebsiteUrl(cleanString(input.websiteUrl) || ""),
    targetAudience: cleanString(input.targetAudience),
    enabledSearchSources: cleanSources(input.enabledSearchSources),
    sourceTargets: normalizeCampaignSourceTargets(input.sourceTargets, cleanStringArray(input.targetCommunities) || []),
    facebookCaptureMode: cleanFacebookCaptureMode(input.facebookCaptureMode),
    allowRedditBroadFallback: input.allowRedditBroadFallback === true ? true : undefined,
    localLeadFilters: cleanLocalLeadFilters(input.localLeadFilters),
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
    replyTemplates: sanitizeReplyTemplates(input.replyTemplates),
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
    type: suggestion.type || campaign.type,
    description: suggestion.description || campaign.description,
    websiteUrl: suggestion.websiteUrl || campaign.websiteUrl,
    targetAudience: suggestion.targetAudience || campaign.targetAudience,
    enabledSearchSources: suggestion.enabledSearchSources?.length
      ? suggestion.enabledSearchSources
      : campaign.enabledSearchSources,
    facebookCaptureMode: suggestion.facebookCaptureMode || campaign.facebookCaptureMode,
    allowRedditBroadFallback: suggestion.allowRedditBroadFallback ?? campaign.allowRedditBroadFallback,
    localLeadFilters: suggestion.localLeadFilters ?? campaign.localLeadFilters,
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
    replyTemplates: suggestion.replyTemplates?.length ? suggestion.replyTemplates : campaign.replyTemplates,
    sourceTargets,
    targetCommunities: suggestion.targetCommunities ?? legacyCommunitiesFromSourceTargets(sourceTargets),
    campaignCooldowns: suggestion.campaignCooldowns || campaign.campaignCooldowns,
    searchSuggestions: suggestion.searchSuggestions?.length
      ? mergeSearchSuggestions(campaign.searchSuggestions, suggestion.searchSuggestions)
      : campaign.searchSuggestions,
  };
}

export { campaignSuggestionPrompt } from "../prompts";
