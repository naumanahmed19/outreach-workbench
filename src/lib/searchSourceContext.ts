import { defaultSearchSources } from "../data/defaults";
import type { Campaign, SearchSource } from "../types";
import { sourceLabels, sourceTargetContext, sourceTargetLabels, sourceTargetsForSource } from "./sourceTargets";

const sourceGuidance: Record<SearchSource, string> = {
  reddit: "Reddit: use community/problem wording people would write in posts, with subreddit context when available.",
  hacker_news: "Hacker News: use founder, developer, technical, startup, and tool-evaluation wording.",
  stackoverflow: "Stack Overflow: use precise programming/problem terms and avoid broad lifestyle or consumer queries.",
  facebook_groups:
    "Facebook Groups: use saved group URLs for the Playwright capture provider and group/problem wording for ranking.",
  custom_web: "Custom Web: use saved public forum domains, community URLs, or search URL patterns; return only real thread URLs.",
  google_places:
    "Local Businesses: use Google Places-style category plus explicit location searches such as \"dentists in Amsterdam\"; avoid ambiguous \"near me\" unless a default local search location is configured. Results are business leads for manual outreach, not discussion threads.",
};

const sourceQueryHints: Record<SearchSource, string[]> = {
  reddit: ["reddit", "discussion", "advice", "recommendations"],
  hacker_news: ["hacker news", "developers", "tools", "show hn"],
  stackoverflow: ["stackoverflow", "question", "error", "implementation"],
  facebook_groups: ["facebook group", "group discussion", "community post"],
  custom_web: ["forum", "community", "discussion thread"],
  google_places: ["local business", "google places", "near me", "city business"],
};

export function enabledSources(campaign?: Pick<Campaign, "enabledSearchSources">): SearchSource[] {
  return campaign?.enabledSearchSources?.length ? campaign.enabledSearchSources : defaultSearchSources;
}

export function enabledSourceLabels(campaign?: Pick<Campaign, "enabledSearchSources">) {
  return enabledSources(campaign).map((source) => sourceLabels[source]).join(", ");
}

export function searchSourceContext(campaign: Campaign) {
  const sources = enabledSources(campaign);
  const localBusinessOnly = sources.length === 1 && sources[0] === "google_places";
  const targets = localBusinessOnly ? "" : sourceTargetContext(campaign);
  const redditTargets = sourceTargetsForSource(campaign, "reddit");
  const redditFallbackContext = sources.includes("reddit") && redditTargets.length
    ? `Reddit broad fallback: ${campaign.allowRedditBroadFallback ? "enabled after saved subreddit targets return no useful results" : "disabled; keep Reddit results inside saved subreddit targets"}.`
    : "";
  return [
    `Enabled search sources: ${enabledSourceLabels(campaign)}.`,
    "Only prepare the search brief and query plan for those enabled sources.",
    "Do not add source names, communities, or query patterns for disabled sources.",
    targets ? `Source-specific targets:\n${targets}` : "",
    redditFallbackContext,
    ...sources.map((source) => sourceGuidance[source]),
  ].join("\n");
}

export function sourceQueryTerms(campaign: Campaign) {
  return Array.from(new Set([...enabledSources(campaign).flatMap((source) => sourceQueryHints[source]), ...sourceTargetLabels(campaign)]));
}
