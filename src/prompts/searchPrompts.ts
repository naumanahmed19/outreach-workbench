import type { AppSettings, Campaign, CampaignFreshnessWindow, OldThreadBehavior, SearchDateRange, SearchSort } from "../types";
import { sourceLabels, sourceTargetContext, sourceTargetLabels } from "../lib/sourceTargets";
import { isLocalBusinessOnlyCampaign } from "../lib/localBusinessCampaign";
import { searchSourceContext } from "../lib/searchSourceContext";
import { uniqueStrings } from "../lib/utils";
import { appendPromptSuffix, campaignTypeContextLine, type PromptBuildOptions } from "./promptHelpers";

function searchDateRangeLabel(value: SearchDateRange) {
  const labels: Record<SearchDateRange, string> = {
    day: "last 24 hours",
    week: "last 7 days",
    month: "last 30 days",
    year: "last year",
    all: "all time",
  };
  return labels[value] || labels.year;
}

function searchSortLabel(value: SearchSort) {
  const labels: Record<SearchSort, string> = {
    relevance: "best match",
    latest: "latest threads first",
    activity: "most active discussions first",
  };
  return labels[value] || labels.relevance;
}

function campaignFreshnessLabel(value: CampaignFreshnessWindow) {
  const labels: Record<CampaignFreshnessWindow, string> = {
    day: "Last 24h",
    week: "Last 7d",
    month: "Last 30d",
    quarter: "Last 90d",
    year: "Last year",
    all: "Any time",
  };
  return labels[value] || labels.quarter;
}

function oldThreadBehaviorLabel(value: OldThreadBehavior) {
  const labels: Record<OldThreadBehavior, string> = {
    hide: "Hide old threads",
    lower_fit_score: "Lower fit score",
    mark_risk_high: "Mark high risk",
    allow_warn: "Allow with warning",
  };
  return labels[value] || labels.lower_fit_score;
}

const freshnessWindowLabels: Record<CampaignFreshnessWindow, string> = {
  day: "last 24 hours",
  week: "last 7 days",
  month: "last 30 days",
  quarter: "last 90 days",
  year: "last year",
  all: "any time",
};

const oldThreadBehaviorLabels: Record<OldThreadBehavior, string> = {
  hide: "hide old threads",
  lower_fit_score: "lower fit score for old threads",
  mark_risk_high: "mark old threads high risk",
  allow_warn: "allow old threads with a warning",
};

export function campaignDefaultSearchPrompt(campaign: Campaign) {
  const localBusinessOnly = isLocalBusinessOnlyCampaign(campaign);
  const topics = campaign.targetTopics.slice(0, 5).join(", ");
  const audience = campaign.targetAudience || campaign.description || "people in relevant discussion threads";
  const targets = sourceTargetLabels(campaign, { includeUrls: false }).slice(0, 5).join(", ");
  return [
    localBusinessOnly
      ? `Find relevant local businesses for ${campaign.name}.`
      : `Find relevant discussion threads for ${campaign.name}.`,
    `${campaignTypeContextLine(campaign)}.`,
    audience ? `Audience: ${audience}.` : "",
    topics ? `Topics: ${topics}.` : "",
    targets ? `Preferred source targets: ${targets}.` : "",
    campaign.excludedThreadPatterns.length ? `Exclude: ${campaign.excludedThreadPatterns.slice(0, 5).join(", ")}.` : "",
    localBusinessOnly ? "" : `Freshness: ${campaignFreshnessLabel(campaign.freshnessWindow)}; old threads: ${oldThreadBehaviorLabel(campaign.oldThreadBehavior)}.`,
  ]
    .filter(Boolean)
    .join(" ");
}

export function searchSuggestionPrompt(
  campaign: Campaign,
  existingPrompts: string[] = [],
  count = 8,
  options: PromptBuildOptions = {},
) {
  const promptCount = Math.max(4, Math.min(count, 12));
  const existing = uniqueStrings([
    ...existingPrompts,
    ...(campaign.searchSuggestions || []).map((suggestion) => suggestion.query),
  ]);

  return appendPromptSuffix(`Generate ${promptCount} high-quality saved-search suggestions for this Outreach Workbench campaign.

Return strict JSON only: an array of objects.

Each object must use:
{
  "query": string,
  "reason": string,
  "kind": "core" | "fresh" | "source",
  "source": optional one of "reddit", "hacker_news", "stackoverflow", "facebook_groups", "custom_web", "google_places"
}

Guidelines:
- These are search prompts a human can run to find discussion threads or local businesses where a helpful manual outreach step may fit.
- Be specific to the campaign's audience, topics, sources, target communities, countries, and intent.
- Use the campaign type to decide the search angle: support opportunities look for questions, lead research looks for buying signals, community engagement looks for conversations worth joining, content research looks for recurring pain points, brand monitoring looks for mentions, and market research looks for demand language and alternatives.
- Avoid duplicating existing saved searches or suggestions.
- Prefer natural language that real users would write in posts. For Local Businesses, use category plus location queries such as "dentists in Amsterdam".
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
    type: campaignTypeContextLine(campaign).replace(/^Campaign type:\s*/, ""),
    description: campaign.description,
    targetAudience: campaign.targetAudience,
    targetTopics: campaign.targetTopics,
    positiveSignals: campaign.positiveSignals,
    negativeSignals: campaign.negativeSignals,
    freshnessWindow: campaign.freshnessWindow,
  },
  null,
  2,
)}`, options);
}

export function enhancePromptPrompt(input: string, campaign: Campaign, options: PromptBuildOptions = {}) {
  return appendPromptSuffix(`You improve outreach research prompts.

Return one concise enhanced discussion-search intent only. No markdown.

User prompt: ${input}

${campaignTypeContextLine(campaign)}

Search source context:
${searchSourceContext(campaign)}

Campaign:
${JSON.stringify(campaign, null, 2)}`, options);
}

export function generateSearchQueriesPrompt(
  input: string,
  campaign: Campaign,
  options: PromptBuildOptions = {},
) {
  return appendPromptSuffix(`Generate 4 to 6 plain search phrases for finding useful online discussion threads or local business leads.

Return only a JSON array of strings.
Do not use Google-only operators such as site:, inurl:, intitle:, OR, or quoted exact-match syntax.
Do not include full URLs.
Use natural discussion-search phrases for discussion sources. For Local Businesses, use plain category plus location phrases that can be sent to Google Places.
Include location, audience, problem words, and campaign type intent when useful.

Prompt: ${input}
${campaignTypeContextLine(campaign)}
Search source context:
${searchSourceContext(campaign)}
Campaign topics: ${campaign.targetTopics.join(", ")}
Source targets:
${sourceTargetContext(campaign) || campaign.targetCommunities.join(", ")}`, options);
}

export function pipelineSearchBriefPrompt(prompt: string, campaign: Campaign) {
  const userPrompt = prompt.trim() || "Run this campaign using its saved audience, topics, signals, sources, and communities.";
  const targetContext = sourceTargetContext(campaign);
  const localBusinessOnly = isLocalBusinessOnlyCampaign(campaign);
  const lines = [
    `User prompt: ${userPrompt}`,
    `Campaign: ${campaign.name}`,
    campaignTypeContextLine(campaign),
    campaign.targetAudience ? `Target audience: ${campaign.targetAudience}` : "",
    campaign.targetTopics.length ? `Target topics: ${campaign.targetTopics.join(", ")}` : "",
    campaign.positiveSignals.length ? `Positive signals: ${campaign.positiveSignals.join(", ")}` : "",
    campaign.negativeSignals.length ? `Avoid: ${campaign.negativeSignals.join(", ")}` : "",
    campaign.excludedThreadPatterns.length ? `Exclude thread patterns: ${campaign.excludedThreadPatterns.join(", ")}` : "",
    targetContext ? `Source-specific targets:\n${targetContext}` : "",
    localBusinessOnly ? "" : `Freshness window: ${freshnessWindowLabels[campaign.freshnessWindow]}.`,
    localBusinessOnly ? "" : `Old thread handling: ${oldThreadBehaviorLabels[campaign.oldThreadBehavior]}.`,
    `Selected sources: ${searchSourceContext(campaign)}`,
    campaign.enabledSearchSources.includes("google_places")
      ? "For Local Businesses, return real business leads from Google Places; final outreach is manual."
      : "Return actual discussion threads only. Final posting is manual.",
  ].filter(Boolean);
  return lines.join("\n");
}

export function searchRunContextPrompt(input: string, campaign: Campaign, settings: AppSettings) {
  return [
    `User prompt: ${input}`,
    campaignTypeContextLine(campaign),
    `Search source context: ${searchSourceContext(campaign)}`,
    `Search settings: ${settings.maxSearchResults} results, ${searchDateRangeLabel(settings.searchDateRange)}, ${searchSortLabel(settings.searchSort)}.`,
  ].join("\n");
}
