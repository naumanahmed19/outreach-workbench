import type { Campaign, SearchSource } from "../../types";

export type CampaignSearchStrategyKind = "discussion" | "local_business";
export type SearchRequestMode = "combined_agent" | "direct_api" | "multi_query";
export type SourceProviderPath = "agent_capable" | "api_first" | "direct_api";
export type SourceResultKind = "business_lead" | "discussion";

export interface SourceStrategyDefinition {
  source: SearchSource;
  label: string;
  providerPath: SourceProviderPath;
  resultKind: SourceResultKind;
  description: string;
}

export interface CampaignSearchPlan {
  allQueries: string[];
  visibleQueries: string[];
  searchRequests: string[];
  mode: SearchRequestMode;
  planDetail: string;
  startDetail: string;
}

export interface CampaignSearchPlanInput {
  prompt: string;
  sourcePrompt?: string;
  campaign: Campaign;
  searchId: string;
}

export interface CampaignSearchStrategy {
  id: string;
  kind: CampaignSearchStrategyKind;
  sourceDefinitions: SourceStrategyDefinition[];
  createPlan(input: CampaignSearchPlanInput): CampaignSearchPlan;
}

export function isCombinedAgentSearch(searchId: string) {
  return searchId === "codex-web-search" || searchId === "agent-search";
}
