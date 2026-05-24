import type { LucideIcon } from "lucide-react";
import {
  Archive,
  Bot,
  Database,
  FileText,
  History,
  Info,
  LayoutDashboard,
  MessageSquareText,
  Palette,
  Search,
  ServerCog,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import type {
  CampaignCreateStep,
  FacebookCaptureMode,
  CampaignFormTab,
  CampaignFreshnessWindow,
  OldThreadBehavior,
  ProviderKind,
  RuleAction,
  RuleSeverity,
  RuleType,
  SearchDateRange,
  SearchProviderKind,
  SearchSort,
  SearchSource,
  SettingsSectionKey,
  ViewKey,
} from "../types";

export const campaignFormTabs: Array<{ id: CampaignFormTab; label: string; icon: LucideIcon }> = [
  { id: "overview", label: "Overview", icon: FileText },
  { id: "search", label: "Search", icon: Search },
  { id: "filters", label: "Filters", icon: SlidersHorizontal },
  { id: "reply", label: "Reply", icon: MessageSquareText },
  { id: "danger", label: "Danger zone", icon: Trash2 },
];

export const campaignFormTabDescriptions: Record<CampaignFormTab, string> = {
  overview: "Campaign identity, audience, and topics.",
  search: "Sources, targets, and result handling.",
  filters: "Fit signals, exclusions, and link rules.",
  reply: "Tone, outreach fallback, and cooldowns.",
  danger: "Permanent campaign actions.",
};

export const campaignCreateSteps: Array<{ id: CampaignCreateStep; label: string; icon: LucideIcon }> = [
  { id: "brief", label: "Brief", icon: Bot },
  { id: "basics", label: "Basics", icon: FileText },
  { id: "search", label: "Search", icon: Search },
  { id: "filters", label: "Filters", icon: SlidersHorizontal },
  { id: "reply", label: "Reply", icon: MessageSquareText },
];

export const views: Array<{ key: ViewKey; label: string; icon: LucideIcon }> = [
  { key: "overview", label: "Overview", icon: LayoutDashboard },
  { key: "campaigns", label: "Campaigns", icon: FileText },
  { key: "drafts", label: "Draft Queue", icon: Archive },
];

export const settingsSections: Array<{
  key: SettingsSectionKey;
  label: string;
  description: string;
  icon: LucideIcon;
}> = [
  { key: "providers", label: "Providers", description: "LLM provider and model setup.", icon: ServerCog },
  { key: "search", label: "Search", description: "Search provider, range, and scoring.", icon: Search },
  { key: "appearance", label: "Appearance", description: "Theme preferences.", icon: Palette },
  { key: "rules", label: "Global Rules", description: "Safety, cooldown, and outreach guardrails.", icon: ShieldCheck },
  { key: "history", label: "History", description: "Campaign activity and manual posting record.", icon: History },
  { key: "data", label: "Import/export", description: "Move local app JSON in or out.", icon: Database },
  { key: "about", label: "About", description: "App purpose, privacy, and local workspace details.", icon: Info },
];

export const ruleTypes: RuleType[] = [
  "hard_stop",
  "cooldown",
  "blocked_community",
  "blocked_topic",
  "banned_phrase",
  "duplicate_check",
  "link_limit",
  "tone_rule",
  "safety_warning",
  "no_link_preference",
];

export const ruleSeverities: RuleSeverity[] = ["info", "warning", "block"];

export const ruleActions: RuleAction[] = [
  "skip_thread",
  "require_no_link",
  "lower_fit_score",
  "mark_risk_high",
  "require_manual_review",
  "block_draft",
  "show_warning",
];

export const providerOptions: ProviderKind[] = [
  "codex",
  "openai",
  "opencode",
  "ollama",
  "lmstudio",
  "openai_compatible",
];

export const openAiApiBaseUrl = "https://api.openai.com/v1";
export const ollamaApiBaseUrl = "http://localhost:11434/v1";
export const lmStudioApiBaseUrl = "http://localhost:1234/v1";
export const defaultOpenAiModel = "gpt-4.1-mini";
export const fallbackCodexModelOptions = ["gpt-5.5", "gpt-5.4", "gpt-5.4-mini", "gpt-5.3-codex", "gpt-5.2"];

export const searchProviderOptions: SearchProviderKind[] = [
  "agent_search",
  "api_search",
];

export const searchSourceOptions: Array<{ id: SearchSource; label: string }> = [
  { id: "reddit", label: "Reddit" },
  { id: "hacker_news", label: "Hacker News" },
  { id: "stackoverflow", label: "Stack Overflow" },
  { id: "facebook_groups", label: "Facebook Groups" },
  { id: "google_places", label: "Local Businesses" },
];

export const sourceTargetFieldMeta: Record<SearchSource, { label: string; hint: string; placeholder: string }> = {
  reddit: {
    label: "Reddit targets",
    hint: "Subreddits, one per line.",
    placeholder: "r/UKJobs\nr/NursingUK\nr/personalfinance",
  },
  hacker_news: {
    label: "Hacker News targets",
    hint: "Keywords, modes, or community hints.",
    placeholder: "Ask HN\nShow HN\nstartup founders",
  },
  stackoverflow: {
    label: "Stack Overflow targets",
    hint: "Tags or technical topics, one per line.",
    placeholder: "salary\nfreelancing\npython",
  },
  facebook_groups: {
    label: "Facebook Group targets",
    hint: "Group URLs captured with the local Playwright browser.",
    placeholder: "UK Nurses Jobs and Pay | https://www.facebook.com/groups/example\nNHS Nurses UK",
  },
  custom_web: {
    label: "Custom web targets",
    hint: "Forum domains, community URLs, or public search URLs.",
    placeholder: "https://community.example.com\nhttps://forum.example.com/search?q=salary",
  },
  google_places: {
    label: "Local business targets",
    hint: "Business category and location searches, one per line.",
    placeholder: "dentists in Amsterdam\ngyms in Rotterdam\nplumbers near Utrecht",
  },
};

export const searchDateRangeOptions: Array<{ id: SearchDateRange; label: string; description: string }> = [
  { id: "day", label: "24h", description: "Newest discussions from the last day" },
  { id: "week", label: "7d", description: "Recent discussions from the last week" },
  { id: "month", label: "30d", description: "Recent discussions from the last month" },
  { id: "year", label: "1y", description: "Recent enough, but less sparse" },
  { id: "all", label: "All time", description: "Do not filter by date" },
];

export const campaignFreshnessOptions: Array<{ id: CampaignFreshnessWindow; label: string; description: string }> = [
  { id: "day", label: "Last 24h", description: "Only very fresh threads" },
  { id: "week", label: "Last 7d", description: "Best for active or fast-moving topics" },
  { id: "month", label: "Last 30d", description: "Recent discussions with enough volume" },
  { id: "quarter", label: "Last 90d", description: "Good default for outreach opportunities" },
  { id: "year", label: "Last year", description: "Allow slower evergreen topics" },
  { id: "all", label: "Any time", description: "Use for timeless reference threads" },
];

export const oldThreadBehaviorOptions: Array<{ id: OldThreadBehavior; label: string; description: string }> = [
  { id: "hide", label: "Hide old threads", description: "Remove results older than the freshness window" },
  { id: "lower_fit_score", label: "Lower fit score", description: "Keep them visible, but rank them lower" },
  { id: "mark_risk_high", label: "Mark high risk", description: "Keep them visible with a stronger review warning" },
  { id: "allow_warn", label: "Allow with warning", description: "Keep them visible and explain the age" },
];

export const facebookCaptureModeOptions: Array<{ id: FacebookCaptureMode; label: string; description: string }> = [
  { id: "posts", label: "Posts only", description: "Capture Facebook group posts as inbox opportunities" },
  { id: "posts_and_comments", label: "Posts + comments", description: "Capture posts and visible comments as separate opportunities" },
];

export const searchSortOptions: Array<{ id: SearchSort; label: string; description: string }> = [
  { id: "relevance", label: "Best match", description: "Prioritize closest match to the prompt" },
  { id: "latest", label: "Latest", description: "Prioritize newer threads" },
  { id: "activity", label: "Active", description: "Prioritize threads with comments or answers" },
];

export const searchResultLimitOptions = [10, 18, 25, 50];
export const sidebarSearchRunPageSize = 5;
