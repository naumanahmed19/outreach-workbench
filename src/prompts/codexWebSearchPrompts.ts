import type { AppSettings, Campaign } from "../types";
import { enabledSources, enabledSourceLabels } from "../lib/searchSourceContext";
import { sourceTargetContext, sourceTargetsForSource } from "../lib/sourceTargets";
import { campaignTypeContextLine } from "./promptHelpers";

const dateRangeLabels: Record<AppSettings["searchDateRange"] | Campaign["freshnessWindow"], string> = {
  day: "last 24 hours",
  week: "last 7 days",
  month: "last 30 days",
  quarter: "last 90 days",
  year: "last year",
  all: "all time",
};

function dateRangeInstruction(settings: AppSettings, campaign?: Campaign) {
  return dateRangeLabels[campaign?.freshnessWindow || settings.searchDateRange] || dateRangeLabels.year;
}

function campaignFreshnessInstruction(campaign?: Campaign) {
  return campaign ? dateRangeLabels[campaign.freshnessWindow] : "prefer recent threads";
}

function oldThreadBehaviorInstruction(campaign?: Campaign) {
  const labels: Record<Campaign["oldThreadBehavior"], string> = {
    hide: "do not return threads older than the campaign freshness window",
    lower_fit_score: "prefer fresh threads; older evergreen threads are acceptable only if clearly useful",
    mark_risk_high: "return older threads only when important, and flag them as risky in the content",
    allow_warn: "older evergreen threads are acceptable, but include their visible age",
  };
  return campaign ? labels[campaign.oldThreadBehavior] : "prefer recent threads";
}

function sortInstruction(settings: AppSettings) {
  const labels: Record<AppSettings["searchSort"], string> = {
    relevance: "best match to the outreach intent",
    latest: "newest threads first",
    activity: "threads with stronger recent activity first",
  };
  return labels[settings.searchSort] || labels.relevance;
}

function sourceInstructions(campaign?: Campaign) {
  const sources = enabledSources(campaign);
  const redditTargets = sourceTargetsForSource(campaign, "reddit")
    .flatMap((target) => [target.url || target.label])
    .filter(Boolean);
  const customDomains = sourceTargetsForSource(campaign, "custom_web")
    .flatMap((target) => [target.url || target.label])
    .filter(Boolean);
  const facebookTargets = sourceTargetsForSource(campaign, "facebook_groups")
    .flatMap((target) => [target.url || target.label])
    .filter(Boolean);
  const domains = [
    sources.includes("reddit") ? "reddit.com" : "",
    sources.includes("hacker_news") ? "news.ycombinator.com" : "",
    sources.includes("stackoverflow") ? "stackoverflow.com" : "",
    sources.includes("facebook_groups") ? "facebook.com/groups" : "",
    sources.includes("custom_web") ? customDomains.join(", ") : "",
    sources.includes("google_places") ? "business websites and Google-indexed local business pages" : "",
  ].filter(Boolean);

  const manualNotes = [
    sources.includes("reddit") && redditTargets.length
      ? campaign?.allowRedditBroadFallback
        ? `Reddit: search saved subreddit targets first (${redditTargets.join(", ")}). Broad Reddit fallback is allowed only if target subreddits have no useful results.`
        : `Reddit: use only posts from saved subreddit targets (${redditTargets.join(", ")}). Do not return broad Reddit results outside those subreddits.`
      : "",
    sources.includes("facebook_groups")
      ? `Facebook Groups are manual/public targets. Use only public or web-search-visible group posts from these targets: ${facebookTargets.join(", ") || "saved Facebook group targets"}.`
      : "",
    sources.includes("custom_web")
      ? `Custom Web targets must be actual public forum/community thread URLs from these targets: ${customDomains.join(", ") || "saved custom targets"}.`
      : "",
    sources.includes("google_places")
      ? "Local Businesses are normally searched through the Places API. If web search is used, return public business pages with a clear website or Maps result, not scraped directories."
      : "",
  ].filter(Boolean);

  return [
    domains.length
      ? `Enabled sources: ${enabledSourceLabels(campaign)}. Search these discussion domains/targets only: ${domains.join(", ")}.`
      : "Prioritize public online discussion threads.",
    ...manualNotes,
  ].join("\n");
}

function compactCampaignContext(campaign?: Campaign) {
  if (!campaign) return "No campaign selected.";
  return [
    `Campaign: ${campaign.name}`,
    campaignTypeContextLine(campaign),
    campaign.targetAudience ? `Audience: ${campaign.targetAudience}` : "",
    campaign.targetTopics.length ? `Topics: ${campaign.targetTopics.join(", ")}` : "",
    campaign.positiveSignals.length ? `Good signals: ${campaign.positiveSignals.join(", ")}` : "",
    campaign.negativeSignals.length ? `Avoid: ${campaign.negativeSignals.join(", ")}` : "",
    campaign.excludedThreadPatterns.length ? `Exclude thread patterns: ${campaign.excludedThreadPatterns.join(", ")}` : "",
    sourceTargetContext(campaign) || (campaign.targetCommunities.length ? `Communities: ${campaign.targetCommunities.join(", ")}` : ""),
    `Freshness: ${campaignFreshnessInstruction(campaign)}`,
    `Old thread handling: ${oldThreadBehaviorInstruction(campaign)}`,
  ].filter(Boolean).join("\n");
}

export function compactSearchIntent(query: string) {
  const lines = query
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const userPrompt = lines
    .find((line) => line.toLowerCase().startsWith("user prompt:"))
    ?.replace(/^user prompt:\s*/i, "")
    .trim();
  const queryIdeas = lines
    .filter((line) => line.startsWith("- "))
    .map((line) => line.replace(/^-\s+/, "").trim())
    .filter(Boolean)
    .slice(0, 8);

  return {
    intent: userPrompt || query,
    queryIdeas: queryIdeas.length ? queryIdeas : [userPrompt || query],
  };
}

export function codexWebSearchPrompt({
  query,
  settings,
  campaign,
}: {
  query: string;
  settings: AppSettings;
  campaign?: Campaign;
}) {
  const searchIntent = compactSearchIntent(query);
  const maxResults = settings.maxSearchResults || 12;

  return {
    prompt: `Use Codex web search to find real online discussion thread opportunities for a manual outreach assistant.

Search intent:
${searchIntent.intent}

Query ideas:
${searchIntent.queryIdeas.map((item) => `- ${item}`).join("\n")}

Campaign:
${compactCampaignContext(campaign)}

${sourceInstructions(campaign)}

Search options:
- Return up to ${maxResults} results.
- Campaign freshness window: ${dateRangeInstruction(settings, campaign)}.
- Old thread handling: ${oldThreadBehaviorInstruction(campaign)}.
- Sort preference: ${sortInstruction(settings)}.

Rules:
- ${
      enabledSources(campaign).includes("google_places")
        ? "For Local Businesses, return public business lead URLs with clear business identity. For discussion sources, return only actual discussion thread URLs."
        : "Return only actual discussion thread URLs, not a domain home page, search page, profile, or submitted external article."
    }
- Every result must include a verified canonical thread URL. For Reddit, use post permalinks like https://www.reddit.com/r/{community}/comments/{id}/{slug}/.
- Do not return title-only results. If a promising title has no URL, search that exact title plus the source name and only include it when you find the actual thread URL.
- Use only the enabled source domains named above.
- Do not invent URLs or metadata. If activity or age is not visible, use "unknown".
- Match the campaign type: support opportunities need questions, lead research needs buying/problem signals, community engagement needs conversations worth joining, content research needs recurring pain points, brand monitoring needs mentions, and market research needs demand language or alternatives.
- Avoid job ads, recruiter posts, explicit no-promotion contexts, and unrelated articles.
- Do not return threads matching the campaign's excluded thread patterns.
- Final posting is always manual; do not suggest auto-posting.

Return JSON that matches the requested schema. Include at most ${maxResults} results. If no URL can be verified, return {"results":[]}.`,
    searchIntent,
  };
}
