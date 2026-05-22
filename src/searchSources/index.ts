import type { Campaign } from "../types";
import { customWebSourceStrategy } from "./customWeb/strategy";
import { discussionCampaignStrategy } from "./discussions/strategy";
import { facebookGroupsSourceStrategy } from "./facebookGroups/strategy";
import {
  googlePlacesCampaignStrategy,
  googlePlacesSourceStrategy,
  shouldUseGooglePlacesDirectApi,
} from "./googlePlaces/strategy";
import { hackerNewsSourceStrategy } from "./hackerNews/strategy";
import { redditSourceStrategy } from "./reddit/strategy";
import type { CampaignSearchPlanInput } from "./shared/types";
import { stackOverflowSourceStrategy } from "./stackoverflow/strategy";

export const sourceStrategies = [
  googlePlacesSourceStrategy,
  redditSourceStrategy,
  hackerNewsSourceStrategy,
  stackOverflowSourceStrategy,
  facebookGroupsSourceStrategy,
  customWebSourceStrategy,
];

export function searchStrategyForCampaign(campaign: Campaign) {
  return shouldUseGooglePlacesDirectApi(campaign)
    ? googlePlacesCampaignStrategy
    : discussionCampaignStrategy;
}

export function createCampaignSearchPlan(input: CampaignSearchPlanInput) {
  return searchStrategyForCampaign(input.campaign).createPlan(input);
}

export { shouldUseGooglePlacesDirectApi };
