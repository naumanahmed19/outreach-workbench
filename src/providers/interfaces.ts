import type {
  AppState,
  Campaign,
  CampaignSuggestion,
  GlobalRule,
  OpportunityScore,
  OpportunityScoreContext,
  SearchResult,
  SearchSuggestion,
  ThreadSnapshot,
} from "../types";
import type { RewriteDraftContext } from "../prompts";

export interface LLMProvider {
  id: string;
  suggestCampaign(input: string, campaign?: Campaign): Promise<CampaignSuggestion>;
  suggestSearches(campaign: Campaign, existingPrompts?: string[], count?: number): Promise<SearchSuggestion[]>;
  enhancePrompt(input: string, campaign: Campaign): Promise<string>;
  generateSearchQueries(input: string, campaign: Campaign): Promise<string[]>;
  scoreOpportunity(
    opportunity: SearchResult,
    campaign: Campaign,
    globalRules: GlobalRule[],
    context?: OpportunityScoreContext,
  ): Promise<OpportunityScore>;
  summarizeOpportunity(opportunity: SearchResult, campaign: Campaign, context?: OpportunityScoreContext): Promise<string>;
  draftReply(thread: ThreadSnapshot, campaign: Campaign, rules: GlobalRule[]): Promise<string>;
  rewriteDraft(draft: string, instruction: string, context?: RewriteDraftContext): Promise<string>;
}

export interface SearchProvider {
  id: string;
  search(query: string, campaign?: Campaign): Promise<SearchResult[]>;
  normalizeResults(results: SearchResult[]): SearchResult[];
  getDebugSnapshot?(): unknown;
}

export interface BrowserProvider {
  openUrl(url: string): Promise<void>;
  copyDraftToClipboard(text: string): Promise<void>;
}

export interface StorageProvider {
  loadState(): Promise<AppState>;
  saveState(state: AppState): Promise<void>;
  exportState(state: AppState): Promise<string>;
  importState(json: string): Promise<AppState>;
}
