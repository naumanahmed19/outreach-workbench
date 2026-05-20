export type RuleType =
  | "hard_stop"
  | "cooldown"
  | "blocked_community"
  | "blocked_topic"
  | "banned_phrase"
  | "duplicate_check"
  | "link_limit"
  | "tone_rule"
  | "safety_warning"
  | "no_link_preference";

export type RuleSeverity = "info" | "warning" | "block";

export type RuleAction =
  | "skip_thread"
  | "require_no_link"
  | "lower_fit_score"
  | "mark_risk_high"
  | "require_manual_review"
  | "block_draft"
  | "show_warning";

export type OpportunityStatus =
  | "new"
  | "reviewed"
  | "skipped"
  | "drafted"
  | "approved"
  | "copied"
  | "opened"
  | "manual_posted"
  | "archived";

export type DraftStatus = "pending" | "approved" | "copied" | "archived";

export type ProviderKind =
  | "codex"
  | "opencode"
  | "ollama"
  | "lmstudio"
  | "openai_compatible";

export type SearchProviderKind = "agent_search" | "api_search" | "codex_web_search";
export type SearchSource = "hacker_news" | "reddit" | "stackoverflow" | "facebook_groups" | "custom_web";
export type SearchDateRange = "day" | "week" | "month" | "year" | "all";
export type CampaignFreshnessWindow = "day" | "week" | "month" | "quarter" | "year" | "all";
export type OldThreadBehavior = "hide" | "lower_fit_score" | "mark_risk_high" | "allow_warn";
export type SearchSort = "relevance" | "latest" | "activity";
export type CampaignIconSource = "upload" | "favicon";
export type ViewKey = "search" | "campaigns" | "drafts" | "settings";
export type SettingsSectionKey = "general" | "providers" | "search" | "appearance" | "rules" | "history" | "data";
export type ResultSort = "best_fit" | "newest" | "lowest_risk" | "most_active";
export type ResultRiskFilter = "all" | Opportunity["riskLabel"];
export type ResultStatusFilter = "all" | OpportunityStatus;
export type DraftMode = "helpful" | "softer" | "no_link" | "short" | "expert";
export type CampaignFormTab = "overview" | "search" | "filters" | "reply" | "danger";
export type CampaignCreateStep = "brief" | "basics" | "search" | "filters" | "reply";
export type SearchSuggestionKind = "core" | "fresh" | "source";
export type AppCommand =
  | {
      id: string;
      type: "campaign";
      label: string;
      description: string;
      campaignId: string;
    }
  | {
      id: string;
      type: "search";
      label: string;
      description: string;
      campaignId: string;
      runId: string;
    }
  | {
      id: string;
      type: "view";
      label: string;
      description: string;
      view: ViewKey;
    }
  | {
      id: string;
      type: "new-campaign";
      label: string;
      description: string;
    };

export interface CampaignSourceTarget {
  id: string;
  source: SearchSource;
  label: string;
  url?: string;
  tags?: string[];
  notes?: string;
  enabled: boolean;
}

export interface Campaign {
  id: string;
  name: string;
  description: string;
  websiteUrl: string;
  iconUrl?: string;
  iconSource?: CampaignIconSource;
  targetAudience: string;
  enabledSearchSources: SearchSource[];
  sourceTargets: CampaignSourceTarget[];
  freshnessWindow: CampaignFreshnessWindow;
  oldThreadBehavior: OldThreadBehavior;
  excludedThreadPatterns: string[];
  targetTopics: string[];
  positiveSignals: string[];
  negativeSignals: string[];
  allowedLinks: string[];
  blockedLinks: string[];
  tonePreferences: string;
  noLinkFallbackPreference: string;
  targetCommunities: string[];
  campaignCooldowns: string;
  searchSuggestions: SearchSuggestion[];
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SearchSuggestion {
  id: string;
  query: string;
  reason: string;
  source?: SearchSource;
  kind: SearchSuggestionKind;
  createdAt: string;
}

export interface CampaignSuggestion {
  name?: string;
  description?: string;
  websiteUrl?: string;
  targetAudience?: string;
  enabledSearchSources?: SearchSource[];
  sourceTargets?: CampaignSourceTarget[];
  freshnessWindow?: CampaignFreshnessWindow;
  oldThreadBehavior?: OldThreadBehavior;
  excludedThreadPatterns?: string[];
  targetTopics?: string[];
  positiveSignals?: string[];
  negativeSignals?: string[];
  allowedLinks?: string[];
  blockedLinks?: string[];
  tonePreferences?: string;
  noLinkFallbackPreference?: string;
  targetCommunities?: string[];
  campaignCooldowns?: string;
  searchSuggestions?: SearchSuggestion[];
}

export interface GlobalRule {
  id: string;
  name: string;
  description: string;
  type: RuleType;
  severity: RuleSeverity;
  enabled: boolean;
  condition: string;
  action: RuleAction;
  priority: number;
  createdAt: string;
  updatedAt: string;
}

export interface CampaignRule {
  id: string;
  campaignId: string;
  name: string;
  condition: string;
  action: RuleAction;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SearchRun {
  id: string;
  savedSearchId?: string;
  campaignId: string;
  originalPrompt: string;
  enhancedPrompt: string;
  generatedQueries: string[];
  resultCount: number;
  createdAt: string;
}

export interface Opportunity {
  id: string;
  campaignId: string;
  searchRunId: string;
  title: string;
  url: string;
  source: string;
  community: string;
  authorOptional?: string;
  ageLabel: string;
  activityLabel: string;
  summary: string;
  matchReason: string;
  fitScore: number;
  riskScore: number;
  riskLabel: "low" | "medium" | "high";
  suggestedAction: string;
  status: OpportunityStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ThreadSnapshot {
  id: string;
  opportunityId: string;
  title: string;
  url: string;
  source: string;
  community: string;
  content: string;
  capturedAt: string;
}

export interface Draft {
  id: string;
  campaignId: string;
  opportunityId: string;
  threadTitle: string;
  draftText: string;
  status: DraftStatus;
  createdAt: string;
  updatedAt: string;
}

export interface HistoryItem {
  id: string;
  campaignId: string;
  opportunityId?: string;
  threadTitle: string;
  url?: string;
  action: "reviewed" | "skipped" | "copied" | "opened" | "manual_posted" | "approved" | "archived";
  wording?: string;
  createdAt: string;
}

export interface LinkUsage {
  id: string;
  campaignId: string;
  url: string;
  usedAt: string;
  context: string;
}

export interface LLMRun {
  id: string;
  provider: ProviderKind;
  operation: string;
  input: string;
  output: string;
  createdAt: string;
}

export interface AppSettings {
  provider: ProviderKind;
  openAiCompatibleBaseUrl: string;
  openAiCompatibleApiKey: string;
  llmModel: string;
  requestTimeoutMs: number;
  searchProvider: SearchProviderKind;
  maxSearchResults: number;
  searchDateRange: SearchDateRange;
  searchSort: SearchSort;
  browserBehavior: "system" | "copy_only";
  databaseLocation: string;
  theme: "light" | "system";
  requireManualFinalSubmit: boolean;
  enableAiScoring: boolean;
}

export interface AppState {
  campaigns: Campaign[];
  globalRules: GlobalRule[];
  campaignRules: CampaignRule[];
  searchRuns: SearchRun[];
  opportunities: Opportunity[];
  threadSnapshots: ThreadSnapshot[];
  drafts: Draft[];
  history: HistoryItem[];
  linkUsage: LinkUsage[];
  llmRuns: LLMRun[];
  settings: AppSettings;
  selectedCampaignId?: string;
}

export interface SearchResult {
  title: string;
  url: string;
  source: string;
  community: string;
  authorOptional?: string;
  ageLabel: string;
  activityLabel: string;
  content: string;
}

export interface RuleEvaluation {
  rule: GlobalRule | CampaignRule;
  triggered: boolean;
  reason: string;
}

export interface PipelineResult {
  searchRun: SearchRun;
  opportunities: Opportunity[];
  snapshots: ThreadSnapshot[];
  llmRuns: LLMRun[];
}

export type PipelineProgressStage =
  | "enhance_prompt"
  | "generate_queries"
  | "search_sources"
  | "deduplicate_results"
  | "score_results"
  | "store_results";

export type PipelineProgressStatus = "pending" | "running" | "complete" | "warning" | "error";

export interface PipelineProgressEvent {
  stage: PipelineProgressStage;
  label: string;
  status: PipelineProgressStatus;
  detail?: string;
  traceTitle?: string;
  traceInput?: unknown;
  traceOutput?: unknown;
  traceMeta?: unknown;
}

export interface SearchProgressStep {
  stage: PipelineProgressStage;
  label: string;
  status: PipelineProgressStatus;
  detail: string;
}

export interface SearchTraceItem {
  id: string;
  stage: PipelineProgressStage;
  label: string;
  status: PipelineProgressStatus;
  detail: string;
  title: string;
  elapsedMs: number;
  input?: unknown;
  output?: unknown;
  meta?: unknown;
}
