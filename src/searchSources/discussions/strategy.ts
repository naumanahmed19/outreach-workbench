import { uniqueStrings } from "../../lib/utils";
import { customWebSourceStrategy } from "../customWeb/strategy";
import { facebookGroupsSourceStrategy } from "../facebookGroups/strategy";
import { discussionQueries, shortPromptQuery } from "../shared/queryText";
import { isCombinedAgentSearch, type CampaignSearchStrategy } from "../shared/types";
import { hackerNewsSourceStrategy } from "../hackerNews/strategy";
import { redditSourceStrategy } from "../reddit/strategy";
import { stackOverflowSourceStrategy } from "../stackoverflow/strategy";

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
  createPlan({ prompt, campaign, searchId }) {
    const allQueries = discussionQueries(prompt, campaign);
    const visibleQueries = allQueries.slice(0, 8);
    const useCombinedAgentSearch = isCombinedAgentSearch(searchId);
    const searchRequests = useCombinedAgentSearch
      ? uniqueStrings([shortPromptQuery(prompt) || campaign.name, ...visibleQueries]).slice(0, 4)
      : allQueries.slice(0, 4);

    return {
      allQueries,
      visibleQueries,
      searchRequests,
      mode: useCombinedAgentSearch ? "combined_agent" : "multi_query",
      planDetail: useCombinedAgentSearch ? "1 campaign-aware request" : `${visibleQueries.length} local queries`,
      startDetail: useCombinedAgentSearch
        ? `${searchRequests.length} compact agent request${searchRequests.length === 1 ? "" : "s"}`
        : `${searchRequests.length} queries with ${searchId}`,
    };
  },
};
