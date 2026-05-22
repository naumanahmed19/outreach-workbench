import { isLocalBusinessOnlyCampaign } from "../../lib/localBusinessCampaign";
import { compactQueryText, localBusinessQueries } from "../shared/queryText";
import type { CampaignSearchStrategy, SourceStrategyDefinition } from "../shared/types";

export const googlePlacesSourceStrategy: SourceStrategyDefinition = {
  source: "google_places",
  label: "Local Businesses",
  providerPath: "direct_api",
  resultKind: "business_lead",
  description: "Find public local business listings through Google Places and apply lead filters from the composer.",
};

export const googlePlacesCampaignStrategy: CampaignSearchStrategy = {
  id: "google_places",
  kind: "local_business",
  sourceDefinitions: [googlePlacesSourceStrategy],
  createPlan({ prompt, campaign }) {
    const typedQuery = compactQueryText(prompt.trim());
    const useCampaignContext = !typedQuery || /^find relevant local businesses for\b/i.test(typedQuery);
    const allQueries = useCampaignContext ? localBusinessQueries(prompt, campaign) : [typedQuery];
    const visibleQueries = allQueries.slice(0, 8);
    const searchRequests = visibleQueries.slice(0, 1);
    return {
      allQueries,
      visibleQueries,
      searchRequests,
      mode: "direct_api",
      planDetail: "1 Places request",
      startDetail: `${searchRequests.length} Places request`,
    };
  },
};

export function shouldUseGooglePlacesDirectApi(campaign?: Parameters<typeof isLocalBusinessOnlyCampaign>[0]) {
  return Boolean(campaign && isLocalBusinessOnlyCampaign(campaign));
}
