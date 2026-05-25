import { uniqueStrings } from "../../lib/utils";
import type { SearchSource } from "../../types";
import { customWebSourceStrategy } from "../customWeb/strategy";
import { facebookGroupsSourceStrategy } from "../facebookGroups/strategy";
import { compactQueryText, discussionQueries, shortPromptQuery } from "../shared/queryText";
import { isCombinedAgentSearch, type CampaignSearchStrategy } from "../shared/types";
import { hackerNewsSourceStrategy } from "../hackerNews/strategy";
import { redditSourceStrategy } from "../reddit/strategy";
import { stackOverflowSourceStrategy } from "../stackoverflow/strategy";

const apiOnlySources = new Set<SearchSource>(["reddit", "hacker_news", "stackoverflow", "google_places"]);

function customWebRequestQuery(prompt: string, sourcePrompt?: string) {
  const rawPrompt = (sourcePrompt?.trim() || prompt.trim()).replace(/\s+/g, " ");
  return rawPrompt || shortPromptQuery(sourcePrompt?.trim() || prompt);
}

function apiSourceRequestQueries(prompt: string, sourcePrompt: string | undefined, campaignName: string, visibleQueries: string[]) {
  const explicitPromptQuery = shortPromptQuery(sourcePrompt?.trim() || "");
  const promptQuery = shortPromptQuery(prompt);
  const normalizedCampaignName = compactQueryText(campaignName).toLowerCase();
  const promptIsCampaignName = compactQueryText(promptQuery).toLowerCase() === normalizedCampaignName;
  const requests = uniqueStrings([
    explicitPromptQuery,
    ...visibleQueries,
    promptIsCampaignName ? "" : promptQuery,
  ].filter(Boolean)).slice(0, 4);

  return requests.length ? requests : [campaignName];
}

export const discussionCampaignStrategy: CampaignSearchStrategy = {
  id: "discussions",
  kind: "discussion",
  sourceDefinitions: [
    redditSourceStrategy,
    hackerNewsSourceStrategy,
    stackOverflowSourceStrategy,
    facebookGroupsSourceStrategy,
    customWebSourceStrategy,
  ],
  createPlan({ prompt, sourcePrompt, campaign, searchId }) {
    const allQueries = discussionQueries(prompt, campaign);
    const visibleQueries = allQueries.slice(0, 8);
    const facebookOnly = campaign.enabledSearchSources.length === 1 && campaign.enabledSearchSources[0] === "facebook_groups";
    if (facebookOnly) {
      const request = shortPromptQuery(sourcePrompt?.trim() || "");
      return {
        allQueries,
        visibleQueries,
        searchRequests: [request],
        mode: "direct_api",
        planDetail: "1 Facebook capture request",
        startDetail: "1 Facebook Playwright capture",
      };
    }

    const useCombinedAgentSearch = isCombinedAgentSearch(searchId);
    const apiOnlySearch = campaign.enabledSearchSources.length > 0 &&
      campaign.enabledSearchSources.every((source) => apiOnlySources.has(source));
    const hasCustomWeb = campaign.enabledSearchSources.includes("custom_web");
    const searchRequests = useCombinedAgentSearch
      ? hasCustomWeb
        ? [customWebRequestQuery(prompt, sourcePrompt) || campaign.name]
        : apiSourceRequestQueries(prompt, sourcePrompt, campaign.name, visibleQueries)
      : allQueries.slice(0, 4);

    return {
      allQueries,
      visibleQueries,
      searchRequests,
      mode: useCombinedAgentSearch ? "combined_agent" : "multi_query",
      planDetail: useCombinedAgentSearch
        ? hasCustomWeb
          ? "1 Custom Web agent request"
          : apiOnlySearch
          ? `${searchRequests.length} API source request${searchRequests.length === 1 ? "" : "s"}`
          : `${searchRequests.length} campaign-aware request${searchRequests.length === 1 ? "" : "s"}`
        : `${visibleQueries.length} local queries`,
      startDetail: useCombinedAgentSearch
        ? hasCustomWeb
          ? "1 Custom Web search"
          : apiOnlySearch
          ? `${searchRequests.length} API-backed source search${searchRequests.length === 1 ? "" : "es"}`
          : `${searchRequests.length} compact agent request${searchRequests.length === 1 ? "" : "s"}`
        : `${searchRequests.length} queries with ${searchId}`,
    };
  },
};
