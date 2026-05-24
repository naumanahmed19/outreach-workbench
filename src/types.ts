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
  | "openai"
  | "opencode"
  | "ollama"
  | "lmstudio"
  | "openai_compatible";

export type SearchProviderKind = "agent_search" | "api_search" | "codex_web_search";
export type SearchSource =
  | "hacker_news"
  | "reddit"
  | "stackoverflow"
  | "facebook_groups"
  | "custom_web"
  | "google_places";
export type SearchDateRange = "day" | "week" | "month" | "year" | "all";
export type CampaignFreshnessWindow = "day" | "week" | "month" | "quarter" | "year" | "all";
export type FacebookCaptureMode = "posts" | "posts_and_comments";
export type OpportunityContentKind = "post" | "comment";
export type OldThreadBehavior = "hide" | "lower_fit_score" | "mark_risk_high" | "allow_warn";
export type SearchSort = "relevance" | "latest" | "activity";
export type CampaignIconSource = "upload" | "favicon";
export type CampaignType =
  | "support_opportunities"
  | "lead_research"
  | "community_engagement"
  | "content_research"
  | "brand_monitoring"
  | "market_research";
export type ViewKey = "overview" | "search" | "campaigns" | "drafts" | "settings";
export type SettingsSectionKey = "general" | "providers" | "search" | "appearance" | "rules" | "history" | "data" | "about";
export type ResultSort = "best_fit" | "newest" | "lowest_risk" | "most_active";
export type ResultRiskFilter = "all" | Opportunity["riskLabel"];
export type ResultStatusFilter = "all" | OpportunityStatus;
export type ResultWebsiteFilter = "all" | "with_website" | "no_website";
export type DraftMode = "helpful" | "softer" | "no_link" | "short" | "expert";
export type CampaignFormTab = "overview" | "search" | "filters" | "reply" | "danger";
export type CampaignCreateStep = "brief" | "basics" | "search" | "filters" | "reply";
export type SearchSuggestionKind = "core" | "fresh" | "source";
export type CampaignAssistantTaskKind = "new_campaign" | "campaign_fill" | "campaign_text" | "source_targets";
export type CampaignAssistantTaskStatus = "running" | "complete" | "error";

export interface CampaignAssistantTask {
  id: string;
  kind: CampaignAssistantTaskKind;
  campaignId?: string;
  campaignName: string;
  title: string;
  detail: string;
  status: CampaignAssistantTaskStatus;
  startedAt: string;
  updatedAt: string;
}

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

export interface LocalLeadFilters {
  preferNoWebsite: boolean;
  requirePhone: boolean;
  excludeClosed: boolean;
  requireCategoryMatch: boolean;
  requireLocationMatch: boolean;
}

export interface CampaignReplyTemplate {
  id: string;
  name: string;
  instruction: string;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Campaign {
  id: string;
  name: string;
  type: CampaignType;
  description: string;
  websiteUrl: string;
  iconUrl?: string;
  iconSource?: CampaignIconSource;
  targetAudience: string;
  enabledSearchSources: SearchSource[];
  sourceTargets: CampaignSourceTarget[];
  facebookCaptureMode: FacebookCaptureMode;
  allowRedditBroadFallback: boolean;
  localLeadFilters: LocalLeadFilters;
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
  replyTemplates: CampaignReplyTemplate[];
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
  type?: CampaignType;
  description?: string;
  websiteUrl?: string;
  targetAudience?: string;
  enabledSearchSources?: SearchSource[];
  sourceTargets?: CampaignSourceTarget[];
  facebookCaptureMode?: FacebookCaptureMode;
  allowRedditBroadFallback?: boolean;
  localLeadFilters?: LocalLeadFilters;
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
  replyTemplates?: CampaignReplyTemplate[];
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
  searchSources?: SearchSource[];
  syncOnStart?: boolean;
  matchedOpportunityKeys?: string[];
  debugTrace?: SearchTraceItem[];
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
  contentKind?: OpportunityContentKind;
  authorOptional?: string;
  ageLabel: string;
  activityLabel: string;
  summary: string;
  matchReason: string;
  fitScore: number;
  riskScore: number;
  riskLabel: "low" | "medium" | "high";
  suggestedAction: string;
  relevance?: OpportunityRelevance;
  analysisStatus?: OpportunityAnalysisStatus;
  analysisError?: string;
  status: OpportunityStatus;
  createdAt: string;
  updatedAt: string;
}

export type LocalLeadContactKind =
  | "website"
  | "phone"
  | "email"
  | "contact_page"
  | "instagram"
  | "linkedin"
  | "facebook"
  | "maps";

export interface LocalLeadContact {
  id: string;
  kind: LocalLeadContactKind;
  label: string;
  value: string;
  source: "google_places" | "business_website" | "manual";
  confidence: number;
}

export type LocalLeadEnrichmentStatus = "places_only" | "website_pending" | "website_enriched" | "manual";

export interface LocalLeadSearchData {
  placeId: string;
  businessName: string;
  category: string;
  address?: string;
  website?: string;
  phone?: string;
  rating?: number;
  reviewCount?: number;
  businessStatus?: string;
  mapsUrl?: string;
  sourceQuery: string;
  contacts: LocalLeadContact[];
  enrichmentStatus: LocalLeadEnrichmentStatus;
}

export interface LocalLeadProfile extends LocalLeadSearchData {
  id: string;
  campaignId: string;
  opportunityId: string;
  searchRunId: string;
  createdAt: string;
  updatedAt: string;
}

export type OpportunityAnalysisStatus =
  | "local"
  | "pending_ai"
  | "analyzing_ai"
  | "ai_complete"
  | "ai_failed";

export type OpportunityRelevanceDimensionKey =
  | "search_intent"
  | "campaign_fit"
  | "audience_fit"
  | "source_fit"
  | "freshness"
  | "safety";

export interface OpportunityRelevanceDimension {
  key: OpportunityRelevanceDimensionKey;
  label: string;
  score: number;
  evidence: string;
}

export interface OpportunityRelevance {
  dimensions: OpportunityRelevanceDimension[];
  positiveSignals: string[];
  concerns: string[];
}

export interface OpportunityScoreContext {
  searchPrompt: string;
  enhancedPrompt?: string;
  generatedQueries?: string[];
}

export type OpportunityScore = Pick<
  Opportunity,
  "summary" | "matchReason" | "fitScore" | "riskScore" | "riskLabel" | "suggestedAction" | "relevance"
>;

export interface ThreadSnapshot {
  id: string;
  opportunityId: string;
  title: string;
  url: string;
  source: string;
  community: string;
  contentKind?: OpportunityContentKind;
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
  openAiApiKey: string;
  openAiCompatibleBaseUrl: string;
  openAiCompatibleApiKey: string;
  googlePlacesApiKey: string;
  localBusinessDefaultLocation: string;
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
  localLeadProfiles: LocalLeadProfile[];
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
  contentKind?: OpportunityContentKind;
  authorOptional?: string;
  ageLabel: string;
  activityLabel: string;
  content: string;
  localLead?: LocalLeadSearchData;
}

export interface RuleEvaluation {
  rule: GlobalRule | CampaignRule;
  triggered: boolean;
  reason: string;
}

export interface PipelineResult {
  searchRun: SearchRun;
  opportunities: Opportunity[];
  localLeadProfiles: LocalLeadProfile[];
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
