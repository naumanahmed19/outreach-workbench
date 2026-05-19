import {
  FormEvent,
  type KeyboardEvent,
  ReactNode,
  type MouseEvent,
  type PointerEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Popover as BasePopover } from "@base-ui-components/react/popover";
import { Select as BaseSelect } from "@base-ui-components/react/select";
import {
  Archive,
  AlertTriangle,
  ArrowUpDown,
  BarChart3,
  Bot,
  Bug,
  Check,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Clipboard,
  Database,
  ExternalLink,
  FileText,
  History,
  Link2Off,
  Loader2,
  MessageSquareText,
  Maximize2,
  Minus,
  MoreHorizontal,
  PanelLeft,
  Palette,
  Pencil,
  Plus,
  RefreshCcw,
  Search,
  SendHorizontal,
  ServerCog,
  Settings2,
  ShieldCheck,
  SkipForward,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "./components/ui/button";
import { Badge } from "./components/ui/badge";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "./components/ui/alert-dialog";
import { Input } from "./components/ui/input";
import { Textarea } from "./components/ui/textarea";
import { Select } from "./components/ui/select";
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "./components/ui/command";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuTrigger,
} from "./components/ui/context-menu";
import { Menu, MenuContent, MenuGroup, MenuItem, MenuLabel, MenuTrigger } from "./components/ui/menu";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
} from "./components/ui/sidebar";
import { Switch } from "./components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./components/ui/tabs";
import { createTooltipHandle, Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "./components/ui/tooltip";
import { SectionSidebar } from "./components/layout/section-sidebar";
import { CampaignIconAvatar, CampaignIconField } from "./components/campaign/campaign-icon";
import {
  SettingsInput,
  SettingsPanel,
  SettingsRow,
  SettingsSegmented,
  SettingsSelect,
  SettingsToggle,
} from "./components/settings/settings-form";
import { createBlankRule, createEmptyCampaign, defaultAppState } from "./data/defaults";
import { useDebouncedEffect } from "./hooks/useDebouncedEffect";
import { runAgentPipeline } from "./lib/agentPipeline";
import { mergeCampaignSuggestion, sanitizeCampaignSuggestion } from "./lib/campaignSuggestions";
import { normalizeDiscussionUrl } from "./lib/discussionUrls";
import { draftReplyPrompt, rewriteDraftPrompt } from "./lib/replyPrompt";
import { evaluateGlobalRules } from "./lib/rules";
import {
  legacyCommunitiesFromSourceTargets,
  replaceSourceTargets,
  sourceLabels,
  sourceTargetDisplayValue,
  sourceTargetLabels,
  sourceTargetContext,
  sourceTargetsForSource,
  targetsFromLines,
} from "./lib/sourceTargets";
import { cn, createId, formatLines, nowIso, parseLines, riskTone, scoreLabel } from "./lib/utils";
import { DesktopBrowserProvider } from "./providers/browserProvider";
import { createLLMProvider, createSearchProvider } from "./providers/providerFactory";
import { requestJson } from "./providers/httpClient";
import { createStorageProvider } from "./storage";
import type {
  AppSettings,
  AppState,
  Campaign,
  CampaignFreshnessWindow,
  CampaignSourceTarget,
  Draft,
  GlobalRule,
  HistoryItem,
  OldThreadBehavior,
  Opportunity,
  OpportunityStatus,
  PipelineProgressEvent,
  PipelineProgressStage,
  PipelineProgressStatus,
  ProviderKind,
  RuleAction,
  RuleSeverity,
  RuleType,
  SearchRun,
  SearchDateRange,
  SearchResult,
  SearchProviderKind,
  SearchSource,
  SearchSort,
} from "./types";

type ViewKey = "search" | "campaigns" | "drafts" | "settings";
type SettingsSectionKey = "general" | "providers" | "search" | "appearance" | "rules" | "history" | "data";
type ResultSort = "best_fit" | "newest" | "lowest_risk" | "most_active";
type ResultRiskFilter = "all" | Opportunity["riskLabel"];
type ResultStatusFilter = "all" | OpportunityStatus;
type DraftMode = "helpful" | "softer" | "no_link" | "short" | "expert";
type CampaignFormTab = "overview" | "search" | "filters" | "reply" | "danger";
type CampaignCreateStep = "brief" | "basics" | "search" | "filters" | "reply";
type AppCommand =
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
interface SearchProgressStep {
  stage: PipelineProgressStage;
  label: string;
  status: PipelineProgressStatus;
  detail: string;
}

interface SearchTraceItem {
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

const defaultSearchSteps: SearchProgressStep[] = [
  { stage: "enhance_prompt", label: "Brief", status: "pending", detail: "Waiting" },
  { stage: "generate_queries", label: "Plan", status: "pending", detail: "Waiting" },
  { stage: "search_sources", label: "Search", status: "pending", detail: "Waiting" },
  { stage: "deduplicate_results", label: "Dedupe", status: "pending", detail: "Waiting" },
  { stage: "score_results", label: "Score", status: "pending", detail: "Waiting" },
  { stage: "store_results", label: "Save", status: "pending", detail: "Waiting" },
];

const draftModeOptions: Array<{ mode: DraftMode; label: string; instruction?: string }> = [
  { mode: "helpful", label: "Helpful" },
  { mode: "softer", label: "Softer", instruction: "Rewrite softer and less promotional" },
  { mode: "no_link", label: "No link", instruction: "Create a no-link version" },
  { mode: "short", label: "Short", instruction: "Make this shorter and more direct" },
  { mode: "expert", label: "Expert", instruction: "Make this more specific and expert, without sounding promotional" },
];

function draftModeLabel(mode: DraftMode) {
  return draftModeOptions.find((option) => option.mode === mode)?.label || mode;
}

function draftModeInstruction(mode: DraftMode) {
  return draftModeOptions.find((option) => option.mode === mode)?.instruction;
}

function DraftingBadge() {
  return (
    <Badge tone="warning" className="gap-1">
      <Loader2 className="h-3 w-3 animate-spin" />
      Drafting
    </Badge>
  );
}

function DraftErrorBadge({ message }: { message: string }) {
  return (
    <Badge tone="destructive" className="gap-1" title={message}>
      <AlertTriangle className="h-3 w-3" />
      Draft failed
    </Badge>
  );
}

function DotMetric({
  label,
  dotClassName,
}: {
  label: ReactNode;
  dotClassName: string;
}) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
      <span className={cn("h-1.5 w-1.5 rounded-full", dotClassName)} />
      <span>{label}</span>
    </span>
  );
}

function RedditLogoIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <circle cx="12" cy="12" r="11" fill="currentColor" />
      <path
        fill="#fff"
        d="M17.8 10.1c.3-.2.6-.3 1-.3 1 0 1.8.8 1.8 1.8 0 .7-.5 1.4-1.1 1.7v.5c0 2.8-3.4 5.1-7.5 5.1s-7.5-2.3-7.5-5.1v-.5c-.7-.3-1.1-1-1.1-1.7 0-1 .8-1.8 1.8-1.8.4 0 .7.1 1 .3 1.4-.9 3.1-1.4 5.1-1.5l1.1-3.4 3 .7c.2-.4.6-.7 1.1-.7.6 0 1.1.5 1.1 1.1s-.5 1.1-1.1 1.1c-.5 0-1-.4-1.1-.9l-2.2-.5-.8 2.6c1.7.1 3.3.6 4.6 1.5Z"
      />
      <circle cx="9.1" cy="13.3" r="0.9" fill="currentColor" />
      <circle cx="14.9" cy="13.3" r="0.9" fill="currentColor" />
      <path
        d="M9.2 15.7c.7.6 1.6.9 2.8.9s2.1-.3 2.8-.9"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="1.15"
      />
    </svg>
  );
}

function HackerNewsLogoIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <rect x="2" y="2" width="20" height="20" rx="4" fill="currentColor" />
      <path d="M7.2 6h2.4l2.4 4.5L14.4 6h2.4l-3.7 6.5V18h-2.2v-5.5L7.2 6Z" fill="#fff" />
    </svg>
  );
}

function StackOverflowLogoIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <path d="M5 15.5h2v3h10v-3h2v5H5v-5Z" fill="currentColor" />
      <path d="M8 17h8v1.5H8V17Zm.3-3.2 7.8 1.6-.3 1.4L8 15.2l.3-1.4Zm1.2-3 7.2 3.3-.6 1.3-7.2-3.3.6-1.3Zm2-2.7 6 5-.9 1.1-6-5 .9-1.1Zm3-2.2 4.4 6.5-1.2.8-4.4-6.5 1.2-.8Z" fill="currentColor" />
    </svg>
  );
}

function SourceIcon({ source, compact = false }: { source: string; compact?: boolean }) {
  const meta = sourceIconMeta(source);
  const Icon = meta.icon;
  return (
    <span
      aria-label={source}
      title={source}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-md ring-1",
        compact ? "h-4 w-4" : "h-5 w-5",
        meta.className,
      )}
    >
      <Icon className={compact ? meta.compactIconClassName : meta.iconClassName} />
    </span>
  );
}

function providerRunPayload(settings: AppSettings, prompt: string) {
  const model = settings.provider === "codex"
    ? settings.llmModel.trim() && !settings.llmModel.includes(":") && settings.llmModel !== "local-model"
      ? settings.llmModel.trim()
      : null
    : settings.llmModel.trim() || null;
  const isCliProvider = settings.provider === "opencode" || settings.provider === "codex";
  const fallbackTimeout = isCliProvider ? cliProviderDefaultTimeoutMs : 45000;

  return {
    prompt,
    model,
    timeoutMs: Math.max(settings.requestTimeoutMs || fallbackTimeout, isCliProvider ? cliProviderMinimumTimeoutMs : 1000),
  };
}

const campaignFormTabs: Array<{ id: CampaignFormTab; label: string; icon: typeof Search }> = [
  { id: "overview", label: "Overview", icon: FileText },
  { id: "search", label: "Search", icon: Search },
  { id: "filters", label: "Filters", icon: SlidersHorizontal },
  { id: "reply", label: "Reply", icon: MessageSquareText },
  { id: "danger", label: "Danger zone", icon: Trash2 },
];
const campaignFormTabDescriptions: Record<CampaignFormTab, string> = {
  overview: "Campaign identity, audience, and topics.",
  search: "Sources, target communities, and freshness.",
  filters: "Fit signals, exclusions, and link rules.",
  reply: "Tone, no-link fallback, and cooldowns.",
  danger: "Permanent campaign actions.",
};
const campaignCreateSteps: Array<{ id: CampaignCreateStep; label: string; icon: typeof Search }> = [
  { id: "brief", label: "Brief", icon: Bot },
  { id: "basics", label: "Basics", icon: FileText },
  { id: "search", label: "Search", icon: Search },
  { id: "filters", label: "Filters", icon: SlidersHorizontal },
  { id: "reply", label: "Reply", icon: MessageSquareText },
];

const views: Array<{ key: ViewKey; label: string; icon: typeof Search }> = [
  { key: "campaigns", label: "Campaigns", icon: FileText },
  { key: "drafts", label: "Draft Queue", icon: Archive },
];

const settingsSections: Array<{ key: SettingsSectionKey; label: string; description: string; icon: typeof Search }> = [
  { key: "general", label: "General", description: "Local behavior and database.", icon: SlidersHorizontal },
  { key: "providers", label: "Providers", description: "LLM provider and model setup.", icon: ServerCog },
  { key: "search", label: "Search", description: "Search provider, range, and scoring.", icon: Search },
  { key: "appearance", label: "Appearance", description: "Theme preferences.", icon: Palette },
  { key: "rules", label: "Global Rules", description: "Safety, cooldown, and outreach guardrails.", icon: ShieldCheck },
  { key: "history", label: "History", description: "Campaign activity and manual posting record.", icon: History },
  { key: "data", label: "Import/export", description: "Move local app JSON in or out.", icon: Database },
];

const ruleTypes: RuleType[] = [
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

const ruleSeverities: RuleSeverity[] = ["info", "warning", "block"];
const ruleActions: RuleAction[] = [
  "skip_thread",
  "require_no_link",
  "lower_fit_score",
  "mark_risk_high",
  "require_manual_review",
  "block_draft",
  "show_warning",
];

const providerOptions: ProviderKind[] = [
  "codex",
  "opencode",
  "ollama",
  "lmstudio",
  "openai_compatible",
];
const fallbackCodexModelOptions = ["gpt-5.5", "gpt-5.4", "gpt-5.4-mini", "gpt-5.3-codex", "gpt-5.2"];

const searchProviderOptions: SearchProviderKind[] = [
  "agent_search",
  "api_search",
];
const searchSourceOptions: Array<{ id: SearchSource; label: string }> = [
  { id: "reddit", label: "Reddit" },
  { id: "hacker_news", label: "Hacker News" },
  { id: "stackoverflow", label: "Stack Overflow" },
  { id: "facebook_groups", label: "Facebook Groups" },
  { id: "custom_web", label: "Custom Web" },
];
const sourceTargetFieldMeta: Record<SearchSource, { label: string; hint: string; placeholder: string }> = {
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
    hint: "Group names or URLs. These are manual/public-search targets only.",
    placeholder: "UK Nurses Jobs and Pay | https://www.facebook.com/groups/example\nNHS Nurses UK",
  },
  custom_web: {
    label: "Custom web targets",
    hint: "Forum domains, community URLs, or public search URLs.",
    placeholder: "https://community.example.com\nhttps://forum.example.com/search?q=salary",
  },
};
const sourceTargetAiInstructions: Record<SearchSource, string> = {
  reddit:
    "Suggest relevant subreddits only, formatted as r/Subreddit. Prefer active communities where people ask for help or recommendations.",
  hacker_news:
    "Suggest Hacker News target modes or keyword clusters, such as Ask HN, Show HN, or concise founder/developer search topics.",
  stackoverflow:
    "Suggest Stack Overflow tags or precise technical topics only. Keep them short and tag-like.",
  facebook_groups:
    "Suggest Facebook Group names or public group URLs when known. Do not suggest scraping, login automation, posting automation, or private-data access.",
  custom_web:
    "Suggest public forum/community domains or URLs where real discussion threads can be found. Prefer communities with public thread pages.",
};
const searchDateRangeOptions: Array<{ id: SearchDateRange; label: string; description: string }> = [
  { id: "day", label: "24h", description: "Newest discussions from the last day" },
  { id: "week", label: "7d", description: "Recent discussions from the last week" },
  { id: "month", label: "30d", description: "Recent discussions from the last month" },
  { id: "year", label: "1y", description: "Recent enough, but less sparse" },
  { id: "all", label: "All time", description: "Do not filter by date" },
];
const campaignFreshnessOptions: Array<{ id: CampaignFreshnessWindow; label: string; description: string }> = [
  { id: "day", label: "Last 24h", description: "Only very fresh threads" },
  { id: "week", label: "Last 7d", description: "Best for active or fast-moving topics" },
  { id: "month", label: "Last 30d", description: "Recent discussions with enough volume" },
  { id: "quarter", label: "Last 90d", description: "Good default for outreach opportunities" },
  { id: "year", label: "Last year", description: "Allow slower evergreen topics" },
  { id: "all", label: "Any time", description: "Use for timeless reference threads" },
];
const oldThreadBehaviorOptions: Array<{ id: OldThreadBehavior; label: string; description: string }> = [
  { id: "hide", label: "Hide old threads", description: "Remove results older than the freshness window" },
  { id: "lower_fit_score", label: "Lower fit score", description: "Keep them visible, but rank them lower" },
  { id: "mark_risk_high", label: "Mark high risk", description: "Keep them visible with a stronger review warning" },
  { id: "allow_warn", label: "Allow with warning", description: "Keep them visible and explain the age" },
];
const searchSortOptions: Array<{ id: SearchSort; label: string; description: string }> = [
  { id: "relevance", label: "Best match", description: "Prioritize closest match to the prompt" },
  { id: "latest", label: "Latest", description: "Prioritize newer threads" },
  { id: "activity", label: "Active", description: "Prioritize threads with comments or answers" },
];
const searchResultLimitOptions = [10, 18, 25, 50];
const browserProvider = new DesktopBrowserProvider();
const sidebarSearchRunPageSize = 5;
const newSearchRunPrefix = "__new_search__";
const cliProviderDefaultTimeoutMs = 180000;
const cliProviderMinimumTimeoutMs = 120000;

interface OllamaTagsResponse {
  models?: Array<{ name?: string; model?: string }>;
}

interface OpenAIModelsResponse {
  data?: Array<{ id?: string }>;
}

function upsertById<T extends { id: string }>(items: T[], next: T) {
  return items.map((item) => (item.id === next.id ? next : item));
}

function removeById<T extends { id: string }>(items: T[], id: string) {
  return items.filter((item) => item.id !== id);
}

function statusTone(status: string) {
  if (status === "approved" || status === "copied" || status === "opened" || status === "manual_posted") {
    return "success";
  }
  if (status === "skipped" || status === "archived") return "warning";
  return "muted";
}

function statusLabel(status: string) {
  return status.replace(/_/g, " ");
}

function sourceIconMeta(source: string) {
  const normalized = source.toLowerCase();
  if (normalized.includes("reddit")) {
    return {
      icon: RedditLogoIcon,
      className: "bg-transparent text-[#ff4500] ring-transparent",
      iconClassName: "h-5 w-5",
      compactIconClassName: "h-4 w-4",
    };
  }
  if (normalized.includes("hacker")) {
    return {
      icon: HackerNewsLogoIcon,
      className: "bg-transparent text-[#ff6600] ring-transparent",
      iconClassName: "h-5 w-5",
      compactIconClassName: "h-4 w-4",
    };
  }
  if (normalized.includes("stack")) {
    return {
      icon: StackOverflowLogoIcon,
      className: "bg-orange-50 text-orange-600 ring-orange-200",
      iconClassName: "h-3.5 w-3.5",
      compactIconClassName: "h-3 w-3",
    };
  }
  return {
    icon: Search,
    className: "bg-slate-100 text-slate-600 ring-slate-200",
    iconClassName: "h-3.5 w-3.5",
    compactIconClassName: "h-3 w-3",
  };
}

function riskDotClass(label: Opportunity["riskLabel"]) {
  if (label === "low") return "bg-emerald-500";
  if (label === "medium") return "bg-amber-500";
  return "bg-red-500";
}

function statusDotClass(status: OpportunityStatus) {
  if (status === "approved" || status === "manual_posted") return "bg-emerald-500";
  if (status === "copied" || status === "opened" || status === "reviewed") return "bg-blue-500";
  if (status === "drafted") return "bg-violet-500";
  if (status === "skipped") return "bg-amber-500";
  if (status === "archived") return "bg-slate-400";
  return "bg-muted-foreground/50";
}

function progressTone(status: PipelineProgressStatus) {
  if (status === "complete") return "success";
  if (status === "warning") return "warning";
  if (status === "error") return "destructive";
  return "muted";
}

function formatElapsed(ms: number) {
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(ms < 10000 ? 1 : 0)}s`;
}

function formatTraceValue(value: unknown) {
  if (typeof value === "string") return value;
  return JSON.stringify(value, null, 2);
}

function traceJsonValue(value: unknown) {
  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message,
      stack: value.stack,
    };
  }
  return value;
}

function formatPipelineLogs(trace: SearchTraceItem[], isRunning: boolean) {
  const elapsedMs = trace.at(-1)?.elapsedMs || 0;
  return JSON.stringify(
    {
      copiedAt: new Date().toISOString(),
      isRunning,
      elapsedMs,
      elapsedLabel: formatElapsed(elapsedMs),
      eventCount: trace.length,
      events: trace.map((item) => ({
        id: item.id,
        stage: item.stage,
        label: item.label,
        status: item.status,
        detail: item.detail,
        title: item.title,
        elapsedMs: item.elapsedMs,
        input: traceJsonValue(item.input),
        output: traceJsonValue(item.output),
        meta: traceJsonValue(item.meta),
      })),
    },
    null,
    2,
  );
}

async function copyTextWithFallback(text: string) {
  try {
    await browserProvider.copyDraftToClipboard(text);
    return;
  } catch {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "true");
    textarea.style.position = "fixed";
    textarea.style.left = "-9999px";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const copied = document.execCommand("copy");
    textarea.remove();
    if (!copied) throw new Error("Clipboard copy failed.");
  }
}

function waitForBrowserPaint() {
  return new Promise<void>((resolve) => {
    window.requestAnimationFrame(() => window.setTimeout(resolve, 0));
  });
}

function traceStageLabel(stage: PipelineProgressStage) {
  return defaultSearchSteps.find((step) => step.stage === stage)?.label || stage;
}

function shouldRetireRunningTrace(status: PipelineProgressStatus) {
  return status === "complete" || status === "warning" || status === "error";
}

function ProgressStatusIcon({ status }: { status: PipelineProgressStatus }) {
  if (status === "complete") return <Check className="h-3.5 w-3.5 text-emerald-600" />;
  if (status === "warning" || status === "error") return <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />;
  if (status === "running") return <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />;
  return <CircleHelp className="h-3.5 w-3.5 text-muted-foreground" />;
}

function opportunityActivityValue(activityLabel: string) {
  const numbers = activityLabel.match(/\d+/g)?.map(Number) || [];
  return numbers.reduce((total, value) => total + value, 0);
}

function campaignExclusionPatterns(campaign?: Pick<Campaign, "excludedThreadPatterns">) {
  return (campaign?.excludedThreadPatterns || [])
    .map((pattern) => pattern.trim().toLowerCase())
    .filter((pattern) => pattern.length > 1);
}

function opportunityMatchesCampaignExclusion(opportunity: Opportunity, campaign?: Pick<Campaign, "excludedThreadPatterns">) {
  const patterns = campaignExclusionPatterns(campaign);
  if (!patterns.length) return false;
  const text = [
    opportunity.title,
    opportunity.source,
    opportunity.community,
    opportunity.url,
    opportunity.summary,
    opportunity.matchReason,
  ].join(" ").toLowerCase();
  return patterns.some((pattern) => text.includes(pattern));
}

function providerLabel(value: string) {
  const labels: Record<string, string> = {
    codex: "Codex CLI",
    opencode: "OpenCode",
    ollama: "Ollama",
    lmstudio: "LM Studio",
    openai_compatible: "OpenAI-compatible",
    agent_search: "Agent search",
    codex_web_search: "Codex web search",
    api_search: "API source search",
  };
  return labels[value] || value;
}

function defaultModelForProvider(provider: ProviderKind) {
  if (provider === "codex") return fallbackCodexModelOptions[0];
  if (provider === "ollama") return "llama3.1";
  if (provider === "opencode") return "opencode/big-pickle";
  return "local-model";
}

function campaignDefaultSearchPrompt(campaign: Campaign) {
  const topics = campaign.targetTopics.slice(0, 5).join(", ");
  const audience = campaign.targetAudience || campaign.description || "people in relevant discussion threads";
  const targets = sourceTargetLabels(campaign).slice(0, 5).join(", ");
  return [
    `Find relevant discussion threads for ${campaign.name}.`,
    audience ? `Audience: ${audience}.` : "",
    topics ? `Topics: ${topics}.` : "",
    targets ? `Preferred source targets: ${targets}.` : "",
    campaign.excludedThreadPatterns.length ? `Exclude: ${campaign.excludedThreadPatterns.slice(0, 5).join(", ")}.` : "",
    `Freshness: ${campaignFreshnessLabel(campaign.freshnessWindow)}; old threads: ${oldThreadBehaviorLabel(campaign.oldThreadBehavior)}.`,
  ]
    .filter(Boolean)
    .join(" ");
}

function mergeSourceTargets(
  existingTargets: CampaignSourceTarget[],
  source: SearchSource,
  suggestions: CampaignSourceTarget[],
) {
  const current = existingTargets.filter((target) => target.source === source);
  const seen = new Set<string>();
  const merged = [...current, ...suggestions.filter((target) => target.source === source)].filter((target) => {
    const key = `${target.source}:${target.url || ""}:${target.label}`.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return target.label.trim();
  });
  return replaceSourceTargets(existingTargets, source, merged);
}

function searchRunLabel(run: Pick<SearchRun, "originalPrompt" | "createdAt">) {
  const date = new Date(run.createdAt);
  const dateLabel = Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  return `${run.originalPrompt}${dateLabel ? ` · ${dateLabel}` : ""}`;
}

function createNewSearchDraftId(campaignId: string) {
  return `${newSearchRunPrefix}_${campaignId}_${Date.now().toString(36)}`;
}

function isNewSearchDraftId(value?: string) {
  return Boolean(value?.startsWith(newSearchRunPrefix));
}

function opportunityKey(opportunity: Pick<Opportunity, "url" | "title">) {
  return normalizeDiscussionUrl(opportunity.url || opportunity.title);
}

function opportunityStatusRank(status: OpportunityStatus) {
  const ranks: Record<OpportunityStatus, number> = {
    new: 0,
    reviewed: 1,
    opened: 2,
    drafted: 3,
    copied: 4,
    approved: 5,
    manual_posted: 6,
    skipped: 7,
    archived: 8,
  };
  return ranks[status] ?? 0;
}

function shouldIgnoreOpportunityRowClick(event: MouseEvent<HTMLElement>) {
  const target = event.target;
  if (!(target instanceof Element)) return false;
  return Boolean(target.closest("button, a, input, select, textarea, summary, details"));
}

function selectOpportunityFromRow(
  event: MouseEvent<HTMLElement>,
  opportunity: Opportunity,
  onSelect: (opportunity: Opportunity) => void,
) {
  if (shouldIgnoreOpportunityRowClick(event)) return;
  onSelect(opportunity);
}

function selectOpportunityFromKeyboard(
  event: KeyboardEvent<HTMLElement>,
  opportunity: Opportunity,
  onSelect: (opportunity: Opportunity) => void,
) {
  if (event.target !== event.currentTarget) return;
  if (event.key !== "Enter" && event.key !== " ") return;
  event.preventDefault();
  onSelect(opportunity);
}

function chooseInboxOpportunity(current: Opportunity, next: Opportunity) {
  const currentRank = opportunityStatusRank(current.status);
  const nextRank = opportunityStatusRank(next.status);
  if (nextRank !== currentRank) return nextRank > currentRank ? next : current;
  if (next.fitScore !== current.fitScore) return next.fitScore > current.fitScore ? next : current;
  return next.createdAt.localeCompare(current.createdAt) > 0 ? next : current;
}

function uniqueCampaignOpportunities(opportunities: Opportunity[]) {
  const byUrl = new Map<string, Opportunity>();
  for (const opportunity of opportunities) {
    const key = opportunityKey(opportunity);
    const existing = byUrl.get(key);
    byUrl.set(key, existing ? chooseInboxOpportunity(existing, opportunity) : opportunity);
  }
  return Array.from(byUrl.values());
}

function errorMessage(error: unknown, fallback = "Provider failed") {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  if (error && typeof error === "object" && "message" in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string") return message;
  }
  return fallback;
}

function draftProviderErrorMessage(error: unknown, settings: AppSettings) {
  const raw = errorMessage(error, "Draft generation failed").trim();
  const provider = providerLabel(settings.provider);
  const timeoutMatch = raw.match(/timed out after\s+(\d+)\s*ms/i);
  if (timeoutMatch) {
    const seconds = Math.round(Number(timeoutMatch[1]) / 1000);
    return `${provider} timed out after ${seconds}s while generating the draft. Try again, raise Request timeout, or switch to a faster model.`;
  }
  if (/unable to start opencode cli/i.test(raw)) {
    return "Could not start OpenCode CLI. Check that OpenCode is installed, logged in, and available on PATH or OPENCODE_EXECUTABLE.";
  }
  if (/unable to start codex cli/i.test(raw)) {
    return "Could not start Codex CLI. Check that Codex is installed, logged in, and available on PATH or CODEX_EXECUTABLE.";
  }
  if (/returned an empty/i.test(raw) || /empty reply/i.test(raw)) {
    return `${provider} returned an empty draft. Try regenerating, switching model, or shortening the prompt.`;
  }
  if (/prompt is empty/i.test(raw)) {
    return "Draft generation could not start because the prompt was empty.";
  }
  return `${provider}: ${raw}`;
}

async function listOllamaModels(timeoutMs = 5000) {
  const errors: string[] = [];

  try {
    const tags = await requestJson<OllamaTagsResponse>("http://localhost:11434/api/tags", {
      timeoutMs,
      useDevProxy: true,
    });
    const names = (tags.models || [])
      .map((model) => model.name || model.model)
      .filter((name): name is string => Boolean(name?.trim()));
    if (names.length) return Array.from(new Set(names)).sort();
  } catch (error) {
    errors.push(error instanceof Error ? error.message : String(error));
  }

  try {
    const models = await requestJson<OpenAIModelsResponse>("http://localhost:11434/v1/models", {
      timeoutMs,
      useDevProxy: true,
    });
    const names = (models.data || [])
      .map((model) => model.id)
      .filter((name): name is string => Boolean(name?.trim()));
    if (names.length) return Array.from(new Set(names)).sort();
  } catch (error) {
    errors.push(error instanceof Error ? error.message : String(error));
  }

  throw new Error(errors[0] || "Ollama returned no models.");
}

async function listOpenCodeModels() {
  if (window.__TAURI_INTERNALS__) {
    const { invoke } = await import("@tauri-apps/api/core");
    return invoke<string[]>("list_opencode_models");
  }
  if (import.meta.env.DEV) {
    const response = await fetch("/__outreach_opencode_models");
    const json = (await response.json().catch(() => ({}))) as { models?: string[]; error?: string };
    if (!response.ok || !json.models?.length) {
      throw new Error(json.error || "OpenCode returned no visible models.");
    }
    return json.models;
  }
  throw new Error("OpenCode model listing requires the Tauri desktop app.");
}

function isProviderKind(value: unknown): value is ProviderKind {
  return typeof value === "string" && providerOptions.includes(value as ProviderKind);
}

function isSearchProviderKind(value: unknown): value is SearchProviderKind {
  return typeof value === "string" && searchProviderOptions.includes(value as SearchProviderKind);
}

function isSearchDateRange(value: unknown): value is SearchDateRange {
  return typeof value === "string" && searchDateRangeOptions.some((option) => option.id === value);
}

function isSearchSort(value: unknown): value is SearchSort {
  return typeof value === "string" && searchSortOptions.some((option) => option.id === value);
}

function sanitizeSettings(settings: AppSettings, codexModels = fallbackCodexModelOptions): AppSettings {
  const provider = isProviderKind(settings.provider) ? settings.provider : "codex";
  const visibleCodexModels = codexModels.length ? codexModels : fallbackCodexModelOptions;
  const searchProvider =
    provider === "codex"
      ? "codex_web_search"
      : isSearchProviderKind(settings.searchProvider)
        ? settings.searchProvider
        : "agent_search";
  const llmModel =
    provider === "codex"
      ? visibleCodexModels.includes(settings.llmModel)
        ? settings.llmModel
        : visibleCodexModels[0]
      : settings.llmModel
        ? settings.llmModel
        : defaultModelForProvider(provider);
  const maxSearchResults = searchResultLimitOptions.includes(settings.maxSearchResults)
    ? settings.maxSearchResults
    : 18;
  const searchDateRange = isSearchDateRange(settings.searchDateRange) ? settings.searchDateRange : "year";
  const searchSort = isSearchSort(settings.searchSort) ? settings.searchSort : "relevance";

  return {
    ...settings,
    provider,
    searchProvider,
    llmModel,
    maxSearchResults,
    searchDateRange,
    searchSort,
  };
}

function sanitizeAppState(state: AppState, codexModels = fallbackCodexModelOptions): AppState {
  return {
    ...state,
    settings: sanitizeSettings(state.settings, codexModels),
    llmRuns: state.llmRuns.filter(
      (run) => isProviderKind(run.provider) && run.operation !== "scoreOpportunityFallback",
    ),
  };
}

function normalizeSettingsUpdate(
  current: AppSettings,
  next: Partial<AppSettings>,
  codexModels = fallbackCodexModelOptions,
): Partial<AppSettings> {
  const provider = next.provider || current.provider;
  const previousProvider = current.provider;
  const model = next.llmModel ?? current.llmModel;
  const visibleCodexModels = codexModels.length ? codexModels : fallbackCodexModelOptions;
  const normalized: Partial<AppSettings> = { ...next };

  if (next.provider) {
    if (provider === "codex" && !visibleCodexModels.includes(model)) {
      normalized.llmModel = visibleCodexModels[0];
    }
    if (provider === "codex") {
      normalized.searchProvider = "codex_web_search";
    }
    if (previousProvider === "codex" && provider !== "codex" && visibleCodexModels.includes(model)) {
      normalized.llmModel = defaultModelForProvider(provider);
    }
    if (previousProvider === "codex" && provider !== "codex" && current.searchProvider === "codex_web_search") {
      normalized.searchProvider = "agent_search";
    }
  }

  return normalized;
}

function ModelControl({
  provider,
  model,
  codexModels,
  openCodeModels,
  openCodeStatus,
  ollamaModels,
  ollamaStatus,
  onChange,
  compact = false,
  controlClassName,
}: {
  provider: ProviderKind;
  model: string;
  codexModels: string[];
  openCodeModels: string[];
  openCodeStatus?: string;
  ollamaModels: string[];
  ollamaStatus?: string;
  onChange: (model: string) => void;
  compact?: boolean;
  controlClassName?: string;
}) {
  if (provider === "codex") {
    const options = codexModels.length ? codexModels : fallbackCodexModelOptions;
    const value = options.includes(model) ? model : options[0];
    return (
      <ComposerDropdown
        ariaLabel="Codex model"
        value={value}
        options={options}
        icon={null}
        onChange={onChange}
        className={cn(
          "text-foreground",
          compact
            ? "h-7 w-36 max-w-none border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
            : "h-9 w-full max-w-none justify-between border bg-card px-3 shadow-sm",
          controlClassName,
        )}
      />
    );
  }

  if (provider === "opencode" && openCodeModels.length) {
    const options = openCodeModels.includes(model) ? openCodeModels : [model, ...openCodeModels].filter(Boolean);
    const value = options.includes(model) ? model : options[0];
    return (
      <ComposerDropdown
        ariaLabel="OpenCode model"
        value={value}
        options={options}
        icon={null}
        onChange={onChange}
        className={cn(
          "text-foreground",
          compact
            ? "h-7 w-44 max-w-none border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
            : "h-9 w-full max-w-none justify-between border bg-card px-3 shadow-sm",
          controlClassName,
        )}
      />
    );
  }

  if (provider === "ollama" && ollamaModels.length) {
    const options = ollamaModels.includes(model) ? ollamaModels : [model, ...ollamaModels].filter(Boolean);
    const value = options.includes(model) ? model : options[0];
    return (
      <ComposerDropdown
        ariaLabel="Ollama model"
        value={value}
        options={options}
        icon={null}
        onChange={onChange}
        className={cn(
          "text-foreground",
          compact
            ? "h-7 w-44 max-w-none border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
            : "h-9 w-full max-w-none justify-between border bg-card px-3 shadow-sm",
          controlClassName,
        )}
      />
    );
  }

  return (
    <div className={cn("grid gap-1", compact && "w-44")}>
      <Input
        aria-label="LLM model"
        value={model}
        onChange={(event) => onChange(event.target.value)}
        placeholder={provider === "ollama" ? "llama3.1, qwen3-coder:latest" : "local-model"}
        className={cn(compact && "h-7 w-44 border-0 bg-transparent px-0 text-xs shadow-none focus-visible:ring-0", controlClassName)}
      />
      {provider === "opencode" && openCodeStatus && !compact ? (
        <div className="text-xs text-muted-foreground">{openCodeStatus}</div>
      ) : null}
      {provider === "ollama" && ollamaStatus && !compact ? (
        <div className="text-xs text-muted-foreground">{ollamaStatus}</div>
      ) : null}
    </div>
  );
}

function ComposerDropdown<T extends string>({
  ariaLabel,
  value,
  options,
  icon,
  onChange,
  className,
  getLabel,
  disabled,
}: {
  ariaLabel: string;
  value: T;
  options: T[];
  icon: ReactNode;
  onChange: (value: T) => void;
  className?: string;
  getLabel?: (value: T) => string;
  disabled?: boolean;
}) {
  const labelFor = (option: T) => getLabel?.(option) || providerLabel(option);

  return (
    <BaseSelect.Root
      value={value}
      disabled={disabled}
      onValueChange={(nextValue) => {
        if (typeof nextValue === "string") onChange(nextValue as T);
      }}
      modal={false}
    >
      <BaseSelect.Trigger
        type="button"
        aria-label={ariaLabel}
        disabled={disabled}
        className={cn(
          "inline-flex h-8 max-w-[190px] items-center gap-1.5 rounded-md px-2 text-xs transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50",
          className,
        )}
      >
        {icon}
        <BaseSelect.Value className="min-w-0 truncate">
          {(selectedValue) => labelFor(String(selectedValue || value) as T)}
        </BaseSelect.Value>
        <BaseSelect.Icon className="shrink-0 text-muted-foreground">
          <ChevronDown className="h-3.5 w-3.5" />
        </BaseSelect.Icon>
      </BaseSelect.Trigger>
      <BaseSelect.Portal>
        <BaseSelect.Positioner sideOffset={6} align="start" className="z-50">
          <BaseSelect.Popup className="min-w-[190px] rounded-md border bg-card p-1 text-card-foreground shadow-lg outline-none">
            <BaseSelect.List>
              {options.map((option) => (
                <BaseSelect.Item
                  key={option}
                  value={option}
                  label={labelFor(option)}
                  className="flex h-8 cursor-default select-none items-center gap-2 rounded-sm px-2 text-xs outline-none data-[highlighted]:bg-muted data-[selected]:text-foreground"
                >
                  <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center">
                    <BaseSelect.ItemIndicator className="flex items-center justify-center">
                      <Check className="h-3.5 w-3.5" />
                    </BaseSelect.ItemIndicator>
                  </span>
                  <BaseSelect.ItemText className="truncate">{labelFor(option)}</BaseSelect.ItemText>
                </BaseSelect.Item>
              ))}
            </BaseSelect.List>
          </BaseSelect.Popup>
        </BaseSelect.Positioner>
      </BaseSelect.Portal>
    </BaseSelect.Root>
  );
}

function selectedCampaignSources(campaign?: Campaign) {
  return campaign?.enabledSearchSources?.length
    ? campaign.enabledSearchSources
    : searchSourceOptions.map((source) => source.id);
}

function sourceSelectionSummary(campaign?: Campaign) {
  const sources = selectedCampaignSources(campaign);
  if (sources.length === searchSourceOptions.length) return "All sources";
  if (sources.length === 1) {
    return searchSourceOptions.find((source) => source.id === sources[0])?.label || sources[0];
  }
  return `${sources.length} sources`;
}

function searchDateRangeLabel(value: SearchDateRange) {
  return searchDateRangeOptions.find((option) => option.id === value)?.label || "1y";
}

function campaignFreshnessLabel(value: CampaignFreshnessWindow) {
  return campaignFreshnessOptions.find((option) => option.id === value)?.label || "Last 90d";
}

function oldThreadBehaviorLabel(value: OldThreadBehavior) {
  return oldThreadBehaviorOptions.find((option) => option.id === value)?.label || "Lower fit score";
}

function searchSortLabel(value: SearchSort) {
  return searchSortOptions.find((option) => option.id === value)?.label || "Best match";
}

function resultRiskFilterLabel(value: ResultRiskFilter) {
  if (value === "all") return "All risk";
  return `${value[0].toUpperCase()}${value.slice(1)} risk`;
}

function resultStatusFilterLabel(value: ResultStatusFilter) {
  if (value === "all") return "All status";
  return value
    .split("_")
    .map((part) => `${part[0]?.toUpperCase() || ""}${part.slice(1)}`)
    .join(" ");
}

function resultSortLabel(value: ResultSort) {
  const labels: Record<ResultSort, string> = {
    best_fit: "Best fit",
    newest: "Newest",
    lowest_risk: "Lowest risk",
    most_active: "Most active",
  };
  return labels[value];
}

function resultFilterSummary({
  sourceFilter,
  riskFilter,
  statusFilter,
  hideWeakResults,
}: {
  sourceFilter: string;
  riskFilter: ResultRiskFilter;
  statusFilter: ResultStatusFilter;
  hideWeakResults: boolean;
}) {
  const count = [
    sourceFilter !== "all",
    riskFilter !== "all",
    statusFilter !== "all",
    hideWeakResults,
  ].filter(Boolean).length;
  return count ? `${count} filter${count === 1 ? "" : "s"}` : "All filters";
}

function composerProviderSummary(settings: AppSettings) {
  const parts = [providerLabel(settings.provider)];
  if (settings.llmModel) parts.push(settings.llmModel);
  if (settings.provider !== "codex") parts.push(providerLabel(settings.searchProvider));
  parts.push(settings.enableAiScoring ? "AI score" : "Fast score");
  return parts.join(" · ");
}

function composerSearchOptionsSummary(settings: AppSettings) {
  return `${settings.maxSearchResults} results · ${searchDateRangeLabel(settings.searchDateRange)} · ${searchSortLabel(settings.searchSort)}`;
}

function ComposerProviderMenu({
  settings,
  codexModels,
  openCodeModels,
  openCodeStatus,
  ollamaModels,
  ollamaStatus,
  onUpdateSettings,
}: {
  settings: AppSettings;
  codexModels: string[];
  openCodeModels: string[];
  openCodeStatus: string;
  ollamaModels: string[];
  ollamaStatus: string;
  onUpdateSettings: (settings: Partial<AppSettings>) => void;
}) {
  const codexOptions = codexModels.length ? codexModels : fallbackCodexModelOptions;
  const openCodeOptions = openCodeModels.includes(settings.llmModel)
    ? openCodeModels
    : [settings.llmModel, ...openCodeModels].filter(Boolean);
  const ollamaOptions = ollamaModels.includes(settings.llmModel)
    ? ollamaModels
    : [settings.llmModel, ...ollamaModels].filter(Boolean);
  const [open, setOpen] = useState(false);

  return (
    <BasePopover.Root open={open} onOpenChange={setOpen} modal={false}>
      <BasePopover.Trigger
        type="button"
        aria-label="Provider and model"
        className="inline-flex h-8 max-w-[360px] items-center gap-1.5 rounded-md px-2 text-xs text-blue-600 transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Bot className="h-3.5 w-3.5 shrink-0" />
        <span className="min-w-0 truncate">{composerProviderSummary(settings)}</span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
      </BasePopover.Trigger>
      <BasePopover.Portal>
        <BasePopover.Positioner sideOffset={8} align="start" className="z-50">
          <BasePopover.Popup className="w-72 rounded-md border bg-card p-2 text-card-foreground shadow-lg outline-none">
            <div className="px-2 pb-1 text-[11px] font-medium uppercase tracking-normal text-muted-foreground">
              Provider
            </div>
            <div className="grid gap-1">
              {providerOptions.map((provider) => (
                <button
                  key={provider}
                  type="button"
                  onClick={() => onUpdateSettings({ provider })}
                  className={cn(
                    "flex h-8 items-center justify-between rounded-sm px-2 text-left text-xs transition hover:bg-muted",
                    settings.provider === provider && "bg-muted text-foreground",
                  )}
                >
                  <span>{providerLabel(provider)}</span>
                  {settings.provider === provider ? <Check className="h-3.5 w-3.5" /> : null}
                </button>
              ))}
            </div>

            <div className="mt-3 border-t pt-3">
              <div className="px-2 pb-1 text-[11px] font-medium uppercase tracking-normal text-muted-foreground">
                Model
              </div>
              {settings.provider === "codex" ? (
                <div className="grid gap-1">
                  {codexOptions.map((model) => (
                    <button
                      key={model}
                      type="button"
                      onClick={() => {
                        onUpdateSettings({ llmModel: model });
                        setOpen(false);
                      }}
                      className={cn(
                        "flex h-8 items-center justify-between rounded-sm px-2 text-left text-xs transition hover:bg-muted",
                        settings.llmModel === model && "bg-muted text-foreground",
                      )}
                    >
                      <span>{model}</span>
                      {settings.llmModel === model ? <Check className="h-3.5 w-3.5" /> : null}
                    </button>
                  ))}
                </div>
              ) : settings.provider === "opencode" && openCodeOptions.length ? (
                <div className="grid gap-1">
                  {openCodeOptions.map((model) => (
                    <button
                      key={model}
                      type="button"
                      onClick={() => {
                        onUpdateSettings({ llmModel: model });
                        setOpen(false);
                      }}
                      className={cn(
                        "flex h-8 items-center justify-between rounded-sm px-2 text-left text-xs transition hover:bg-muted",
                        settings.llmModel === model && "bg-muted text-foreground",
                      )}
                    >
                      <span className="truncate">{model}</span>
                      {settings.llmModel === model ? <Check className="h-3.5 w-3.5" /> : null}
                    </button>
                  ))}
                  {openCodeStatus ? (
                    <div className="px-2 pt-1 text-xs text-muted-foreground">{openCodeStatus}</div>
                  ) : null}
                </div>
              ) : settings.provider === "ollama" && ollamaOptions.length ? (
                <div className="grid gap-1">
                  {ollamaOptions.map((model) => (
                    <button
                      key={model}
                      type="button"
                      onClick={() => {
                        onUpdateSettings({ llmModel: model });
                        setOpen(false);
                      }}
                      className={cn(
                        "flex h-8 items-center justify-between rounded-sm px-2 text-left text-xs transition hover:bg-muted",
                        settings.llmModel === model && "bg-muted text-foreground",
                      )}
                    >
                      <span className="truncate">{model}</span>
                      {settings.llmModel === model ? <Check className="h-3.5 w-3.5" /> : null}
                    </button>
                  ))}
                  {ollamaStatus ? <div className="px-2 pt-1 text-xs text-muted-foreground">{ollamaStatus}</div> : null}
                </div>
              ) : (
                <div className="grid gap-1">
                  <Input
                    aria-label="LLM model"
                    value={settings.llmModel}
                    onChange={(event) => onUpdateSettings({ llmModel: event.target.value })}
                    placeholder={settings.provider === "ollama" ? "llama3.1, qwen3-coder:latest" : "local-model"}
                    className="h-8 text-xs"
                  />
                  {settings.provider === "opencode" && openCodeStatus ? (
                    <div className="px-1 text-xs text-muted-foreground">{openCodeStatus}</div>
                  ) : null}
                  {settings.provider === "ollama" && ollamaStatus ? (
                    <div className="px-1 text-xs text-muted-foreground">{ollamaStatus}</div>
                  ) : null}
                </div>
              )}
            </div>

            <div className="mt-3 border-t pt-3">
              <div className="px-2 pb-1 text-[11px] font-medium uppercase tracking-normal text-muted-foreground">
                Scoring
              </div>
              <button
                type="button"
                onClick={() => onUpdateSettings({ enableAiScoring: !settings.enableAiScoring })}
                className={cn(
                  "flex w-full items-center justify-between rounded-sm px-2 py-2 text-left text-xs transition hover:bg-muted",
                  settings.enableAiScoring && "bg-muted text-foreground",
                )}
              >
                <span>
                  <span className="block font-medium">AI scoring</span>
                  <span className="mt-0.5 block text-muted-foreground">
                    {settings.enableAiScoring ? "Deeper but slower per-thread scoring" : "Off: fast local ranking"}
                  </span>
                </span>
                {settings.enableAiScoring ? <Check className="h-3.5 w-3.5" /> : null}
              </button>
            </div>

            {settings.provider !== "codex" ? (
              <div className="mt-3 border-t pt-3">
                <div className="px-2 pb-1 text-[11px] font-medium uppercase tracking-normal text-muted-foreground">
                  Search
                </div>
                <div className="grid gap-1">
                  {searchProviderOptions.map((provider) => (
                    <button
                      key={provider}
                      type="button"
                      onClick={() => {
                        onUpdateSettings({ searchProvider: provider });
                        setOpen(false);
                      }}
                      className={cn(
                        "flex h-8 items-center justify-between rounded-sm px-2 text-left text-xs transition hover:bg-muted",
                        settings.searchProvider === provider && "bg-muted text-foreground",
                      )}
                    >
                      <span>{providerLabel(provider)}</span>
                      {settings.searchProvider === provider ? <Check className="h-3.5 w-3.5" /> : null}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </BasePopover.Popup>
        </BasePopover.Positioner>
      </BasePopover.Portal>
    </BasePopover.Root>
  );
}

function ComposerSourceMenu({
  campaign,
  onUpdateCampaign,
}: {
  campaign?: Campaign;
  onUpdateCampaign: (campaign: Campaign) => void;
}) {
  const [open, setOpen] = useState(false);
  const enabledSources = selectedCampaignSources(campaign);

  function toggleSource(source: SearchSource) {
    if (!campaign) return;
    const next = enabledSources.includes(source)
      ? enabledSources.filter((item) => item !== source)
      : [...enabledSources, source];
    if (!next.length) return;
    onUpdateCampaign({ ...campaign, enabledSearchSources: next });
  }

  return (
    <BasePopover.Root open={open} onOpenChange={setOpen} modal={false}>
      <BasePopover.Trigger
        type="button"
        aria-label="Search sources"
        className="inline-flex h-8 max-w-[180px] items-center gap-1.5 rounded-md px-2 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Search className="h-3.5 w-3.5 shrink-0" />
        <span className="min-w-0 truncate">{sourceSelectionSummary(campaign)}</span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
      </BasePopover.Trigger>
      <BasePopover.Portal>
        <BasePopover.Positioner sideOffset={8} align="start" className="z-50">
          <BasePopover.Popup className="w-56 rounded-md border bg-card p-2 text-card-foreground shadow-lg outline-none">
            <div className="px-2 pb-1 text-[11px] font-medium uppercase tracking-normal text-muted-foreground">
              Sources
            </div>
            <div className="grid gap-1">
              {searchSourceOptions.map((source) => {
                const checked = enabledSources.includes(source.id);
                const disableLast = checked && enabledSources.length === 1;
                return (
                  <button
                    key={source.id}
                    type="button"
                    disabled={!campaign || disableLast}
                    onClick={() => toggleSource(source.id)}
                    className={cn(
                      "flex h-8 items-center justify-between rounded-sm px-2 text-left text-xs transition hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50",
                      checked && "bg-muted text-foreground",
                    )}
                  >
                    <span>{source.label}</span>
                    {checked ? <Check className="h-3.5 w-3.5" /> : null}
                  </button>
                );
              })}
            </div>
          </BasePopover.Popup>
        </BasePopover.Positioner>
      </BasePopover.Portal>
    </BasePopover.Root>
  );
}

function ComposerSearchOptionsMenu({
  settings,
  onUpdateSettings,
}: {
  settings: AppSettings;
  onUpdateSettings: (settings: Partial<AppSettings>) => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <BasePopover.Root open={open} onOpenChange={setOpen} modal={false}>
      <BasePopover.Trigger
        type="button"
        aria-label="Search options"
        className="inline-flex h-8 max-w-[220px] items-center gap-1.5 rounded-md px-2 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
        <span className="min-w-0 truncate">{composerSearchOptionsSummary(settings)}</span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
      </BasePopover.Trigger>
      <BasePopover.Portal>
        <BasePopover.Positioner sideOffset={8} align="start" className="z-50">
          <BasePopover.Popup className="w-72 rounded-md border bg-card p-2 text-card-foreground shadow-lg outline-none">
            <div className="px-2 pb-1 text-[11px] font-medium uppercase tracking-normal text-muted-foreground">
              Results
            </div>
            <div className="grid grid-cols-4 gap-1">
              {searchResultLimitOptions.map((count) => (
                <button
                  key={count}
                  type="button"
                  onClick={() => onUpdateSettings({ maxSearchResults: count })}
                  className={cn(
                    "flex h-8 items-center justify-center rounded-sm px-2 text-xs transition hover:bg-muted",
                    settings.maxSearchResults === count && "bg-muted text-foreground",
                  )}
                >
                  {count}
                </button>
              ))}
            </div>

            <div className="mt-3 border-t pt-3">
              <div className="px-2 pb-1 text-[11px] font-medium uppercase tracking-normal text-muted-foreground">
                Date range
              </div>
              <div className="grid gap-1">
                {searchDateRangeOptions.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => onUpdateSettings({ searchDateRange: option.id })}
                    className={cn(
                      "flex items-center justify-between rounded-sm px-2 py-2 text-left text-xs transition hover:bg-muted",
                      settings.searchDateRange === option.id && "bg-muted text-foreground",
                    )}
                  >
                    <span>
                      <span className="block font-medium">{option.label}</span>
                      <span className="mt-0.5 block text-muted-foreground">{option.description}</span>
                    </span>
                    {settings.searchDateRange === option.id ? <Check className="h-3.5 w-3.5" /> : null}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-3 border-t pt-3">
              <div className="px-2 pb-1 text-[11px] font-medium uppercase tracking-normal text-muted-foreground">
                Sort
              </div>
              <div className="grid gap-1">
                {searchSortOptions.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => {
                      onUpdateSettings({ searchSort: option.id });
                      setOpen(false);
                    }}
                    className={cn(
                      "flex items-center justify-between rounded-sm px-2 py-2 text-left text-xs transition hover:bg-muted",
                      settings.searchSort === option.id && "bg-muted text-foreground",
                    )}
                  >
                    <span>
                      <span className="block font-medium">{option.label}</span>
                      <span className="mt-0.5 block text-muted-foreground">{option.description}</span>
                    </span>
                    {settings.searchSort === option.id ? <Check className="h-3.5 w-3.5" /> : null}
                  </button>
                ))}
              </div>
            </div>
          </BasePopover.Popup>
        </BasePopover.Positioner>
      </BasePopover.Portal>
    </BasePopover.Root>
  );
}

function hasLink(text: string) {
  return /https?:\/\/\S+/i.test(text);
}

function normalizeWording(text: string) {
  return text.toLowerCase().replace(/https?:\/\/\S+/g, "").replace(/[^a-z0-9]+/g, " ").trim();
}

function isLikelyDuplicateWording(text: string, history: HistoryItem[]) {
  const normalized = normalizeWording(text);
  if (!normalized) return false;
  return history.some((item) => {
    if (!item.wording) return false;
    const previous = normalizeWording(item.wording);
    if (!previous) return false;
    return previous === normalized || previous.includes(normalized.slice(0, 120));
  });
}

function ShellButton({
  active,
  label,
  icon: Icon,
  onClick,
}: {
  active: boolean;
  label: string;
  icon: typeof Search;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex h-9 w-full items-center gap-2 rounded-md px-2.5 text-left text-sm font-medium transition",
        active ? "bg-white text-foreground shadow-sm" : "text-muted-foreground hover:bg-white/70 hover:text-foreground",
      )}
    >
      <Icon className="h-4 w-4" />
      <span className="truncate">{label}</span>
    </button>
  );
}

function SectionHeader({
  title,
  description,
  meta,
  action,
}: {
  title: string;
  description?: string;
  meta?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="sticky top-0 z-20 flex min-h-[var(--header-height)] items-center justify-between gap-4 rounded-tl-xl border-b bg-white/95 px-5 py-2.5 backdrop-blur">
      <div className="min-w-0">
        <h1 className="truncate text-base font-semibold">{title}</h1>
        {description ? <p className="mt-0.5 truncate text-sm text-muted-foreground">{description}</p> : null}
        {meta ? <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">{meta}</div> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

function isTauriRuntime() {
  return "__TAURI_INTERNALS__" in window;
}

async function runWindowAction(action: "minimize" | "maximize" | "close") {
  if (!isTauriRuntime()) return;
  const appWindow = getCurrentWindow();
  if (action === "minimize") await appWindow.minimize();
  if (action === "maximize") await appWindow.toggleMaximize();
  if (action === "close") await appWindow.close();
}

async function startTitlebarDrag(event: MouseEvent<HTMLElement>) {
  if (!isTauriRuntime() || event.button !== 0 || event.detail > 1) return;
  const target = event.target as HTMLElement;
  if (target.closest("button, input, textarea, select, [data-command-search], [role='listbox'], [role='option']")) return;
  await getCurrentWindow().startDragging();
}

function commandSearchText(command: AppCommand) {
  return `${command.label} ${command.description} ${command.type}`.toLowerCase();
}

function commandTypeLabel(command: AppCommand) {
  if (command.type === "campaign") return "Campaign";
  if (command.type === "search") return "Search";
  if (command.type === "new-campaign") return "Create";
  return "View";
}

function commandTypeIcon(command: AppCommand) {
  if (command.type === "campaign") return FileText;
  if (command.type === "search") return Search;
  if (command.type === "new-campaign") return Plus;
  if (command.view === "settings") return Settings2;
  return FileText;
}

function AppTitleCommandBox({
  commands,
  onSelectCommand,
}: {
  commands: AppCommand[];
  onSelectCommand: (command: AppCommand) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState("");
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) {
      setValue("");
      return;
    }

    window.requestAnimationFrame(() => inputRef.current?.focus());
  }, [open]);

  useEffect(() => {
    function handleCommandShortcut(event: globalThis.KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen(true);
      }
    }

    window.addEventListener("keydown", handleCommandShortcut);
    return () => window.removeEventListener("keydown", handleCommandShortcut);
  }, []);

  function selectCommand(command: AppCommand) {
    onSelectCommand(command);
    setOpen(false);
  }

  return (
    <>
      <button
        type="button"
        data-command-search
        aria-label="Open command search"
        className="mx-auto flex h-7 w-full max-w-64 items-center gap-2 rounded-md border bg-white/80 px-2.5 text-left text-xs text-muted-foreground shadow-sm transition hover:bg-white hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        onClick={() => setOpen(true)}
      >
        <Search className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1 truncate">Search...</span>
      </button>

      {open ? (
        <div
          className="fixed inset-0 z-50 bg-black/25 px-4 pt-[12vh]"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setOpen(false);
          }}
        >
          <div data-command-search className="mx-auto w-full max-w-xl overflow-hidden rounded-lg border bg-card text-card-foreground shadow-2xl">
            <Command
              items={commands}
              value={value}
              onValueChange={setValue}
              itemToStringValue={(command: AppCommand) => command.label}
              filter={(command: AppCommand, query) => {
                const normalizedQuery = query.trim().toLowerCase();
                return !normalizedQuery || commandSearchText(command).includes(normalizedQuery);
              }}
              autoHighlight="always"
              inline
              limit={8}
            >
              <div className="flex h-12 items-center gap-3 border-b px-3">
                <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
                <CommandInput
                  ref={inputRef}
                  aria-label="Search commands"
                  placeholder="Search campaigns, runs, settings..."
                  className="h-12 min-w-0 flex-1 px-0 text-sm"
                  onKeyDown={(event) => {
                    if (event.key === "Escape") setOpen(false);
                  }}
                />
              </div>
              <CommandEmpty>No results found.</CommandEmpty>
              <CommandList className="max-h-[360px] p-2">
                {(command: AppCommand) => {
                  const Icon = commandTypeIcon(command);
                  return (
                    <CommandItem key={command.id} value={command} onClick={() => selectCommand(command)}>
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="grid min-w-0 flex-1">
                        <span className="truncate text-sm font-medium">{command.label}</span>
                        <span className="truncate text-xs text-muted-foreground">{command.description}</span>
                      </span>
                      <span className="shrink-0 text-[11px] text-muted-foreground">{commandTypeLabel(command)}</span>
                    </CommandItem>
                  );
                }}
              </CommandList>
            </Command>
          </div>
        </div>
      ) : null}
    </>
  );
}

function AppTitleBar({
  commands,
  onSelectCommand,
}: {
  commands: AppCommand[];
  onSelectCommand: (command: AppCommand) => void;
}) {
  const showDesktopChrome = isTauriRuntime();

  return (
    <div
      className="flex h-[42px] shrink-0 items-center justify-between bg-[#eef3f6] px-3 text-xs text-muted-foreground"
      onMouseDown={(event) => void startTitlebarDrag(event)}
    >
      {showDesktopChrome ? (
        <>
          <div className="flex min-w-0 items-center gap-2">
            <Bot className="h-3.5 w-3.5" />
            <span className="truncate">Outreach Workbench</span>
          </div>
          <div className="min-w-0 flex-1 px-4">
            <AppTitleCommandBox commands={commands} onSelectCommand={onSelectCommand} />
          </div>
          <div className="flex h-full items-stretch">
            <button
              type="button"
              title="Minimize"
              className="flex w-11 items-center justify-center transition hover:bg-white/70 hover:text-foreground"
              onClick={() => void runWindowAction("minimize")}
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              title="Maximize"
              className="flex w-11 items-center justify-center transition hover:bg-white/70 hover:text-foreground"
              onClick={() => void runWindowAction("maximize")}
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              title="Close"
              className="flex w-11 items-center justify-center transition hover:bg-red-500 hover:text-white"
              onClick={() => void runWindowAction("close")}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </>
      ) : (
        <AppTitleCommandBox commands={commands} onSelectCommand={onSelectCommand} />
      )}
    </div>
  );
}

function SiteHeader({
  title,
  description,
  crumbIcon,
  action,
  sidebarCollapsed,
  onToggleSidebar,
}: {
  title: string;
  description?: string;
  crumbIcon?: ReactNode;
  action?: ReactNode;
  sidebarCollapsed: boolean;
  onToggleSidebar: () => void;
}) {
  return (
    <header className="sticky top-0 z-20 flex h-[var(--header-height)] shrink-0 items-center gap-2 rounded-tl-xl border-b bg-white/95 px-4 backdrop-blur">
      <Button
        variant="ghost"
        size="icon"
        className="-ml-1 h-8 w-8"
        title={sidebarCollapsed ? "Show sidebar" : "Hide sidebar"}
        onClick={onToggleSidebar}
      >
        <PanelLeft className="h-4 w-4" />
      </Button>
      <div className="h-4 w-px bg-border" />
      <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden">
        {crumbIcon ? <span className="shrink-0">{crumbIcon}</span> : null}
        <h1 className="max-w-[240px] truncate text-sm font-medium">{title}</h1>
        {description ? (
          <>
            <ChevronRight className="hidden h-4 w-4 shrink-0 text-muted-foreground md:block" />
            <span className="hidden min-w-0 max-w-[420px] truncate text-sm text-muted-foreground md:inline">
              {description}
            </span>
          </>
        ) : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </header>
  );
}

function ResultsFilterMenu({
  sourceOptions,
  sourceFilter,
  riskFilter,
  statusFilter,
  hideWeakResults,
  onSourceFilter,
  onRiskFilter,
  onStatusFilter,
  onHideWeakResults,
}: {
  sourceOptions: string[];
  sourceFilter: string;
  riskFilter: ResultRiskFilter;
  statusFilter: ResultStatusFilter;
  hideWeakResults: boolean;
  onSourceFilter: (value: string) => void;
  onRiskFilter: (value: ResultRiskFilter) => void;
  onStatusFilter: (value: ResultStatusFilter) => void;
  onHideWeakResults: (value: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const riskOptions: ResultRiskFilter[] = ["all", "low", "medium", "high"];
  const statusOptions: ResultStatusFilter[] = [
    "all",
    "new",
    "reviewed",
    "drafted",
    "approved",
    "copied",
    "opened",
    "skipped",
    "manual_posted",
    "archived",
  ];

  return (
    <BasePopover.Root open={open} onOpenChange={setOpen} modal={false}>
      <BasePopover.Trigger
        type="button"
        aria-label="Result filters"
        className="inline-flex h-8 items-center gap-1.5 rounded-md border bg-card px-2 text-xs shadow-sm transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
        <span>{resultFilterSummary({ sourceFilter, riskFilter, statusFilter, hideWeakResults })}</span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
      </BasePopover.Trigger>
      <BasePopover.Portal>
        <BasePopover.Positioner sideOffset={8} align="start" className="z-50">
          <BasePopover.Popup className="w-72 rounded-md border bg-card p-2 text-card-foreground shadow-lg outline-none">
            <div className="grid gap-3">
              <div>
                <div className="px-2 pb-1 text-[11px] font-medium uppercase tracking-normal text-muted-foreground">
                  Source
                </div>
                <div className="grid gap-1">
                  {["all", ...sourceOptions].map((source) => (
                    <button
                      key={source}
                      type="button"
                      onClick={() => onSourceFilter(source)}
                      className={cn(
                        "flex h-8 items-center justify-between rounded-sm px-2 text-left text-xs transition hover:bg-muted",
                        sourceFilter === source && "bg-muted text-foreground",
                      )}
                    >
                      <span>{source === "all" ? "All sources" : source}</span>
                      {sourceFilter === source ? <Check className="h-3.5 w-3.5" /> : null}
                    </button>
                  ))}
                </div>
              </div>

              <div className="border-t pt-3">
                <div className="px-2 pb-1 text-[11px] font-medium uppercase tracking-normal text-muted-foreground">
                  Risk
                </div>
                <div className="grid grid-cols-2 gap-1">
                  {riskOptions.map((risk) => (
                    <button
                      key={risk}
                      type="button"
                      onClick={() => onRiskFilter(risk)}
                      className={cn(
                        "flex h-8 items-center justify-between rounded-sm px-2 text-left text-xs transition hover:bg-muted",
                        riskFilter === risk && "bg-muted text-foreground",
                      )}
                    >
                      <span>{resultRiskFilterLabel(risk)}</span>
                      {riskFilter === risk ? <Check className="h-3.5 w-3.5" /> : null}
                    </button>
                  ))}
                </div>
              </div>

              <div className="border-t pt-3">
                <div className="px-2 pb-1 text-[11px] font-medium uppercase tracking-normal text-muted-foreground">
                  Status
                </div>
                <div className="grid grid-cols-2 gap-1">
                  {statusOptions.map((status) => (
                    <button
                      key={status}
                      type="button"
                      onClick={() => onStatusFilter(status)}
                      className={cn(
                        "flex h-8 items-center justify-between rounded-sm px-2 text-left text-xs transition hover:bg-muted",
                        statusFilter === status && "bg-muted text-foreground",
                      )}
                    >
                      <span>{resultStatusFilterLabel(status)}</span>
                      {statusFilter === status ? <Check className="h-3.5 w-3.5" /> : null}
                    </button>
                  ))}
                </div>
              </div>

              <div className="border-t pt-3">
                <button
                  type="button"
                  onClick={() => onHideWeakResults(!hideWeakResults)}
                  className={cn(
                    "flex w-full items-center justify-between rounded-sm px-2 py-2 text-left text-xs transition hover:bg-muted",
                    hideWeakResults && "bg-muted text-foreground",
                  )}
                >
                  <span>
                    <span className="block font-medium">Hide weak matches</span>
                    <span className="mt-0.5 block text-muted-foreground">Hide opportunities below 35 fit score.</span>
                  </span>
                  {hideWeakResults ? <Check className="h-3.5 w-3.5" /> : null}
                </button>
              </div>
            </div>
          </BasePopover.Popup>
        </BasePopover.Positioner>
      </BasePopover.Portal>
    </BasePopover.Root>
  );
}

function ResultsSortMenu({
  resultSort,
  onResultSort,
}: {
  resultSort: ResultSort;
  onResultSort: (value: ResultSort) => void;
}) {
  const [open, setOpen] = useState(false);
  const options: ResultSort[] = ["best_fit", "newest", "lowest_risk", "most_active"];

  return (
    <BasePopover.Root open={open} onOpenChange={setOpen} modal={false}>
      <BasePopover.Trigger
        type="button"
        aria-label="Sort results"
        className="inline-flex h-8 items-center gap-1.5 rounded-md border bg-card px-2 text-xs shadow-sm transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ArrowUpDown className="h-3.5 w-3.5 shrink-0" />
        <span>{resultSortLabel(resultSort)}</span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
      </BasePopover.Trigger>
      <BasePopover.Portal>
        <BasePopover.Positioner sideOffset={8} align="end" className="z-50">
          <BasePopover.Popup className="w-44 rounded-md border bg-card p-1 text-card-foreground shadow-lg outline-none">
            {options.map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => {
                  onResultSort(option);
                  setOpen(false);
                }}
                className={cn(
                  "flex h-8 w-full items-center justify-between rounded-sm px-2 text-left text-xs transition hover:bg-muted",
                  resultSort === option && "bg-muted text-foreground",
                )}
              >
                <span>{resultSortLabel(option)}</span>
                {resultSort === option ? <Check className="h-3.5 w-3.5" /> : null}
              </button>
            ))}
          </BasePopover.Popup>
        </BasePopover.Positioner>
      </BasePopover.Portal>
    </BasePopover.Root>
  );
}

function MetricPill({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="bg-transparent px-3 py-2">
      <div className="text-[11px] font-medium uppercase tracking-normal text-muted-foreground">{label}</div>
      <div className="mt-1 text-sm font-semibold">{value}</div>
    </div>
  );
}

function SettingsSidebar({
  activeSection,
  onSectionChange,
  onBack,
  variant,
}: {
  activeSection: SettingsSectionKey;
  onSectionChange: (section: SettingsSectionKey) => void;
  onBack: () => void;
  variant?: "inset";
}) {
  return (
    <SectionSidebar
      title="Settings"
      description="Configure Outreach Workbench"
      items={settingsSections}
      activeKey={activeSection}
      onKeyChange={onSectionChange}
      onBack={onBack}
      variant={variant}
    />
  );
}

function CampaignSettingsSidebar({
  campaign,
  activeSection,
  onSectionChange,
  onBack,
  variant,
}: {
  campaign?: Campaign;
  activeSection: CampaignFormTab;
  onSectionChange: (section: CampaignFormTab) => void;
  onBack: () => void;
  variant?: "inset";
}) {
  return (
    <SectionSidebar
      title="Campaign setup"
      description={campaign?.name || "Configure campaign"}
      items={campaignFormTabs.map((tab) => ({ key: tab.id, label: tab.label, icon: tab.icon }))}
      activeKey={activeSection}
      onKeyChange={onSectionChange}
      onBack={onBack}
      variant={variant}
    />
  );
}

function CampaignCreateSidebar({
  campaign,
  activeStep,
  onStepChange,
  onBack,
  variant,
}: {
  campaign: Campaign;
  activeStep: CampaignCreateStep;
  onStepChange: (step: CampaignCreateStep) => void;
  onBack: () => void;
  variant?: "inset";
}) {
  return (
    <SectionSidebar
      title="New campaign"
      description={campaign.name || "Campaign setup"}
      items={campaignCreateSteps.map((step) => ({ key: step.id, label: step.label, icon: step.icon }))}
      activeKey={activeStep}
      onKeyChange={onStepChange}
      onBack={onBack}
      variant={variant}
    />
  );
}

function CampaignListSidebar({
  onBack,
  variant,
}: {
  onBack: () => void;
  variant?: "inset";
}) {
  return (
    <SectionSidebar
      title="Campaigns"
      description="Campaign library"
      items={[{ key: "all", label: "All campaigns", icon: FileText }]}
      activeKey="all"
      onKeyChange={() => undefined}
      onBack={onBack}
      variant={variant}
    />
  );
}

function SettingsContextMenuItems({
  activeSection,
  onSelectSection,
}: {
  activeSection: SettingsSectionKey;
  onSelectSection: (section: SettingsSectionKey) => void;
}) {
  return (
    <ContextMenuGroup>
      <ContextMenuLabel>Settings</ContextMenuLabel>
      {settingsSections.map((section) => {
        const Icon = section.icon;
        const isActive = activeSection === section.key;
        return (
          <ContextMenuItem key={section.key} onClick={() => onSelectSection(section.key)} label={section.label}>
            <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1 truncate">{section.label}</span>
            {isActive ? <Check className="h-4 w-4 shrink-0" /> : null}
          </ContextMenuItem>
        );
      })}
    </ContextMenuGroup>
  );
}

function SettingsMenuItems({
  activeSection,
  onSelectSection,
}: {
  activeSection: SettingsSectionKey;
  onSelectSection: (section: SettingsSectionKey) => void;
}) {
  return (
    <MenuGroup>
      <MenuLabel>Settings</MenuLabel>
      {settingsSections.map((section) => {
        const Icon = section.icon;
        const isActive = activeSection === section.key;
        return (
          <MenuItem key={section.key} onClick={() => onSelectSection(section.key)} label={section.label}>
            <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1 truncate">{section.label}</span>
            {isActive ? <Check className="h-4 w-4 shrink-0" /> : null}
          </MenuItem>
        );
      })}
    </MenuGroup>
  );
}

function AppSidebar({
  campaigns,
  searchRuns,
  selectedCampaignId,
  selectedSearchRunId,
  newSearchCampaignId,
  view,
  variant,
  settingsSection,
  campaignSection,
  isCreatingCampaign,
  isEditingCampaign,
  newCampaignStep,
  newCampaignDraft,
  onViewChange,
  onSettingsSectionChange,
  onSettingsBack,
  onCampaignSectionChange,
  onNewCampaignStep,
  onCampaignBack,
  onCreateCampaign,
  onEditCampaign,
  onSelectCampaign,
  onStartCampaignSearch,
  onSelectSearchRun,
  onDeleteSearchRun,
}: {
  campaigns: Campaign[];
  searchRuns: SearchRun[];
  selectedCampaignId?: string;
  selectedSearchRunId?: string;
  newSearchCampaignId?: string;
  view: ViewKey;
  variant?: "inset";
  settingsSection: SettingsSectionKey;
  campaignSection: CampaignFormTab;
  isCreatingCampaign: boolean;
  isEditingCampaign: boolean;
  newCampaignStep: CampaignCreateStep;
  newCampaignDraft: Campaign;
  onViewChange: (view: ViewKey) => void;
  onSettingsSectionChange: (section: SettingsSectionKey) => void;
  onSettingsBack: () => void;
  onCampaignSectionChange: (section: CampaignFormTab) => void;
  onNewCampaignStep: (step: CampaignCreateStep) => void;
  onCampaignBack: () => void;
  onCreateCampaign: () => void;
  onEditCampaign: (campaignId: string) => void;
  onSelectCampaign: (campaignId: string) => void;
  onStartCampaignSearch: (campaignId: string) => void;
  onSelectSearchRun: (campaignId: string, runId: string) => void;
  onDeleteSearchRun: (campaignId: string, runId: string) => void;
}) {
  const [visibleRunCounts, setVisibleRunCounts] = useState<Record<string, number>>({});
  const openSettingsSection = (section: SettingsSectionKey) => {
    onSettingsSectionChange(section);
    onViewChange("settings");
  };
  const runsByCampaign = useMemo(() => {
    const grouped = new Map<string, SearchRun[]>();
    for (const run of searchRuns) {
      const runs = grouped.get(run.campaignId) || [];
      runs.push(run);
      grouped.set(run.campaignId, runs);
    }
    for (const runs of grouped.values()) {
      runs.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
    return grouped;
  }, [searchRuns]);

  if (view === "settings") {
    return (
      <SettingsSidebar
        variant={variant}
        activeSection={settingsSection}
        onSectionChange={onSettingsSectionChange}
        onBack={onSettingsBack}
      />
    );
  }

  if (view === "campaigns" && isCreatingCampaign) {
    return (
      <CampaignCreateSidebar
        variant={variant}
        campaign={newCampaignDraft}
        activeStep={newCampaignStep}
        onStepChange={onNewCampaignStep}
        onBack={onCampaignBack}
      />
    );
  }

  if (view === "campaigns" && isEditingCampaign) {
    return (
      <CampaignSettingsSidebar
        variant={variant}
        campaign={campaigns.find((campaign) => campaign.id === selectedCampaignId) || campaigns[0]}
        activeSection={campaignSection}
        onSectionChange={onCampaignSectionChange}
        onBack={onCampaignBack}
      />
    );
  }

  if (view === "campaigns") {
    return <CampaignListSidebar variant={variant} onBack={onCampaignBack} />;
  }

  return (
    <Sidebar
      data-slot="app-sidebar"
      data-variant={variant}
      className="bg-[#eef3f6]"
      style={{ width: "var(--sidebar-width)" }}
    >
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton className="h-10 px-2">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
                <Bot className="h-4 w-4" />
              </div>
              <div className="grid min-w-0 flex-1 text-left">
                <span className="truncate text-sm font-semibold">Outreach Workbench</span>
                <span className="truncate text-xs text-muted-foreground">Local-first desktop</span>
              </div>
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton onClick={onCreateCampaign}>
              <Plus className="h-4 w-4" />
              <span className="truncate">New campaign</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Platform</SidebarGroupLabel>
          <SidebarMenu>
            {views.map((item) => (
              <SidebarMenuItem key={item.key}>
                <SidebarMenuButton isActive={view === item.key} onClick={() => onViewChange(item.key)}>
                  <item.icon className="h-4 w-4" />
                  <span className="truncate">{item.label}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            ))}
          </SidebarMenu>
        </SidebarGroup>

        <SidebarGroup>
          <div className="flex items-center justify-between">
            <SidebarGroupLabel>Campaigns & searches</SidebarGroupLabel>
            <button
              type="button"
              title="Create campaign"
              className="mr-1 rounded-md p-1 text-muted-foreground hover:bg-white hover:text-foreground"
              onClick={onCreateCampaign}
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
          <SidebarMenu>
            {campaigns.map((campaign) => {
              const campaignRuns = runsByCampaign.get(campaign.id) || [];
              const isSelectedCampaign = selectedCampaignId === campaign.id;
              const isDraftingNewSearch = newSearchCampaignId === campaign.id;
              const selectedRunIndex = campaignRuns.findIndex((run) => run.id === selectedSearchRunId);
              const visibleRunCount = Math.max(
                visibleRunCounts[campaign.id] || sidebarSearchRunPageSize,
                selectedRunIndex >= 0 ? selectedRunIndex + 1 : 0,
              );
              const visibleCampaignRuns = campaignRuns.slice(0, visibleRunCount);
              const hiddenRunCount = Math.max(0, campaignRuns.length - visibleCampaignRuns.length);
              return (
                <SidebarMenuItem key={campaign.id}>
                  <div
                    className={cn(
                      "group/campaign rounded-md transition-colors",
                      isSelectedCampaign ? "bg-white shadow-sm" : "hover:bg-white/60",
                    )}
                  >
                    <div className="flex min-w-0 items-start gap-1">
                      <button
                        type="button"
                        className="flex min-w-0 flex-1 items-start gap-2 rounded-md px-2 py-2 text-left text-sm outline-none"
                        onClick={() => onSelectCampaign(campaign.id)}
                      >
                        <CampaignIconAvatar campaign={campaign} size="sm" />
                        <span className="grid min-w-0 flex-1">
                          <span className="truncate text-[13px] font-medium">{campaign.name}</span>
                          <span className="truncate text-xs text-muted-foreground">{campaign.description}</span>
                        </span>
                        {!campaign.enabled ? <Badge tone="muted">Off</Badge> : null}
                      </button>
                      <button
                        type="button"
                        title={`Edit ${campaign.name}`}
                        aria-label={`Edit ${campaign.name}`}
                        className="mt-1 rounded-md p-1.5 text-muted-foreground opacity-0 transition hover:bg-muted hover:text-foreground focus:opacity-100 group-hover/campaign:opacity-100"
                        onClick={(event) => {
                          event.stopPropagation();
                          onEditCampaign(campaign.id);
                        }}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        title={`Start new search for ${campaign.name}`}
                        aria-label={`Start new search for ${campaign.name}`}
                        className="mr-1 mt-1 rounded-md p-1.5 text-muted-foreground transition hover:bg-muted hover:text-foreground"
                        onClick={(event) => {
                          event.stopPropagation();
                          onStartCampaignSearch(campaign.id);
                        }}
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    {isDraftingNewSearch || campaignRuns.length ? (
                      <div className="ml-5 grid gap-0.5 border-l border-border/70 pb-2 pl-2">
                        {isDraftingNewSearch ? (
                          <button
                            type="button"
                            className="flex min-w-0 items-center gap-2 rounded-md bg-muted px-2 py-1.5 text-left text-xs font-medium text-foreground"
                            onClick={() => onStartCampaignSearch(campaign.id)}
                          >
                            <Plus className="h-3.5 w-3.5 shrink-0" />
                            <span className="min-w-0 flex-1 truncate">New search draft</span>
                          </button>
                        ) : null}
                        {visibleCampaignRuns.map((run, index) => (
                          <div
                            key={run.id}
                            className={cn(
                              "group/run flex min-w-0 items-center rounded-md transition",
                              selectedSearchRunId === run.id
                                ? "bg-muted text-foreground"
                                : "text-muted-foreground hover:bg-muted/70 hover:text-foreground",
                            )}
                          >
                            <button
                              type="button"
                              title={searchRunLabel(run)}
                              className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs outline-none"
                              onClick={() => onSelectSearchRun(campaign.id, run.id)}
                            >
                              <Search className="h-3.5 w-3.5 shrink-0" />
                              <span className="min-w-0 flex-1 truncate">
                                {index === 0 ? "Latest: " : ""}
                                {run.originalPrompt}
                              </span>
                              <span className="shrink-0 tabular-nums">{run.resultCount}</span>
                            </button>
                            <button
                              type="button"
                              title="Remove search and its saved results"
                              aria-label={`Remove search ${run.originalPrompt}`}
                              className="mr-1 rounded-md p-1 text-muted-foreground opacity-0 transition hover:bg-background hover:text-destructive focus:opacity-100 group-hover/run:opacity-100"
                              onClick={(event) => {
                                event.stopPropagation();
                                onDeleteSearchRun(campaign.id, run.id);
                              }}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                        {hiddenRunCount ? (
                          <button
                            type="button"
                            className="flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs font-medium text-muted-foreground transition hover:bg-muted/70 hover:text-foreground"
                            onClick={() =>
                              setVisibleRunCounts((current) => ({
                                ...current,
                                [campaign.id]: visibleCampaignRuns.length + sidebarSearchRunPageSize,
                              }))
                            }
                          >
                            <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                            <span className="min-w-0 flex-1 truncate">See more searches</span>
                            <span className="shrink-0 tabular-nums">+{Math.min(hiddenRunCount, sidebarSearchRunPageSize)}</span>
                          </button>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                </SidebarMenuItem>
              );
            })}
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="border-t">
        <SidebarMenu>
          <SidebarMenuItem>
            <ContextMenu>
              <ContextMenuTrigger className="block rounded-md">
                <div className="flex h-8 w-full min-w-0 items-center overflow-hidden rounded-md text-sm text-foreground/80 transition-colors hover:bg-white/70 hover:text-foreground">
                  <button
                    type="button"
                    className="flex h-full min-w-0 flex-1 items-center gap-2 px-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    onClick={() => onViewChange("settings")}
                  >
                    <CircleHelp className="h-4 w-4 shrink-0" />
                    <span className="min-w-0 flex-1 truncate">Help & settings</span>
                  </button>
                  <Menu>
                    <MenuTrigger
                      type="button"
                      aria-label="Open settings menu"
                      title="Open settings menu"
                      className="flex h-full w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition hover:bg-white hover:text-foreground"
                    >
                      <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                    </MenuTrigger>
                    <MenuContent side="top" align="end">
                      <SettingsMenuItems activeSection={settingsSection} onSelectSection={openSettingsSection} />
                    </MenuContent>
                  </Menu>
                </div>
              </ContextMenuTrigger>
              <ContextMenuContent>
                <SettingsContextMenuItems activeSection={settingsSection} onSelectSection={openSettingsSection} />
              </ContextMenuContent>
            </ContextMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}

export default function App() {
  const storage = useMemo(() => createStorageProvider(), []);
  const [state, setState] = useState<AppState>(defaultAppState);
  const [loaded, setLoaded] = useState(false);
  const [view, setView] = useState<ViewKey>("search");
  const [lastAppView, setLastAppView] = useState<ViewKey>("search");
  const [activeSettingsSection, setActiveSettingsSection] = useState<SettingsSectionKey>("general");
  const [activeCampaignSection, setActiveCampaignSection] = useState<CampaignFormTab>("overview");
  const [prompt, setPrompt] = useState("");
  const [submittedPrompt, setSubmittedPrompt] = useState("");
  const [isRunning, setIsRunning] = useState(false);
  const [runStatus, setRunStatus] = useState("Ready for a manual outreach search.");
  const [searchIssue, setSearchIssue] = useState("");
  const [searchSteps, setSearchSteps] = useState<SearchProgressStep[]>(defaultSearchSteps);
  const [searchTrace, setSearchTrace] = useState<SearchTraceItem[]>([]);
  const [searchTraceViewId, setSearchTraceViewId] = useState<string>();
  const [resultSourceFilter, setResultSourceFilter] = useState("all");
  const [selectedSearchRunId, setSelectedSearchRunId] = useState<string>();
  const [pendingSearchRunDelete, setPendingSearchRunDelete] = useState<{ campaignId: string; runId: string }>();
  const selectedSearchRunIdRef = useRef<string>();
  const [runningSearchViewId, setRunningSearchViewId] = useState<string>();
  const [resultRiskFilter, setResultRiskFilter] = useState<ResultRiskFilter>("all");
  const [resultStatusFilter, setResultStatusFilter] = useState<ResultStatusFilter>("all");
  const [hideWeakResults, setHideWeakResults] = useState(false);
  const [resultSort, setResultSort] = useState<ResultSort>("best_fit");
  const [providerTestStatus, setProviderTestStatus] = useState("Not tested yet.");
  const [availableCodexModels, setAvailableCodexModels] = useState<string[]>(fallbackCodexModelOptions);
  const [availableOpenCodeModels, setAvailableOpenCodeModels] = useState<string[]>([]);
  const [openCodeModelStatus, setOpenCodeModelStatus] = useState("OpenCode models not loaded.");
  const [availableOllamaModels, setAvailableOllamaModels] = useState<string[]>([]);
  const [ollamaModelStatus, setOllamaModelStatus] = useState("Ollama models not loaded.");
  const [draftingOpportunityCounts, setDraftingOpportunityCounts] = useState<Record<string, number>>({});
  const [draftErrors, setDraftErrors] = useState<Record<string, string>>({});
  const [campaignAssistantBrief, setCampaignAssistantBrief] = useState("");
  const [campaignAssistantStatus, setCampaignAssistantStatus] = useState("Describe the campaign and let the agent fill the form.");
  const [isFillingCampaign, setIsFillingCampaign] = useState(false);
  const [sourceTargetAssistantSource, setSourceTargetAssistantSource] = useState<SearchSource>();
  const [composerFocusNonce, setComposerFocusNonce] = useState(0);
  const [isCreatingCampaign, setIsCreatingCampaign] = useState(false);
  const [isEditingCampaign, setIsEditingCampaign] = useState(false);
  const [newCampaignStep, setNewCampaignStep] = useState<CampaignCreateStep>("brief");
  const [newCampaignDraft, setNewCampaignDraft] = useState<Campaign>(() => createEmptyCampaign(""));
  const [newCampaignName, setNewCampaignName] = useState("");
  const [newCampaignDescription, setNewCampaignDescription] = useState("");
  const [newCampaignError, setNewCampaignError] = useState("");
  const [selectedOpportunityId, setSelectedOpportunityId] = useState<string>();
  const [ruleTestText, setRuleTestText] = useState("");
  const [importText, setImportText] = useState("");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const searchTraceStartRef = useRef<number>(Date.now());
  const activeLLM = useMemo(() => createLLMProvider(state.settings), [state.settings]);
  const activeSearch = useMemo(() => createSearchProvider(state.settings), [state.settings]);
  const selectedCampaign =
    state.campaigns.find((campaign) => campaign.id === state.selectedCampaignId) || state.campaigns[0];

  useEffect(() => {
    selectedSearchRunIdRef.current = selectedSearchRunId;
  }, [selectedSearchRunId]);

  useEffect(() => {
    storage.loadState().then((next) => {
      setState(sanitizeAppState(next));
      setLoaded(true);
      setSelectedOpportunityId(undefined);
    });
  }, [storage]);

  useEffect(() => {
    if (!window.__TAURI_INTERNALS__) return;
    import("@tauri-apps/api/core")
      .then(({ invoke }) => invoke<string[]>("list_codex_models"))
      .then((models) => {
        if (models.length) setAvailableCodexModels(models);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!loaded || state.settings.provider !== "ollama") return;
    let cancelled = false;
    setOllamaModelStatus("Loading Ollama models...");
    listOllamaModels()
      .then((models) => {
        if (cancelled) return;
        setAvailableOllamaModels(models);
        setOllamaModelStatus(`${models.length} Ollama models found.`);
      })
      .catch((error) => {
        if (cancelled) return;
        setAvailableOllamaModels([]);
        setOllamaModelStatus(`Could not load Ollama models: ${errorMessage(error, "Unknown error")}`);
      });
    return () => {
      cancelled = true;
    };
  }, [loaded, state.settings.provider]);

  useEffect(() => {
    if (!loaded || state.settings.provider !== "opencode") return;
    let cancelled = false;
    setOpenCodeModelStatus("Loading OpenCode models...");
    listOpenCodeModels()
      .then((models) => {
        if (cancelled) return;
        setAvailableOpenCodeModels(models);
        setOpenCodeModelStatus(`${models.length} OpenCode models found.`);
      })
      .catch((error) => {
        if (cancelled) return;
        setAvailableOpenCodeModels([]);
        setOpenCodeModelStatus(`Could not load OpenCode models: ${errorMessage(error, "Unknown error")}`);
      });
    return () => {
      cancelled = true;
    };
  }, [loaded, state.settings.provider]);

  useEffect(() => {
    if (!loaded) return;
    setState((current) => {
      if (current.settings.provider !== "codex") return current;
      const models = availableCodexModels.length ? availableCodexModels : fallbackCodexModelOptions;
      const nextModel = models.includes(current.settings.llmModel) ? current.settings.llmModel : models[0];
      if (nextModel === current.settings.llmModel && current.settings.searchProvider === "codex_web_search") {
        return current;
      }
      return {
        ...current,
        settings: { ...current.settings, llmModel: nextModel, searchProvider: "codex_web_search" },
      };
    });
  }, [availableCodexModels, loaded]);

  useEffect(() => {
    if (!loaded || !availableOpenCodeModels.length) return;
    setState((current) => {
      if (current.settings.provider !== "opencode") return current;
      const nextModel = availableOpenCodeModels.includes(current.settings.llmModel)
        ? current.settings.llmModel
        : availableOpenCodeModels[0];
      if (nextModel === current.settings.llmModel) return current;
      return {
        ...current,
        settings: { ...current.settings, llmModel: nextModel },
      };
    });
  }, [availableOpenCodeModels, loaded]);

  useEffect(() => {
    if (!loaded || window.__TAURI_INTERNALS__) return;
    setState((current) => {
      if (current.settings.provider === "codex" || current.settings.searchProvider !== "codex_web_search") {
        return current;
      }
      return {
        ...current,
        settings: { ...current.settings, searchProvider: "agent_search" },
      };
    });
  }, [loaded, state.settings.provider, state.settings.searchProvider]);

  useDebouncedEffect(
    () => {
      storage.saveState(state).catch(() => undefined);
    },
    [state, storage],
    250,
    loaded,
  );

  const campaignSearchRuns = useMemo(() => {
    if (!selectedCampaign) return [];
    return [...state.searchRuns]
      .filter((run) => run.campaignId === selectedCampaign.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [selectedCampaign, state.searchRuns]);

  const latestRun = campaignSearchRuns[0];
  const isNewSearchDraft = isNewSearchDraftId(selectedSearchRunId);
  const selectedRun = isNewSearchDraft ? undefined : campaignSearchRuns.find((run) => run.id === selectedSearchRunId);
  const activeSearchViewId = isNewSearchDraft ? selectedSearchRunId : selectedRun?.id || latestRun?.id;
  const isCurrentSearchRunning = Boolean(isRunning && runningSearchViewId && runningSearchViewId === activeSearchViewId);
  const isAnotherSearchRunning = Boolean(isRunning && !isCurrentSearchRunning);
  const currentSearchTrace = searchTraceViewId === activeSearchViewId ? searchTrace : [];

  const opportunityPool = useMemo(() => {
    if (!selectedCampaign || isNewSearchDraft) return [];
    const campaignOpportunities = state.opportunities.filter(
      (opportunity) => opportunity.campaignId === selectedCampaign.id,
    ).filter((opportunity) => !opportunityMatchesCampaignExclusion(opportunity, selectedCampaign));
    const baseOpportunities = selectedRun
      ? campaignOpportunities.filter((opportunity) => opportunity.searchRunId === selectedRun.id)
      : uniqueCampaignOpportunities(campaignOpportunities);
    return baseOpportunities.sort((a, b) => b.fitScore - a.fitScore || a.riskScore - b.riskScore);
  }, [isNewSearchDraft, selectedCampaign, selectedRun, state.opportunities]);

  const resultSourceOptions = useMemo(
    () => Array.from(new Set(opportunityPool.map((opportunity) => opportunity.source))).sort(),
    [opportunityPool],
  );

  const visibleOpportunities = useMemo(() => {
    const filtered = opportunityPool.filter((opportunity) => {
      if (resultSourceFilter !== "all" && opportunity.source !== resultSourceFilter) return false;
      if (resultRiskFilter !== "all" && opportunity.riskLabel !== resultRiskFilter) return false;
      if (resultStatusFilter === "all" && opportunity.status === "archived") return false;
      if (resultStatusFilter !== "all" && opportunity.status !== resultStatusFilter) return false;
      if (hideWeakResults && opportunity.fitScore < 35) return false;
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (resultSort === "newest") return b.createdAt.localeCompare(a.createdAt);
      if (resultSort === "lowest_risk") return a.riskScore - b.riskScore || b.fitScore - a.fitScore;
      if (resultSort === "most_active") {
        return opportunityActivityValue(b.activityLabel) - opportunityActivityValue(a.activityLabel);
      }
      return b.fitScore - a.fitScore || a.riskScore - b.riskScore;
    });
  }, [
    hideWeakResults,
    resultRiskFilter,
    resultSort,
    resultSourceFilter,
    resultStatusFilter,
    opportunityPool,
  ]);

  const selectedCampaignHistory = useMemo(() => {
    if (!selectedCampaign) return [];
    return state.history.filter((item) => item.campaignId === selectedCampaign.id);
  }, [selectedCampaign, state.history]);

  const selectedOpportunity = opportunityPool.find((opportunity) => opportunity.id === selectedOpportunityId);
  const selectedSnapshot = state.threadSnapshots.find(
    (snapshot) => snapshot.opportunityId === selectedOpportunity?.id,
  );
  const selectedDraft = state.drafts.find((draft) => draft.opportunityId === selectedOpportunity?.id);
  const selectedUrlSeen = Boolean(
    selectedOpportunity &&
      state.history.some(
        (item) => item.url === selectedOpportunity.url && item.opportunityId !== selectedOpportunity.id,
      ),
  );
  const selectedDuplicateWording = Boolean(
    selectedDraft?.draftText && isLikelyDuplicateWording(selectedDraft.draftText, state.history),
  );
  const selectedLinkUsedToday = Boolean(
    selectedCampaign &&
      state.linkUsage.some(
        (item) => item.campaignId === selectedCampaign.id && item.usedAt.startsWith(nowIso().slice(0, 10)),
      ),
  );
  const pendingDeleteRun = pendingSearchRunDelete
    ? state.searchRuns.find(
        (run) => run.id === pendingSearchRunDelete.runId && run.campaignId === pendingSearchRunDelete.campaignId,
      )
    : undefined;
  const pendingDeleteOpportunityIds = pendingDeleteRun
    ? state.opportunities
        .filter((opportunity) => opportunity.searchRunId === pendingDeleteRun.id)
        .map((opportunity) => opportunity.id)
    : [];
  const pendingDeleteDraftCount = pendingDeleteOpportunityIds.length
    ? state.drafts.filter((draft) => pendingDeleteOpportunityIds.includes(draft.opportunityId)).length
    : 0;

  function commit(updater: (current: AppState) => AppState) {
    setState((current) => updater(current));
  }

  function addHistory(item: Omit<HistoryItem, "id" | "createdAt">) {
    commit((current) => ({
      ...current,
      history: [{ ...item, id: createId("hist"), createdAt: nowIso() }, ...current.history],
    }));
  }

  function updateDraftingOpportunity(opportunityId: string, delta: 1 | -1) {
    setDraftingOpportunityCounts((current) => {
      const nextCount = Math.max(0, (current[opportunityId] || 0) + delta);
      if (nextCount > 0) return { ...current, [opportunityId]: nextCount };
      const next = { ...current };
      delete next[opportunityId];
      return next;
    });
  }

  function updateDraftError(opportunityId: string, message?: string) {
    setDraftErrors((current) => {
      if (message) return { ...current, [opportunityId]: message };
      if (!current[opportunityId]) return current;
      const next = { ...current };
      delete next[opportunityId];
      return next;
    });
  }

  function resetSearchProgress() {
    searchTraceStartRef.current = Date.now();
    setSearchSteps(defaultSearchSteps.map((step) => ({ ...step })));
    setSearchTrace([]);
    setSearchIssue("");
  }

  function updateSearchProgress(event: PipelineProgressEvent) {
    setSearchSteps((current) =>
      current.map((step) =>
        step.stage === event.stage
          ? { ...step, label: event.label, status: event.status, detail: event.detail || step.detail }
          : step,
      ),
    );
    if (event.traceTitle || event.traceInput !== undefined || event.traceOutput !== undefined || event.traceMeta !== undefined) {
      setSearchTrace((current) => {
        const retired = shouldRetireRunningTrace(event.status)
          ? current.map((item) =>
              item.stage === event.stage && item.status === "running" ? { ...item, status: event.status } : item,
            )
          : current;

        return [
          ...retired,
          {
          id: createId("trace"),
          stage: event.stage,
          label: event.label,
          status: event.status,
          detail: event.detail || "",
          title: event.traceTitle || event.label,
          elapsedMs: Date.now() - searchTraceStartRef.current,
          input: event.traceInput,
          output: event.traceOutput,
          meta: event.traceMeta,
          },
        ];
      });
    }
  }

  async function ensureDraft(opportunity: Opportunity, instruction?: string, options?: { forceFresh?: boolean }) {
    if (!selectedCampaign) return undefined;
    const existing = state.drafts.find((draft) => draft.opportunityId === opportunity.id);
    if (existing?.draftText && !instruction && !options?.forceFresh) {
      const now = nowIso();
      updateDraftError(opportunity.id);
      commit((current) => ({
        ...current,
        opportunities: current.opportunities.map((item) =>
          item.id === opportunity.id && (item.status === "new" || item.status === "reviewed")
            ? { ...item, status: "drafted", updatedAt: now }
            : item,
        ),
      }));
      return existing;
    }

    const snapshot =
      state.threadSnapshots.find((item) => item.opportunityId === opportunity.id) || selectedSnapshot;
    if (!snapshot) {
      updateDraftError(opportunity.id, "No saved thread snapshot is available for this opportunity.");
      return undefined;
    }

    updateDraftError(opportunity.id);
    updateDraftingOpportunity(opportunity.id, 1);
    try {
      const rewriteContext = { campaign: selectedCampaign, thread: snapshot, rules: state.globalRules };
      let text = "";
      if (instruction) {
        text = await activeLLM.rewriteDraft(
          existing?.draftText || (await activeLLM.draftReply(snapshot, selectedCampaign, state.globalRules)),
          instruction,
          rewriteContext,
        );
      } else if (existing?.draftText && !options?.forceFresh) {
        text = existing.draftText;
      } else {
        text = await activeLLM.draftReply(snapshot, selectedCampaign, state.globalRules);
      }
      if (!instruction && isLikelyDuplicateWording(text, state.history)) {
        text = await activeLLM.rewriteDraft(
          text,
          "Rewrite softer and vary the wording to avoid duplicate phrasing",
          rewriteContext,
        );
      }
      if (!text.trim()) {
        throw new Error("The draft provider returned an empty reply.");
      }
      const now = nowIso();
      const draft: Draft = existing
        ? { ...existing, draftText: text, status: "pending", updatedAt: now }
        : {
            id: createId("draft"),
            campaignId: selectedCampaign.id,
            opportunityId: opportunity.id,
            threadTitle: opportunity.title,
            draftText: text,
            status: "pending",
            createdAt: now,
            updatedAt: now,
          };

      commit((current) => ({
        ...current,
        drafts: existing ? upsertById(current.drafts, draft) : [draft, ...current.drafts],
        opportunities: current.opportunities.map((item) =>
          item.id === opportunity.id ? { ...item, status: "drafted", updatedAt: now } : item,
        ),
      }));
      updateDraftError(opportunity.id);
      return draft;
    } catch (error) {
      updateDraftError(opportunity.id, draftProviderErrorMessage(error, state.settings));
      return undefined;
    } finally {
      updateDraftingOpportunity(opportunity.id, -1);
    }
  }

  async function runSearch(searchPrompt: string, campaignOverride?: Campaign, options?: { preferLatest?: boolean }) {
    const trimmedPrompt = searchPrompt.trim();
    const campaignForRun = campaignOverride || selectedCampaign;
    if (!campaignForRun || isRunning) return;
    const isLatestCheck = options?.preferLatest || !trimmedPrompt;
    const effectivePrompt = trimmedPrompt || campaignDefaultSearchPrompt(campaignForRun);
    if (!effectivePrompt.trim()) {
      setSearchIssue("Add a little campaign context first, then search can run without a separate prompt.");
      return;
    }
    const stateForRun = isLatestCheck
      ? { ...state, settings: { ...state.settings, searchSort: "latest" as const } }
      : state;
    const searchForRun = isLatestCheck ? createSearchProvider(stateForRun.settings) : activeSearch;

    const selectedViewId = selectedSearchRunIdRef.current;
    const selectedDraftForCampaign =
      isNewSearchDraftId(selectedViewId) && selectedViewId?.includes(`_${campaignForRun.id}_`);
    const selectedRunForCampaign = state.searchRuns.some(
      (run) => run.id === selectedViewId && run.campaignId === campaignForRun.id,
    );
    const runViewId =
      selectedDraftForCampaign || selectedRunForCampaign
        ? selectedViewId!
        : selectedRun?.campaignId === campaignForRun.id
          ? selectedRun.id
          : createNewSearchDraftId(campaignForRun.id);

    if (campaignForRun.id !== state.selectedCampaignId) {
      commit((current) => ({ ...current, selectedCampaignId: campaignForRun.id }));
    }
    setSelectedSearchRunId(runViewId);
    selectedSearchRunIdRef.current = runViewId;
    setRunningSearchViewId(runViewId);
    setSearchTraceViewId(runViewId);
    setSelectedOpportunityId(undefined);
    setSearchIssue("");
    setSubmittedPrompt(effectivePrompt);
    setIsRunning(true);
    resetSearchProgress();
    setRunStatus("Preparing search...");
    await waitForBrowserPaint();
    try {
      const result = await runAgentPipeline({
        prompt: effectivePrompt,
        campaign: campaignForRun,
        state: stateForRun,
        llm: activeLLM,
        search: searchForRun,
        onProgress: updateSearchProgress,
      });
      updateSearchProgress({
        stage: "store_results",
        label: "Save",
        status: "running",
        detail: "Writing local history",
        traceTitle: "Saving run locally",
        traceInput: {
          searchRunId: result.searchRun.id,
          opportunities: result.opportunities.length,
          snapshots: result.snapshots.length,
        },
      });
      const existingCampaignUrls = new Set(
        state.opportunities
          .filter((opportunity) => opportunity.campaignId === campaignForRun.id)
          .map((opportunity) => opportunityKey(opportunity)),
      );
      const newOpportunities = result.opportunities.filter(
        (opportunity) => !existingCampaignUrls.has(opportunityKey(opportunity)),
      );
      const newOpportunityIds = new Set(newOpportunities.map((opportunity) => opportunity.id));
      const newSnapshots = result.snapshots.filter((snapshot) => newOpportunityIds.has(snapshot.opportunityId));
      const duplicateOpportunityCount = Math.max(0, result.opportunities.length - newOpportunities.length);
      const savedSearchRun = {
        ...result.searchRun,
        resultCount: newOpportunities.length,
      };
      setRunStatus(
        `Search ready. ${newOpportunities.length} new unique opportunit${
          newOpportunities.length === 1 ? "y" : "ies"
        } saved.`,
      );
      const stillViewingRun = selectedSearchRunIdRef.current === runViewId;
      if (stillViewingRun) {
        setSelectedSearchRunId(undefined);
        selectedSearchRunIdRef.current = undefined;
        setSearchTraceViewId(savedSearchRun.id);
      }
      setState((current) => ({
        ...current,
        searchRuns: [savedSearchRun, ...current.searchRuns],
        opportunities: [...newOpportunities, ...current.opportunities],
        threadSnapshots: [...newSnapshots, ...current.threadSnapshots],
        llmRuns: [...result.llmRuns, ...current.llmRuns],
      }));
      updateSearchProgress({
        stage: "store_results",
        label: "Save",
        status: "complete",
        detail: `${newOpportunities.length} new saved locally`,
        traceTitle: "Saved run locally",
        traceOutput: {
          searchRunId: savedSearchRun.id,
          foundOpportunities: result.opportunities.length,
          savedOpportunities: newOpportunities.length,
          duplicatesAlreadyInCampaign: duplicateOpportunityCount,
        },
      });
      if (!result.opportunities.length && stillViewingRun) {
        setSearchIssue("No ranked opportunities came back. Try a broader prompt or switch search provider.");
      } else if (!newOpportunities.length && stillViewingRun) {
        setSearchIssue("No new opportunities were added. The matching thread URLs are already saved in this campaign.");
      }
      if (stillViewingRun) setSelectedOpportunityId(undefined);
    } catch (error) {
      const message = errorMessage(error, "Unknown provider error");
      const stillViewingRun = selectedSearchRunIdRef.current === runViewId;
      if (stillViewingRun) {
        setSearchIssue(message);
        setRunStatus(`Provider failed: ${message}`);
      }
      updateSearchProgress({
        stage: "store_results",
        label: "Run failed",
        status: "error",
        detail: message,
        traceTitle: "Run failed",
        traceOutput: message,
      });
      setSearchSteps((current) =>
        current.map((step) => (step.status === "running" ? { ...step, status: "error", detail: message } : step)),
      );
    } finally {
      setIsRunning(false);
      setRunningSearchViewId(undefined);
    }
  }

  async function handlePromptSubmit(event: FormEvent) {
    event.preventDefault();
    const searchPrompt = prompt.trim();
    if (!selectedCampaign || isRunning) return;
    setPrompt("");
    await runSearch(searchPrompt);
  }

  async function retryLatestSearch() {
    await runSearch(selectedRun?.originalPrompt || latestRun?.originalPrompt || submittedPrompt || prompt, undefined, {
      preferLatest: true,
    });
  }

  async function broadenLatestSearch() {
    const basePrompt = selectedRun?.originalPrompt || latestRun?.originalPrompt || submittedPrompt || prompt;
    await runSearch(`Find broader related discussion threads for: ${basePrompt}`);
  }

  function deleteSearchRun(campaignId: string, runId: string) {
    const run = state.searchRuns.find((item) => item.id === runId && item.campaignId === campaignId);
    if (!run) return;
    setPendingSearchRunDelete({ campaignId, runId });
  }

  function confirmDeleteSearchRun() {
    if (!pendingSearchRunDelete) return;
    const { runId } = pendingSearchRunDelete;
    const deletedOpportunityIds = new Set(
      state.opportunities
        .filter((opportunity) => opportunity.searchRunId === runId)
        .map((opportunity) => opportunity.id),
    );

    commit((current) => ({
      ...current,
      searchRuns: current.searchRuns.filter((item) => item.id !== runId),
      opportunities: current.opportunities.filter((opportunity) => opportunity.searchRunId !== runId),
      threadSnapshots: current.threadSnapshots.filter((snapshot) => !deletedOpportunityIds.has(snapshot.opportunityId)),
      drafts: current.drafts.filter((draft) => !deletedOpportunityIds.has(draft.opportunityId)),
    }));

    if (selectedSearchRunIdRef.current === runId) {
      setSelectedSearchRunId(undefined);
      selectedSearchRunIdRef.current = undefined;
    }
    if (selectedOpportunity && deletedOpportunityIds.has(selectedOpportunity.id)) {
      setSelectedOpportunityId(undefined);
    }
    if (searchTraceViewId === runId) {
      setSearchTraceViewId(undefined);
      setSearchTrace([]);
      setSearchIssue("");
    }
    setPendingSearchRunDelete(undefined);
  }

  async function reviewOpportunity(opportunity: Opportunity) {
    const now = nowIso();
    setSelectedOpportunityId(opportunity.id);
    commit((current) => ({
      ...current,
      opportunities: current.opportunities.map((item) =>
        item.id === opportunity.id ? { ...item, status: "reviewed", updatedAt: now } : item,
      ),
    }));
    addHistory({
      campaignId: opportunity.campaignId,
      opportunityId: opportunity.id,
      threadTitle: opportunity.title,
      url: opportunity.url,
      action: "reviewed",
    });
    await ensureDraft(opportunity);
  }

  async function makeNoLink(opportunity: Opportunity) {
    setSelectedOpportunityId(opportunity.id);
    await ensureDraft(opportunity, "Create a no-link version");
  }

  async function createDraftMode(opportunity: Opportunity, mode: DraftMode) {
    setSelectedOpportunityId(opportunity.id);
    const option = draftModeOptions.find((item) => item.mode === mode);
    await ensureDraft(opportunity, option?.instruction, { forceFresh: mode === "helpful" });
  }

  function skipOpportunity(opportunity: Opportunity) {
    const now = nowIso();
    commit((current) => ({
      ...current,
      opportunities: current.opportunities.map((item) =>
        item.id === opportunity.id ? { ...item, status: "skipped", updatedAt: now } : item,
      ),
    }));
    addHistory({
      campaignId: opportunity.campaignId,
      opportunityId: opportunity.id,
      threadTitle: opportunity.title,
      url: opportunity.url,
      action: "skipped",
    });
  }

  function archiveOpportunity(opportunity: Opportunity) {
    const now = nowIso();
    commit((current) => ({
      ...current,
      opportunities: current.opportunities.map((item) =>
        item.id === opportunity.id ? { ...item, status: "archived", updatedAt: now } : item,
      ),
    }));
    addHistory({
      campaignId: opportunity.campaignId,
      opportunityId: opportunity.id,
      threadTitle: opportunity.title,
      url: opportunity.url,
      action: "archived",
    });
    if (selectedOpportunityId === opportunity.id) setSelectedOpportunityId(undefined);
  }

  async function openThread(opportunity: Opportunity) {
    const copyOnly = state.settings.browserBehavior === "copy_only";
    if (copyOnly) {
      await browserProvider.copyDraftToClipboard(opportunity.url);
    } else {
      await browserProvider.openUrl(opportunity.url);
    }
    const now = nowIso();
    commit((current) => ({
      ...current,
      opportunities: current.opportunities.map((item) =>
        item.id === opportunity.id ? { ...item, status: copyOnly ? "copied" : "opened", updatedAt: now } : item,
      ),
    }));
    addHistory({
      campaignId: opportunity.campaignId,
      opportunityId: opportunity.id,
      threadTitle: opportunity.title,
      url: opportunity.url,
      action: copyOnly ? "copied" : "opened",
    });
  }

  async function copyDraft(draft: Draft) {
    await browserProvider.copyDraftToClipboard(draft.draftText);
    const now = nowIso();
    commit((current) => ({
      ...current,
      drafts: current.drafts.map((item) =>
        item.id === draft.id ? { ...item, status: "copied", updatedAt: now } : item,
      ),
      opportunities: current.opportunities.map((item) =>
        item.id === draft.opportunityId ? { ...item, status: "copied", updatedAt: now } : item,
      ),
      linkUsage: hasLink(draft.draftText)
        ? [
            {
              id: createId("link"),
              campaignId: draft.campaignId,
              url: draft.draftText.match(/https?:\/\/\S+/i)?.[0] || "",
              usedAt: now,
              context: draft.threadTitle,
            },
            ...current.linkUsage,
          ]
        : current.linkUsage,
    }));
    addHistory({
      campaignId: draft.campaignId,
      opportunityId: draft.opportunityId,
      threadTitle: draft.threadTitle,
      action: "copied",
      wording: draft.draftText,
    });
  }

  async function copyThreadUrl(opportunity: Opportunity) {
    await browserProvider.copyDraftToClipboard(opportunity.url);
    const now = nowIso();
    commit((current) => ({
      ...current,
      opportunities: current.opportunities.map((item) =>
        item.id === opportunity.id ? { ...item, status: "copied", updatedAt: now } : item,
      ),
    }));
    addHistory({
      campaignId: opportunity.campaignId,
      opportunityId: opportunity.id,
      threadTitle: opportunity.title,
      url: opportunity.url,
      action: "copied",
      wording: opportunity.url,
    });
  }

  async function copyDraftPayload(opportunity: Opportunity, mode: DraftMode) {
    if (!selectedCampaign) return;
    const snapshot =
      state.threadSnapshots.find((item) => item.opportunityId === opportunity.id) || selectedSnapshot;
    if (!snapshot) return;

    const instruction = draftModeInstruction(mode);
    const includeToolGuard = state.settings.provider === "opencode";
    const existingDraft = state.drafts.find((item) => item.opportunityId === opportunity.id);
    const prompt =
      instruction && existingDraft?.draftText
        ? rewriteDraftPrompt(
            existingDraft.draftText,
            instruction,
            { campaign: selectedCampaign, thread: snapshot, rules: state.globalRules },
            { includeToolGuard },
          )
        : draftReplyPrompt(snapshot, selectedCampaign, state.globalRules, { includeToolGuard });

    await copyTextWithFallback(JSON.stringify(providerRunPayload(state.settings, prompt), null, 2));
  }

  async function prepareManualReply(opportunity: Opportunity) {
    const draft = state.drafts.find((item) => item.opportunityId === opportunity.id) || (await ensureDraft(opportunity));
    if (!draft) return;

    const now = nowIso();
    await browserProvider.copyDraftToClipboard(draft.draftText);
    if (state.settings.browserBehavior === "system") {
      await browserProvider.openUrl(opportunity.url);
    }

    commit((current) => ({
      ...current,
      drafts: current.drafts.map((item) =>
        item.id === draft.id ? { ...item, status: "copied", updatedAt: now } : item,
      ),
      opportunities: current.opportunities.map((item) =>
        item.id === opportunity.id
          ? { ...item, status: state.settings.browserBehavior === "system" ? "opened" : "copied", updatedAt: now }
          : item,
      ),
      linkUsage: hasLink(draft.draftText)
        ? [
            {
              id: createId("link"),
              campaignId: draft.campaignId,
              url: draft.draftText.match(/https?:\/\/\S+/i)?.[0] || "",
              usedAt: now,
              context: draft.threadTitle,
            },
            ...current.linkUsage,
          ]
        : current.linkUsage,
    }));

    addHistory({
      campaignId: draft.campaignId,
      opportunityId: draft.opportunityId,
      threadTitle: draft.threadTitle,
      url: opportunity.url,
      action: "copied",
      wording: draft.draftText,
    });
    if (state.settings.browserBehavior === "system") {
      addHistory({
        campaignId: draft.campaignId,
        opportunityId: draft.opportunityId,
        threadTitle: draft.threadTitle,
        url: opportunity.url,
        action: "opened",
      });
    }
  }

  function approveDraft(draft: Draft) {
    const now = nowIso();
    commit((current) => ({
      ...current,
      drafts: current.drafts.map((item) =>
        item.id === draft.id ? { ...item, status: "approved", updatedAt: now } : item,
      ),
      opportunities: current.opportunities.map((item) =>
        item.id === draft.opportunityId ? { ...item, status: "approved", updatedAt: now } : item,
      ),
    }));
    addHistory({
      campaignId: draft.campaignId,
      opportunityId: draft.opportunityId,
      threadTitle: draft.threadTitle,
      action: "approved",
      wording: draft.draftText,
    });
  }

  function updateDraftText(draft: Draft, draftText: string) {
    const now = nowIso();
    commit((current) => ({
      ...current,
      drafts: current.drafts.map((item) =>
        item.id === draft.id ? { ...item, draftText, status: "pending", updatedAt: now } : item,
      ),
    }));
  }

  function markManualPosted(draft: Draft) {
    const now = nowIso();
    commit((current) => ({
      ...current,
      drafts: current.drafts.map((item) =>
        item.id === draft.id ? { ...item, status: "approved", updatedAt: now } : item,
      ),
      opportunities: current.opportunities.map((item) =>
        item.id === draft.opportunityId ? { ...item, status: "manual_posted", updatedAt: now } : item,
      ),
      linkUsage: hasLink(draft.draftText)
        ? [
            {
              id: createId("link"),
              campaignId: draft.campaignId,
              url: draft.draftText.match(/https?:\/\/\S+/i)?.[0] || "",
              usedAt: now,
              context: draft.threadTitle,
            },
            ...current.linkUsage,
          ]
        : current.linkUsage,
    }));
    addHistory({
      campaignId: draft.campaignId,
      opportunityId: draft.opportunityId,
      threadTitle: draft.threadTitle,
      action: "manual_posted",
      wording: draft.draftText,
    });
  }

  function updateCampaign(next: Campaign) {
    commit((current) => ({
      ...current,
      campaigns: upsertById(current.campaigns, { ...next, updatedAt: nowIso() }),
    }));
  }

  function startCreateCampaign() {
    const draft = createEmptyCampaign("");
    setNewCampaignDraft(draft);
    setNewCampaignStep("brief");
    setActiveCampaignSection("overview");
    setNewCampaignName("");
    setNewCampaignDescription("");
    setCampaignAssistantBrief("");
    setCampaignAssistantStatus("Tell us what this campaign should find, or paste a URL.");
    setNewCampaignError("");
    setIsCreatingCampaign(true);
    setIsEditingCampaign(false);
    if (view !== "campaigns") setLastAppView(view);
    setView("campaigns");
  }

  function cancelCreateCampaign() {
    setIsCreatingCampaign(false);
    setIsEditingCampaign(false);
    setNewCampaignError("");
  }

  function submitCreateCampaign() {
    const name = (newCampaignDraft.name || newCampaignName).trim();
    const description = (newCampaignDraft.description || newCampaignDescription).trim();
    if (!name) {
      setNewCampaignError("Campaign name is required.");
      setNewCampaignStep("brief");
      return;
    }
    if (state.campaigns.some((campaign) => campaign.name.trim().toLowerCase() === name.toLowerCase())) {
      setNewCampaignError("A campaign with this name already exists.");
      return;
    }

    const campaign = { ...newCampaignDraft, name, description, updatedAt: nowIso() };
    commit((current) => ({
      ...current,
      campaigns: [campaign, ...current.campaigns],
      selectedCampaignId: campaign.id,
    }));
    setSelectedSearchRunId(undefined);
    setIsCreatingCampaign(false);
    setIsEditingCampaign(false);
    setNewCampaignName("");
    setNewCampaignDescription("");
    setNewCampaignDraft(createEmptyCampaign(""));
    setNewCampaignStep("brief");
    setNewCampaignError("");
  }

  async function fillNewCampaignWithAgent(brief: string) {
    const trimmed = brief.trim();
    if (!trimmed || isFillingCampaign) {
      setCampaignAssistantStatus("Tell us what this campaign should find first.");
      return;
    }
    setIsFillingCampaign(true);
    setCampaignAssistantStatus(`Asking ${providerLabel(state.settings.provider)} to prepare the campaign...`);
    await waitForBrowserPaint();
    try {
      const baseCampaign = {
        ...newCampaignDraft,
        name: newCampaignDraft.name || newCampaignName || trimmed.split(/\s+/).slice(0, 5).join(" "),
        description: newCampaignDraft.description || newCampaignDescription || trimmed,
      };
      const suggestion = sanitizeCampaignSuggestion(await activeLLM.suggestCampaign(trimmed, baseCampaign));
      const next = mergeCampaignSuggestion(baseCampaign, suggestion);
      setNewCampaignDraft(next);
      setNewCampaignName(next.name);
      setNewCampaignDescription(next.description);
      setCampaignAssistantStatus("Campaign draft filled. Review each section before creating it.");
      setNewCampaignStep("basics");
      setNewCampaignError("");
    } catch (error) {
      setCampaignAssistantStatus(`Could not fill campaign: ${errorMessage(error, "Provider failed")}`);
    } finally {
      setIsFillingCampaign(false);
    }
  }

  async function fillCampaignWithAgent(campaign: Campaign, brief: string) {
    const trimmed = brief.trim();
    if (!trimmed || isFillingCampaign) {
      setCampaignAssistantStatus("Describe what the campaign should find first.");
      return;
    }
    setIsFillingCampaign(true);
    setCampaignAssistantStatus(`Asking ${providerLabel(state.settings.provider)} to fill the campaign form...`);
    await waitForBrowserPaint();
    try {
      const suggestion = sanitizeCampaignSuggestion(await activeLLM.suggestCampaign(trimmed, campaign));
      updateCampaign(mergeCampaignSuggestion(campaign, suggestion));
      setCampaignAssistantStatus("Form filled. Review the fields before searching.");
    } catch (error) {
      setCampaignAssistantStatus(`Could not fill campaign: ${errorMessage(error, "Provider failed")}`);
    } finally {
      setIsFillingCampaign(false);
    }
  }

  async function findSourceTargetsWithAgent(campaign: Campaign, source: SearchSource, extraContext?: string) {
    if (isFillingCampaign) return;
    setIsFillingCampaign(true);
    setSourceTargetAssistantSource(source);
    setCampaignAssistantStatus(`Finding ${sourceLabels[source]} targets with ${providerLabel(state.settings.provider)}...`);
    await waitForBrowserPaint();
    try {
      const brief = [
        `Find relevant source-specific targets for the "${sourceLabels[source]}" source in this Outreach Workbench campaign.`,
        sourceTargetAiInstructions[source],
        "Return campaign JSON with sourceTargets. Include only useful targets for this exact source.",
        "Targets should help one human find relevant discussion threads for manual review and manual final posting.",
        "Do not suggest bots, mass posting, proxy usage, CAPTCHA bypassing, scraping private pages, or auto-submit behavior.",
        extraContext?.trim() ? `Extra user notes: ${extraContext.trim()}` : "",
        `Current campaign: ${campaign.name}`,
        campaign.description ? `Description: ${campaign.description}` : "",
        campaign.targetAudience ? `Audience: ${campaign.targetAudience}` : "",
        campaign.targetTopics.length ? `Topics: ${campaign.targetTopics.join(", ")}` : "",
        campaign.positiveSignals.length ? `Positive signals: ${campaign.positiveSignals.join(", ")}` : "",
        campaign.negativeSignals.length ? `Avoid: ${campaign.negativeSignals.join(", ")}` : "",
      ].filter(Boolean).join("\n");
      const suggestion = sanitizeCampaignSuggestion(await activeLLM.suggestCampaign(brief, campaign));
      const suggestedTargets = (suggestion.sourceTargets || []).filter((target) => target.source === source);
      if (!suggestedTargets.length) {
        setCampaignAssistantStatus(`No ${sourceLabels[source]} targets came back. Add a bit more context and try again.`);
        return;
      }
      const nextTargets = mergeSourceTargets(campaign.sourceTargets || [], source, suggestedTargets);
      updateCampaign({
        ...campaign,
        sourceTargets: nextTargets,
        targetCommunities: legacyCommunitiesFromSourceTargets(nextTargets),
      });
      setCampaignAssistantStatus(`Added ${suggestedTargets.length} ${sourceLabels[source]} target${suggestedTargets.length === 1 ? "" : "s"}.`);
    } catch (error) {
      setCampaignAssistantStatus(`Could not find targets: ${errorMessage(error, "Provider failed")}`);
    } finally {
      setIsFillingCampaign(false);
      setSourceTargetAssistantSource(undefined);
    }
  }

  function updateRule(next: GlobalRule) {
    commit((current) => ({
      ...current,
      globalRules: upsertById(current.globalRules, { ...next, updatedAt: nowIso() }).sort(
        (a, b) => a.priority - b.priority,
      ),
    }));
  }

  function updateSettings(next: Partial<AppSettings>) {
    commit((current) => ({
      ...current,
      settings: { ...current.settings, ...normalizeSettingsUpdate(current.settings, next, availableCodexModels) },
    }));
  }

  function navigateView(next: ViewKey) {
    if (next === "settings") {
      if (view !== "settings") setLastAppView(view);
      setView("settings");
      return;
    }
    if (next === "campaigns") {
      if (view !== "campaigns") setLastAppView(view);
      setIsCreatingCampaign(false);
      setIsEditingCampaign(false);
      setActiveCampaignSection("overview");
      setView("campaigns");
      return;
    }
    setView(next);
  }

  function closeSettings() {
    setView(lastAppView === "settings" ? "search" : lastAppView);
  }

  function closeCampaignSettings() {
    setIsCreatingCampaign(false);
    setIsEditingCampaign(false);
    setView(lastAppView === "settings" || lastAppView === "campaigns" ? "search" : lastAppView);
  }

  async function testLLMProvider() {
    if (!selectedCampaign) return;
    setProviderTestStatus("Testing LLM provider...");
    try {
      const response = await activeLLM.enhancePrompt("people asking for practical salary help", selectedCampaign);
      setProviderTestStatus(`LLM OK: ${response.slice(0, 140)}`);
    } catch (error) {
      setProviderTestStatus(`LLM failed: ${error instanceof Error ? error.message : "Unknown error"}`);
    }
  }

  async function testSearchProvider() {
    setProviderTestStatus("Testing search provider...");
    try {
      const results = await activeSearch.search("people looking for salary in uk", selectedCampaign);
      setProviderTestStatus(`Search OK: ${results.length} results from ${activeSearch.id}`);
    } catch (error) {
      setProviderTestStatus(`Search failed: ${error instanceof Error ? error.message : "Unknown error"}`);
    }
  }

  const appCommands = useMemo<AppCommand[]>(() => {
    const campaignById = new Map(state.campaigns.map((campaign) => [campaign.id, campaign]));
    const campaignCommands: AppCommand[] = state.campaigns.map((campaign) => ({
      id: `campaign:${campaign.id}`,
      type: "campaign",
      label: campaign.name,
      description: campaign.description || campaign.targetAudience || "Open campaign inbox",
      campaignId: campaign.id,
    }));
    const searchCommands: AppCommand[] = [...state.searchRuns]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 12)
      .map((run) => {
        const campaign = campaignById.get(run.campaignId);
        const date = new Date(run.createdAt);
        const dateLabel = Number.isNaN(date.getTime())
          ? "Saved search"
          : date.toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
        return {
          id: `search:${run.id}`,
          type: "search",
          label: run.originalPrompt,
          description: `${campaign?.name || "Campaign"} - ${dateLabel}`,
          campaignId: run.campaignId,
          runId: run.id,
        };
      });

    return [
      { id: "new-campaign", type: "new-campaign", label: "New campaign", description: "Create a campaign setup" },
      { id: "view:campaigns", type: "view", label: "Campaigns", description: "Browse all campaign setup", view: "campaigns" },
      { id: "view:settings", type: "view", label: "Settings", description: "Open provider, search, rules, and history settings", view: "settings" },
      ...campaignCommands,
      ...searchCommands,
    ];
  }, [state.campaigns, state.searchRuns]);

  function runAppCommand(command: AppCommand) {
    if (command.type === "new-campaign") {
      startCreateCampaign();
      return;
    }

    if (command.type === "view") {
      navigateView(command.view);
      return;
    }

    commit((current) => ({ ...current, selectedCampaignId: command.campaignId }));
    setSelectedOpportunityId(undefined);
    setIsCreatingCampaign(false);
    setIsEditingCampaign(false);
    setView("search");

    if (command.type === "search") {
      setSelectedSearchRunId(command.runId);
      selectedSearchRunIdRef.current = command.runId;
      return;
    }

    setSelectedSearchRunId(undefined);
    selectedSearchRunIdRef.current = undefined;
  }

  const appBusy = !loaded;

  return (
    <SidebarProvider
      style={
        {
          "--sidebar-width": "288px",
          "--header-height": "3.5rem",
        } as CSSProperties
      }
    >
      <AlertDialog
        open={Boolean(pendingSearchRunDelete)}
        onOpenChange={(open) => {
          if (!open) setPendingSearchRunDelete(undefined);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove search?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes the saved search run
              {pendingDeleteRun?.originalPrompt ? ` "${pendingDeleteRun.originalPrompt}"` : ""} and{" "}
              {pendingDeleteOpportunityIds.length} saved result
              {pendingDeleteOpportunityIds.length === 1 ? "" : "s"}
              {pendingDeleteDraftCount ? `, including ${pendingDeleteDraftCount} draft${pendingDeleteDraftCount === 1 ? "" : "s"}` : ""}.
              History and link usage stay saved for duplicate checks.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <Button variant="destructive" onClick={confirmDeleteSearchRun}>
              <Trash2 className="h-4 w-4" />
              Remove search
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AppTitleBar commands={appCommands} onSelectCommand={runAppCommand} />
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {!sidebarCollapsed ? (
          <AppSidebar
            variant="inset"
            campaigns={state.campaigns}
            searchRuns={state.searchRuns}
            selectedCampaignId={state.selectedCampaignId}
            selectedSearchRunId={isNewSearchDraft ? undefined : selectedRun?.id}
            newSearchCampaignId={isNewSearchDraft ? state.selectedCampaignId : undefined}
            view={view}
            settingsSection={activeSettingsSection}
            campaignSection={activeCampaignSection}
            isCreatingCampaign={isCreatingCampaign}
            isEditingCampaign={isEditingCampaign}
            newCampaignStep={newCampaignStep}
            newCampaignDraft={newCampaignDraft}
            onViewChange={navigateView}
            onSettingsSectionChange={setActiveSettingsSection}
            onSettingsBack={closeSettings}
            onCampaignSectionChange={setActiveCampaignSection}
            onNewCampaignStep={setNewCampaignStep}
            onCampaignBack={closeCampaignSettings}
            onCreateCampaign={startCreateCampaign}
            onEditCampaign={(campaignId) => {
              if (view !== "campaigns") setLastAppView(view);
              commit((current) => ({ ...current, selectedCampaignId: campaignId }));
              setActiveCampaignSection("overview");
              setIsCreatingCampaign(false);
              setIsEditingCampaign(true);
              setSelectedSearchRunId(undefined);
              setView("campaigns");
            }}
            onSelectCampaign={(campaignId) => {
              commit((current) => ({ ...current, selectedCampaignId: campaignId }));
              setSelectedSearchRunId(undefined);
              setIsCreatingCampaign(false);
              setIsEditingCampaign(false);
              setView("search");
            }}
            onStartCampaignSearch={(campaignId) => {
              const draftId = createNewSearchDraftId(campaignId);
              setPrompt("");
              setSubmittedPrompt("");
              if (!isRunning) {
                setRunStatus("Ready for a new search. Add an optional prompt or run the campaign.");
                resetSearchProgress();
                setSearchTraceViewId(undefined);
              }
              setSearchIssue("");
              setSelectedSearchRunId(draftId);
              selectedSearchRunIdRef.current = draftId;
              setSelectedOpportunityId(undefined);
              commit((current) => ({ ...current, selectedCampaignId: campaignId }));
              setIsCreatingCampaign(false);
              setIsEditingCampaign(false);
              setView("search");
              setComposerFocusNonce((value) => value + 1);
            }}
            onSelectSearchRun={(campaignId, runId) => {
              commit((current) => ({ ...current, selectedCampaignId: campaignId }));
              setSelectedSearchRunId(runId);
              setSelectedOpportunityId(undefined);
              setIsCreatingCampaign(false);
              setIsEditingCampaign(false);
              setView("search");
            }}
            onDeleteSearchRun={deleteSearchRun}
          />
        ) : null}
        <SidebarInset>
          <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-white">
            {appBusy ? (
              <div className="grid h-full place-items-center text-sm text-muted-foreground">Loading workspace...</div>
            ) : (
              <>
                {view === "search" ? (
                  <InboxWorkspace
                    campaign={selectedCampaign}
                    latestRun={isNewSearchDraft ? undefined : selectedRun || latestRun}
                    opportunityScope={isNewSearchDraft ? "new" : selectedRun ? "run" : "campaign"}
                    searchRunCount={campaignSearchRuns.length}
                    opportunities={visibleOpportunities}
                    totalOpportunityCount={opportunityPool.length}
                    sourceOptions={resultSourceOptions}
                    sourceFilter={resultSourceFilter}
                    riskFilter={resultRiskFilter}
                    statusFilter={resultStatusFilter}
                    hideWeakResults={hideWeakResults}
                    resultSort={resultSort}
                    onSourceFilter={setResultSourceFilter}
                    onRiskFilter={setResultRiskFilter}
                    onStatusFilter={setResultStatusFilter}
                    onHideWeakResults={setHideWeakResults}
                    onResultSort={setResultSort}
                    selectedOpportunity={selectedOpportunity}
                    selectedSnapshot={selectedSnapshot}
                    selectedDraft={selectedDraft}
                    urlSeen={selectedUrlSeen}
                    duplicateWording={selectedDuplicateWording}
              linkUsedToday={selectedLinkUsedToday}
              prompt={prompt}
                    composerFocusNonce={composerFocusNonce}
                    submittedPrompt={submittedPrompt}
                    setPrompt={setPrompt}
                    isRunning={isCurrentSearchRunning}
                    isAnotherSearchRunning={isAnotherSearchRunning}
                    runStatus={runStatus}
                    searchIssue={searchTraceViewId === activeSearchViewId || !isRunning ? searchIssue : ""}
                    searchSteps={searchSteps}
                    searchTrace={currentSearchTrace}
                    draftingOpportunityCounts={draftingOpportunityCounts}
                    draftErrors={draftErrors}
                    settings={state.settings}
                    codexModels={availableCodexModels}
                    openCodeModels={availableOpenCodeModels}
                    openCodeStatus={openCodeModelStatus}
                    ollamaModels={availableOllamaModels}
                    ollamaStatus={ollamaModelStatus}
                    onUpdateSettings={updateSettings}
                    onUpdateCampaign={updateCampaign}
                    onSubmit={handlePromptSubmit}
                    onRetrySearch={retryLatestSearch}
                    onBroadenSearch={broadenLatestSearch}
                    onReview={reviewOpportunity}
                    onNoLink={makeNoLink}
                    onDraftMode={createDraftMode}
                    onSkip={skipOpportunity}
                    onArchive={archiveOpportunity}
                    onOpen={openThread}
                    openLabel={state.settings.browserBehavior === "copy_only" ? "Copy URL" : "Open thread"}
                    onCopyUrl={copyThreadUrl}
                    onCopyDraft={copyDraft}
                    onCopyPayload={copyDraftPayload}
                    onPrepareReply={prepareManualReply}
                    onApproveDraft={approveDraft}
                    onUpdateDraft={updateDraftText}
                    onManualPosted={markManualPosted}
                    onCloseDetail={() => setSelectedOpportunityId(undefined)}
                    sidebarCollapsed={sidebarCollapsed}
                    onToggleSidebar={() => setSidebarCollapsed((collapsed) => !collapsed)}
                    onSelect={(opportunity) => {
                      setSelectedOpportunityId(opportunity.id);
                    }}
                  />
                ) : null}
                {view === "campaigns" ? (
                  <CampaignsScreen
                    campaigns={state.campaigns}
                    searchRuns={state.searchRuns}
                    selectedCampaignId={state.selectedCampaignId}
                    activeSection={activeCampaignSection}
                    searchSourceOptions={searchSourceOptions}
                    isCreating={isCreatingCampaign}
                    isEditing={isEditingCampaign}
                    newCampaignStep={newCampaignStep}
                    newCampaignDraft={newCampaignDraft}
                    newCampaignName={newCampaignName}
                    newCampaignDescription={newCampaignDescription}
                    newCampaignError={newCampaignError}
                    assistantBrief={campaignAssistantBrief}
                    assistantStatus={campaignAssistantStatus}
                    isAssistantRunning={isFillingCampaign}
                    sourceTargetAssistantSource={sourceTargetAssistantSource}
                    providerName={providerLabel(state.settings.provider)}
                    settings={state.settings}
                    codexModels={availableCodexModels}
                    openCodeModels={availableOpenCodeModels}
                    openCodeStatus={openCodeModelStatus}
                    ollamaModels={availableOllamaModels}
                    ollamaStatus={ollamaModelStatus}
                    onAssistantBriefChange={setCampaignAssistantBrief}
                    onSectionChange={setActiveCampaignSection}
                    onFillWithAgent={fillCampaignWithAgent}
                    onFillNewCampaignWithAgent={fillNewCampaignWithAgent}
                    onFindSourceTargets={findSourceTargetsWithAgent}
                    onCreate={startCreateCampaign}
                    onEdit={(campaignId) => {
                      commit((current) => ({ ...current, selectedCampaignId: campaignId }));
                      setActiveCampaignSection("overview");
                      setIsCreatingCampaign(false);
                      setIsEditingCampaign(true);
                      setSelectedSearchRunId(undefined);
                    }}
                    onSelectCampaign={(campaignId) => {
                      commit((current) => ({ ...current, selectedCampaignId: campaignId }));
                      setSelectedSearchRunId(undefined);
                      setSelectedOpportunityId(undefined);
                      setIsCreatingCampaign(false);
                      setIsEditingCampaign(false);
                      setView("search");
                    }}
                    onStartSearch={(campaignId) => {
                      const draftId = createNewSearchDraftId(campaignId);
                      setPrompt("");
                      setSubmittedPrompt("");
                      if (!isRunning) {
                        setRunStatus("Ready for a new search. Add an optional prompt or run the campaign.");
                        resetSearchProgress();
                        setSearchTraceViewId(undefined);
                      }
                      setSearchIssue("");
                      setSelectedSearchRunId(draftId);
                      selectedSearchRunIdRef.current = draftId;
                      setSelectedOpportunityId(undefined);
                      commit((current) => ({ ...current, selectedCampaignId: campaignId }));
                      setIsCreatingCampaign(false);
                      setIsEditingCampaign(false);
                      setView("search");
                      setComposerFocusNonce((value) => value + 1);
                    }}
                    onSelectSearchRun={(campaignId, runId) => {
                      commit((current) => ({ ...current, selectedCampaignId: campaignId }));
                      setSelectedSearchRunId(runId);
                      setSelectedOpportunityId(undefined);
                      setIsCreatingCampaign(false);
                      setIsEditingCampaign(false);
                      setView("search");
                    }}
                    onNewCampaignStep={setNewCampaignStep}
                    onNewCampaignDraft={(campaign) => {
                      setNewCampaignDraft(campaign);
                      setNewCampaignName(campaign.name);
                      setNewCampaignDescription(campaign.description);
                    }}
                    onNewCampaignName={(name) => {
                      setNewCampaignName(name);
                      setNewCampaignDraft((campaign) => ({ ...campaign, name }));
                    }}
                    onNewCampaignDescription={(description) => {
                      setNewCampaignDescription(description);
                      setNewCampaignDraft((campaign) => ({ ...campaign, description }));
                    }}
                    onSubmitCreate={submitCreateCampaign}
                    onCancelCreate={cancelCreateCampaign}
                    onUpdateSettings={updateSettings}
                    onUpdate={updateCampaign}
                    onDelete={(id) =>
                      commit((current) => ({
                        ...current,
                        campaigns: removeById(current.campaigns, id),
                        selectedCampaignId:
                          current.selectedCampaignId === id
                            ? current.campaigns.find((campaign) => campaign.id !== id)?.id
                            : current.selectedCampaignId,
                      }))
                    }
                  />
                ) : null}
                {view === "drafts" ? (
                  <DraftQueueScreen
                    drafts={state.drafts}
                    opportunities={state.opportunities}
                    campaigns={state.campaigns}
                    onCopy={copyDraft}
                    onApprove={approveDraft}
                    onUpdate={updateDraftText}
                    onManualPosted={markManualPosted}
                    onPrepareReply={async (draft) => {
                      const opportunity = state.opportunities.find((item) => item.id === draft.opportunityId);
                      if (opportunity) await prepareManualReply(opportunity);
                    }}
                    openLabel={state.settings.browserBehavior === "copy_only" ? "Copy URL" : "Open thread"}
                    onOpen={async (draft) => {
                      const opportunity = state.opportunities.find((item) => item.id === draft.opportunityId);
                      if (opportunity) await openThread(opportunity);
                    }}
                  />
                ) : null}
                {view === "settings" && activeSettingsSection === "rules" ? (
                  <GlobalRulesScreen
                    rules={state.globalRules}
                    history={state.history}
                    linkUsage={state.linkUsage}
                    ruleTestText={ruleTestText}
                    onRuleTestText={setRuleTestText}
                    onCreate={() =>
                      commit((current) => ({
                        ...current,
                        globalRules: [
                          ...current.globalRules,
                          createBlankRule(current.globalRules.length + 1),
                        ],
                      }))
                    }
                    onUpdate={updateRule}
                    onDelete={(id) =>
                      commit((current) => ({
                        ...current,
                        globalRules: removeById(current.globalRules, id),
                      }))
                    }
                  />
                ) : null}
                {view === "settings" && activeSettingsSection === "history" ? (
                  <HistoryScreen
                    history={selectedCampaignHistory}
                    campaign={selectedCampaign}
                    onDelete={(id) =>
                      commit((current) => ({
                        ...current,
                        history: removeById(current.history, id),
                      }))
                    }
                    onClearCampaign={() =>
                      selectedCampaign &&
                      commit((current) => ({
                        ...current,
                        history: current.history.filter((item) => item.campaignId !== selectedCampaign.id),
                      }))
                    }
                  />
                ) : null}
                {view === "settings" && activeSettingsSection !== "rules" && activeSettingsSection !== "history" ? (
                  <SettingsScreen
                    settings={state.settings}
                    activeSection={activeSettingsSection}
                    searchProviderOptions={searchProviderOptions}
                    codexModels={availableCodexModels}
                    openCodeModels={availableOpenCodeModels}
                    openCodeStatus={openCodeModelStatus}
                    ollamaModels={availableOllamaModels}
                    ollamaStatus={ollamaModelStatus}
                    providerTestStatus={providerTestStatus}
                    onUpdate={updateSettings}
                    onTestLLM={testLLMProvider}
                    onTestSearch={testSearchProvider}
                    exportJson={JSON.stringify(state, null, 2)}
                    importText={importText}
                    onImportText={setImportText}
                    onImport={async () => {
                      const imported = await storage.importState(importText);
                      setState(sanitizeAppState(imported, availableCodexModels));
                      setImportText("");
                    }}
                  />
                ) : null}
              </>
            )}
          </main>
        </SidebarInset>
      </div>
    </SidebarProvider>
  );
}

function AgentTracePanel({ trace, isRunning }: { trace: SearchTraceItem[]; isRunning: boolean }) {
  const [copiedLogs, setCopiedLogs] = useState(false);
  if (!trace.length && !isRunning) return null;
  const elapsedMs = trace.at(-1)?.elapsedMs || 0;
  const groups = defaultSearchSteps
    .map((step) => {
      const items = trace.filter((item) => item.stage === step.stage);
      const latest = items.at(-1);
      return {
        stage: step.stage,
        label: step.label,
        status: latest?.status || step.status,
        detail: latest?.detail || step.detail,
        items,
      };
    })
    .filter((group) => group.items.length);

  async function copyPipelineLogs(event: MouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    event.stopPropagation();
    await copyTextWithFallback(formatPipelineLogs(trace, isRunning));
    setCopiedLogs(true);
    window.setTimeout(() => setCopiedLogs(false), 1600);
  }

  return (
    <details className="mb-3 border-y border-border/70 py-2" open={isRunning || Boolean(trace.length)}>
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 py-1 text-xs text-muted-foreground [&::-webkit-details-marker]:hidden">
        <span className="flex items-center gap-2">
          {isRunning ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
          Worked for {formatElapsed(elapsedMs)}
          <ChevronDown className="h-3.5 w-3.5" />
        </span>
        <span className="flex shrink-0 items-center gap-2">
          {trace.length} events
          <button
            type="button"
            aria-label="Copy pipeline logs"
            title={copiedLogs ? "Pipeline logs copied" : "Copy pipeline logs"}
            onClick={copyPipelineLogs}
            className="inline-flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground transition hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {copiedLogs ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Clipboard className="h-3.5 w-3.5" />}
          </button>
        </span>
      </summary>
      <div className="mt-2 max-h-80 overflow-y-auto pr-1 text-xs">
        {groups.length ? (
          <div className="divide-y divide-border/60">
            {groups.map((group) => (
              <details
                key={group.stage}
                className="group py-2"
                open={group.status === "running" || group.status === "warning" ? true : undefined}
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
                  <span className="flex min-w-0 items-center gap-2">
                    <ProgressStatusIcon status={group.status} />
                    <span className="font-medium text-foreground">{traceStageLabel(group.stage)}</span>
                    {group.detail ? <span className="truncate text-muted-foreground">{group.detail}</span> : null}
                  </span>
                  <span className="flex shrink-0 items-center gap-2 text-muted-foreground">
                    {group.items.length} step{group.items.length === 1 ? "" : "s"}
                    <ChevronDown className="h-3.5 w-3.5 transition group-open:rotate-180" />
                  </span>
                </summary>
                <div className="mt-2 space-y-2 border-l border-border/70 pl-5">
                  {group.items.map((item) => (
                    <div key={item.id} className="min-w-0">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-start gap-2">
                          <ProgressStatusIcon status={item.status} />
                          <div className="min-w-0">
                            <div className="truncate font-medium text-foreground">{item.title}</div>
                            {item.detail ? <div className="mt-0.5 text-muted-foreground">{item.detail}</div> : null}
                          </div>
                        </div>
                        <div className="shrink-0 text-muted-foreground">{formatElapsed(item.elapsedMs)}</div>
                      </div>
                      <TraceDetails item={item} />
                    </div>
                  ))}
                </div>
              </details>
            ))}
          </div>
        ) : (
          <div className="py-2 text-muted-foreground">Waiting for the first pipeline event...</div>
        )}
      </div>
    </details>
  );
}

function TraceDetails({ item }: { item: SearchTraceItem }) {
  const [open, setOpen] = useState(false);
  if (item.input === undefined && item.output === undefined && item.meta === undefined) return null;

  return (
    <details className="mt-1 pl-5" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="cursor-pointer select-none text-muted-foreground">Details</summary>
      {open ? (
        <div className="mt-2 grid gap-2">
          {item.input !== undefined ? <TraceBlock label="Sent" value={item.input} /> : null}
          {item.output !== undefined ? <TraceBlock label="Received" value={item.output} /> : null}
          {item.meta !== undefined ? <TraceBlock label="Meta" value={item.meta} /> : null}
        </div>
      ) : null}
    </details>
  );
}

function TraceBlock({ label, value }: { label: string; value: unknown }) {
  return (
    <div>
      <div className="mb-1 font-medium text-foreground">{label}</div>
      <pre className="max-h-40 overflow-auto whitespace-pre-wrap border-l border-border/70 pl-2 font-mono text-[11px] leading-5 text-muted-foreground">
        {formatTraceValue(value)}
      </pre>
    </div>
  );
}

type InboxWorkspaceProps = {
  campaign?: Campaign;
  latestRun?: SearchRun;
  opportunityScope: "campaign" | "run" | "new";
  searchRunCount: number;
  opportunities: Opportunity[];
  totalOpportunityCount: number;
  sourceOptions: string[];
  sourceFilter: string;
  riskFilter: ResultRiskFilter;
  statusFilter: ResultStatusFilter;
  hideWeakResults: boolean;
  resultSort: ResultSort;
  onSourceFilter: (value: string) => void;
  onRiskFilter: (value: ResultRiskFilter) => void;
  onStatusFilter: (value: ResultStatusFilter) => void;
  onHideWeakResults: (value: boolean) => void;
  onResultSort: (value: ResultSort) => void;
  selectedOpportunity?: Opportunity;
  selectedSnapshot?: { content: string };
  selectedDraft?: Draft;
  urlSeen: boolean;
  duplicateWording: boolean;
  linkUsedToday: boolean;
  prompt: string;
  composerFocusNonce: number;
  submittedPrompt: string;
  setPrompt: (value: string) => void;
  isRunning: boolean;
  isAnotherSearchRunning: boolean;
  runStatus: string;
  searchIssue: string;
  searchSteps: SearchProgressStep[];
  searchTrace: SearchTraceItem[];
  draftingOpportunityCounts: Record<string, number>;
  draftErrors: Record<string, string>;
  settings: AppSettings;
  codexModels: string[];
  openCodeModels: string[];
  openCodeStatus: string;
  ollamaModels: string[];
  ollamaStatus: string;
  onUpdateSettings: (settings: Partial<AppSettings>) => void;
  onUpdateCampaign: (campaign: Campaign) => void;
  onSubmit: (event: FormEvent) => void;
  onRetrySearch: () => void;
  onBroadenSearch: () => void;
  onReview: (opportunity: Opportunity) => void;
  onNoLink: (opportunity: Opportunity) => void;
  onDraftMode: (opportunity: Opportunity, mode: DraftMode) => void;
  onSkip: (opportunity: Opportunity) => void;
  onArchive: (opportunity: Opportunity) => void;
  onOpen: (opportunity: Opportunity) => void;
  openLabel: string;
  onCopyUrl: (opportunity: Opportunity) => void;
  onCopyDraft: (draft: Draft) => void;
  onCopyPayload: (opportunity: Opportunity, mode: DraftMode) => void | Promise<void>;
  onPrepareReply: (opportunity: Opportunity) => void;
  onApproveDraft: (draft: Draft) => void;
  onUpdateDraft: (draft: Draft, draftText: string) => void;
  onManualPosted: (draft: Draft) => void;
  onCloseDetail: () => void;
  sidebarCollapsed: boolean;
  onToggleSidebar: () => void;
  onSelect: (opportunity: Opportunity) => void;
};
function InboxWorkspace({
  campaign,
  latestRun,
  opportunityScope,
  searchRunCount,
  opportunities,
  totalOpportunityCount,
  sourceOptions,
  sourceFilter,
  riskFilter,
  statusFilter,
  hideWeakResults,
  resultSort,
  onSourceFilter,
  onRiskFilter,
  onStatusFilter,
  onHideWeakResults,
  onResultSort,
  selectedOpportunity,
  selectedSnapshot,
  selectedDraft,
  urlSeen,
  duplicateWording,
  linkUsedToday,
  prompt,
  composerFocusNonce,
  submittedPrompt,
  setPrompt,
  isRunning,
  isAnotherSearchRunning,
  runStatus,
  searchIssue,
  searchTrace,
  draftingOpportunityCounts,
  draftErrors,
  settings,
  codexModels,
  openCodeModels,
  openCodeStatus,
  ollamaModels,
  ollamaStatus,
  onUpdateSettings,
  onUpdateCampaign,
  onSubmit,
  onRetrySearch,
  onBroadenSearch,
  onReview,
  onNoLink,
  onDraftMode,
  onSkip,
  onArchive,
  onOpen,
  openLabel,
  onCopyUrl,
  onCopyDraft,
  onCopyPayload,
  onPrepareReply,
  onApproveDraft,
  onUpdateDraft,
  onManualPosted,
  onCloseDetail,
  sidebarCollapsed,
  onToggleSidebar,
  onSelect,
}: InboxWorkspaceProps) {
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const inboxGridRef = useRef<HTMLDivElement>(null);
  const [rightPaneWidth, setRightPaneWidth] = useState(640);
  const countsTooltipHandle = useMemo(() => createTooltipHandle(), []);
  const countsTooltipTriggerId = "opportunity-counts-tooltip-trigger";
  const scopeLabel =
    opportunityScope === "new" ? "New search" : opportunityScope === "campaign" ? "Campaign inbox" : "Search run";
  const scopeDescription =
    opportunityScope === "new"
      ? "No previous results are shown here. Run this search to fill this view."
      : opportunityScope === "campaign"
      ? `${totalOpportunityCount} unique saved opportunit${totalOpportunityCount === 1 ? "y" : "ies"} across ${searchRunCount} run${
          searchRunCount === 1 ? "" : "s"
        }`
      : latestRun?.originalPrompt || "Selected search run";
  const activeStatus = isRunning
    ? runStatus
    : isAnotherSearchRunning
      ? "Another search is running"
      : searchIssue || scopeDescription;

  function beginInboxResize(event: PointerEvent<HTMLDivElement>) {
    event.preventDefault();
    const grid = inboxGridRef.current;
    if (!grid) return;

    const move = (moveEvent: globalThis.PointerEvent) => {
      const rect = grid.getBoundingClientRect();
      const nextWidth = rect.right - moveEvent.clientX;
      const maxWidth = Math.max(420, rect.width - 320);
      setRightPaneWidth(Math.min(Math.max(nextWidth, 420), maxWidth));
    };

    const stop = () => {
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
    };

    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
  }

  useEffect(() => {
    if (!composerFocusNonce) return;
    composerRef.current?.focus();
  }, [composerFocusNonce]);

  function openCountsTooltip() {
    countsTooltipHandle.open(countsTooltipTriggerId);
  }

  function openCountsTooltipAfterPress() {
    window.setTimeout(openCountsTooltip, 0);
  }

  function closeCountsTooltip() {
    countsTooltipHandle.close();
  }

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-white">
      <SiteHeader
        title={campaign ? campaign.name : "Outreach Workbench"}
        description={scopeLabel}
        crumbIcon={
          campaign ? (
            <CampaignIconAvatar campaign={campaign} size="sm" className="h-5 w-5 rounded-sm" />
          ) : undefined
        }
        action={
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" onClick={onCloseDetail}>
              Research
            </Button>
            {campaign?.enabled ? <Badge tone="success">Active</Badge> : <Badge tone="warning">Disabled</Badge>}
          </div>
        }
        sidebarCollapsed={sidebarCollapsed}
        onToggleSidebar={onToggleSidebar}
      />

      <div
        ref={inboxGridRef}
        className="grid min-h-0 flex-1 overflow-hidden"
        style={{ gridTemplateColumns: `minmax(320px, 1fr) 1px minmax(420px, ${rightPaneWidth}px)` }}
      >
        <section className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-bl-xl bg-white">
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <div className="shrink-0 border-b bg-white px-4 py-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-3">
                  <ResultsFilterMenu
                    sourceOptions={sourceOptions}
                    sourceFilter={sourceFilter}
                    riskFilter={riskFilter}
                    statusFilter={statusFilter}
                    hideWeakResults={hideWeakResults}
                    onSourceFilter={onSourceFilter}
                    onRiskFilter={onRiskFilter}
                    onStatusFilter={onStatusFilter}
                    onHideWeakResults={onHideWeakResults}
                  />
                  <span
                    className="inline-flex min-w-0"
                    onFocusCapture={openCountsTooltip}
                    onBlurCapture={closeCountsTooltip}
                    onClick={openCountsTooltipAfterPress}
                    onPointerDownCapture={openCountsTooltipAfterPress}
                    onMouseEnter={openCountsTooltip}
                    onMouseLeave={closeCountsTooltip}
                  >
                    <TooltipProvider delay={250}>
                      <Tooltip handle={countsTooltipHandle}>
                        <TooltipTrigger
                          handle={countsTooltipHandle}
                          id={countsTooltipTriggerId}
                          type="button"
                          className="flex h-auto min-w-0 items-center gap-2 truncate rounded-sm border-0 bg-transparent p-0 text-left text-xs text-muted-foreground shadow-none hover:text-foreground"
                        >
                          <span className="truncate">{opportunities.length} visible</span>
                          <span className="h-1 w-1 shrink-0 rounded-full bg-muted-foreground/40" />
                          <span className="truncate">{totalOpportunityCount} total</span>
                        </TooltipTrigger>
                        <TooltipContent side="bottom" align="start">
                          Visible opportunities after filters. Total is the saved pool for this view.
                        </TooltipContent>
                      </Tooltip>
                    </TooltipProvider>
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <ResultsSortMenu resultSort={resultSort} onResultSort={onResultSort} />
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    aria-label="Check latest opportunities"
                    title="Check latest using the latest search prompt. Adds only new unseen thread URLs."
                    disabled={isRunning || isAnotherSearchRunning || !latestRun?.originalPrompt}
                    onClick={onRetrySearch}
                  >
                    <RefreshCcw className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </div>

            <div className="scrollbar-soft min-h-0 flex-1 overflow-y-auto">
              {opportunities.length === 0 ? (
                <div className="grid h-full place-items-center px-6 text-center">
                  <div className="max-w-sm">
                    <div className="text-sm font-medium">No opportunities in this view</div>
                    <p className="mt-2 text-sm leading-6 text-muted-foreground">
                      Run the campaign, paste a thread URL, or adjust filters to show saved discussions.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="divide-y">
                  {opportunities.map((opportunity) => {
                    const isOpportunityDrafting = Boolean(draftingOpportunityCounts[opportunity.id]);
                    const draftError = draftErrors[opportunity.id];

                    return (
                    <div
                      key={opportunity.id}
                      role="button"
                      tabIndex={0}
                      onClick={(event) => selectOpportunityFromRow(event, opportunity, onSelect)}
                      onKeyDown={(event) => selectOpportunityFromKeyboard(event, opportunity, onSelect)}
                      className={cn(
                        "grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto] gap-4 px-4 py-3 text-left text-sm transition hover:bg-muted/45",
                        selectedOpportunity?.id === opportunity.id && "bg-accent/50",
                      )}
                    >
                      <span className="min-w-0">
                        <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                          <SourceIcon source={opportunity.source} />
                          <span className="min-w-0 truncate font-medium">{opportunity.title}</span>
                          <DotMetric label={opportunity.riskLabel} dotClassName={riskDotClass(opportunity.riskLabel)} />
                          {opportunity.status !== "new" ? (
                            <DotMetric label={statusLabel(opportunity.status)} dotClassName={statusDotClass(opportunity.status)} />
                          ) : null}
                          {isOpportunityDrafting ? <DraftingBadge /> : null}
                          {draftError ? <DraftErrorBadge message={draftError} /> : null}
                        </span>
                        <span className="mt-1 block line-clamp-2 text-xs leading-5 text-muted-foreground">
                          {opportunity.summary}
                        </span>
                        {draftError ? (
                          <span className="mt-2 block line-clamp-2 text-xs leading-5 text-red-700">
                            {draftError}
                          </span>
                        ) : null}
                        <span className="mt-2 flex min-w-0 flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          <span className="truncate">{opportunity.community}</span>
                          <span className="h-1 w-1 rounded-full bg-muted-foreground/40" />
                          <span>{opportunity.ageLabel}</span>
                          <span className="h-1 w-1 rounded-full bg-muted-foreground/40" />
                          <span>{opportunity.activityLabel}</span>
                          <span className="h-1 w-1 rounded-full bg-muted-foreground/40" />
                          <span className="truncate">{opportunity.matchReason}</span>
                        </span>
                        <span className="mt-3 flex flex-wrap items-center gap-1.5">
                          <Button
                            size="icon"
                            variant="ghost"
                            title={isOpportunityDrafting ? "Drafting reply" : "Review"}
                            aria-label={isOpportunityDrafting ? "Drafting reply" : "Review"}
                            disabled={isOpportunityDrafting}
                            onClick={() => onReview(opportunity)}
                          >
                            {isOpportunityDrafting ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <MessageSquareText className="h-4 w-4" />
                            )}
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            title={isOpportunityDrafting ? "Drafting reply" : "No-link reply"}
                            aria-label={isOpportunityDrafting ? "Drafting reply" : "No-link reply"}
                            disabled={isOpportunityDrafting}
                            onClick={() => onNoLink(opportunity)}
                          >
                            {isOpportunityDrafting ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Link2Off className="h-4 w-4" />
                            )}
                          </Button>
                          <Button size="icon" variant="ghost" title="Open URL" aria-label="Open URL" onClick={() => onOpen(opportunity)}>
                            <ExternalLink className="h-4 w-4" />
                          </Button>
                          <Button size="icon" variant="ghost" title="Archive" aria-label="Archive" onClick={() => onArchive(opportunity)}>
                            <Archive className="h-4 w-4" />
                          </Button>
                          <Button size="icon" variant="ghost" title="Copy URL" aria-label="Copy URL" onClick={() => onCopyUrl(opportunity)}>
                            <Clipboard className="h-4 w-4" />
                          </Button>
                        </span>
                      </span>
                      <span className="flex shrink-0 flex-col items-end text-right">
                        <span>
                          <span className="block text-xs text-muted-foreground">{opportunity.ageLabel}</span>
                          <span className="block text-lg font-semibold tabular-nums">{opportunity.fitScore}</span>
                          <span className="block text-xs text-muted-foreground">{scoreLabel(opportunity.fitScore)}</span>
                        </span>
                        <Button
                          size="icon"
                          variant="ghost"
                          title="Skip"
                          aria-label="Skip"
                          className="mt-auto"
                          onClick={() => onSkip(opportunity)}
                        >
                          <SkipForward className="h-4 w-4" />
                        </Button>
                      </span>
                    </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

        </section>

        <div
          role="separator"
          aria-orientation="vertical"
          title="Resize columns"
          className="relative z-10 cursor-col-resize bg-border/80 transition-colors hover:bg-ring"
          onPointerDown={beginInboxResize}
        />

        <aside className="scrollbar-soft min-h-0 overflow-y-auto bg-white/65">
          {selectedOpportunity ? (
            <ThreadDetail
              opportunity={selectedOpportunity}
              content={selectedSnapshot?.content}
              draft={selectedDraft}
              isDrafting={Boolean(draftingOpportunityCounts[selectedOpportunity.id])}
              draftError={draftErrors[selectedOpportunity.id]}
              urlSeen={urlSeen}
              duplicateWording={duplicateWording}
              linkUsedToday={linkUsedToday}
              onDraftMode={(mode) => onDraftMode(selectedOpportunity, mode)}
              onApprove={() => selectedDraft && onApproveDraft(selectedDraft)}
              onUpdateDraft={(draftText) => selectedDraft && onUpdateDraft(selectedDraft, draftText)}
              onManualPosted={() => selectedDraft && onManualPosted(selectedDraft)}
              onCopyUrl={() => onCopyUrl(selectedOpportunity)}
              onCopy={() => selectedDraft && onCopyDraft(selectedDraft)}
              onCopyPayload={(mode) => onCopyPayload(selectedOpportunity, mode)}
              onPrepareReply={() => onPrepareReply(selectedOpportunity)}
              onOpen={() => onOpen(selectedOpportunity)}
              onClose={onCloseDetail}
              openLabel={openLabel === "Copy URL" ? "Copy thread URL" : "Open in browser"}
            />
          ) : (
            <form onSubmit={onSubmit} className="flex min-h-full items-center justify-center p-5">
              <div className="w-full max-w-[760px]">
                <div className="mb-3 text-xs leading-5 text-muted-foreground">{activeStatus}</div>
                {searchIssue || isRunning || searchTrace.length ? (
                  <div className="mb-3">
                    {searchIssue ? (
                      <div className="mb-2 flex items-start gap-2 border-l border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span className="leading-5">{searchIssue}</span>
                      </div>
                    ) : null}
                    <AgentTracePanel trace={searchTrace} isRunning={isRunning} />
                  </div>
                ) : null}
                <div className="mb-3 flex justify-end">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={isRunning || isAnotherSearchRunning || !latestRun?.originalPrompt}
                    onClick={onBroadenSearch}
                  >
                    <Search className="h-4 w-4" />
                    Find related
                  </Button>
                </div>
                <div className="rounded-2xl bg-card shadow-shell ring-1 ring-border/80">
                  <Textarea
                    ref={composerRef}
                    value={prompt}
                    onChange={(event) => setPrompt(event.target.value)}
                    placeholder='Optional: narrow this campaign, or paste a Reddit/HN/SO URL. Example: "nursing salary uk"'
                    className="max-h-40 min-h-14 border-0 bg-transparent px-4 py-3 shadow-none focus-visible:ring-0"
                  />
                  <div className="flex items-center justify-between gap-2 px-2 pb-2">
                    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                      <ComposerProviderMenu
                        settings={settings}
                        codexModels={codexModels}
                        openCodeModels={openCodeModels}
                        openCodeStatus={openCodeStatus}
                        ollamaModels={ollamaModels}
                        ollamaStatus={ollamaStatus}
                        onUpdateSettings={onUpdateSettings}
                      />
                      <ComposerSourceMenu campaign={campaign} onUpdateCampaign={onUpdateCampaign} />
                      <ComposerSearchOptionsMenu settings={settings} onUpdateSettings={onUpdateSettings} />
                    </div>

                    <Button
                      type="submit"
                      disabled={isRunning || isAnotherSearchRunning || !campaign?.enabled}
                      className="h-9 shrink-0 rounded-full px-3"
                      title={
                        isAnotherSearchRunning
                          ? "Wait for the current search to finish"
                          : prompt.trim()
                            ? "Search this prompt"
                            : "Check latest for this campaign"
                      }
                    >
                      {isRunning ? <Loader2 className="h-4 w-4 animate-spin" /> : <SendHorizontal className="h-4 w-4" />}
                      <span>
                        {isRunning
                          ? "Searching"
                          : isAnotherSearchRunning
                            ? "Wait"
                            : prompt.trim()
                              ? "Run prompt"
                              : "Check latest"}
                      </span>
                    </Button>
                  </div>
                </div>
              </div>
            </form>
          )}
        </aside>
      </div>
    </div>
  );
}

function ThreadDetail({
  opportunity,
  content,
  draft,
  isDrafting,
  draftError,
  urlSeen,
  duplicateWording,
  linkUsedToday,
  onDraftMode,
  onApprove,
  onUpdateDraft,
  onManualPosted,
  onCopyUrl,
  onCopy,
  onCopyPayload,
  onPrepareReply,
  onOpen,
  onClose,
  openLabel,
}: {
  opportunity: Opportunity;
  content?: string;
  draft?: Draft;
  isDrafting: boolean;
  draftError?: string;
  urlSeen: boolean;
  duplicateWording: boolean;
  linkUsedToday: boolean;
  onDraftMode: (mode: DraftMode) => void;
  onApprove: () => void;
  onUpdateDraft: (draftText: string) => void;
  onManualPosted: () => void;
  onCopyUrl: () => void;
  onCopy: () => void;
  onCopyPayload: (mode: DraftMode) => void | Promise<void>;
  onPrepareReply: () => void;
  onOpen: () => void;
  onClose: () => void;
  openLabel: string;
}) {
  const threadAlerts = [
    urlSeen ? "URL already appears in history" : "",
    duplicateWording ? "Draft wording looks similar to previous wording" : "",
    linkUsedToday ? "A campaign link has already been used today" : "",
    opportunity.riskLabel === "high" ? "High risk thread: use manual review or no-link reply" : "",
  ].filter(Boolean);
  const [selectedDraftMode, setSelectedDraftMode] = useState<DraftMode>("helpful");
  const [payloadCopied, setPayloadCopied] = useState(false);
  const selectedDraftOption = draftModeOptions.find((option) => option.mode === selectedDraftMode) || draftModeOptions[0];
  const canCopyPayload = selectedDraftMode === "helpful" || Boolean(draft?.draftText);

  useEffect(() => {
    setSelectedDraftMode("helpful");
    setPayloadCopied(false);
  }, [opportunity.id]);

  async function copySelectedPayload() {
    if (!canCopyPayload) return;
    await onCopyPayload(selectedDraftMode);
    setPayloadCopied(true);
    window.setTimeout(() => setPayloadCopied(false), 1600);
  }

  return (
    <div className="p-5">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-semibold leading-6">{opportunity.title}</h2>
          <p className="mt-1 break-all text-xs text-muted-foreground">{opportunity.url}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={onOpen}>
              <ExternalLink className="h-4 w-4" />
              Open thread URL
            </Button>
            <Button variant="outline" size="sm" onClick={onCopyUrl}>
              <Clipboard className="h-4 w-4" />
              Copy URL
            </Button>
            <Button size="sm" onClick={onPrepareReply}>
              <ExternalLink className="h-4 w-4" />
              Prepare manual reply
            </Button>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone={riskTone(opportunity.riskLabel)}>{opportunity.riskLabel}</Badge>
          <Button variant="ghost" size="icon" title="Hide thread detail" onClick={onClose}>
            <X className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-2">
        <MetricPill label="Source" value={opportunity.source} />
        <MetricPill label="Community" value={opportunity.community} />
        <MetricPill label="Fit" value={opportunity.fitScore} />
        <MetricPill label="Activity" value={opportunity.activityLabel} />
      </div>

      {threadAlerts.length ? (
        <div className="mb-4 grid gap-2">
          {threadAlerts.map((alert) => (
            <div
              key={alert}
              className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
            >
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span className="leading-5">{alert}</span>
            </div>
          ))}
        </div>
      ) : null}

      <div className="grid gap-4 text-sm">
        <div>
          <div className="mb-1 font-medium">Summary</div>
          <p className="leading-6 text-muted-foreground">{opportunity.summary}</p>
        </div>
        <div>
          <div className="mb-1 font-medium">Match reason</div>
          <p className="leading-6 text-muted-foreground">{opportunity.matchReason}</p>
        </div>
        <div>
          <div className="mb-1 font-medium">Suggested action</div>
          <p className="leading-6 text-muted-foreground">{opportunity.suggestedAction}</p>
        </div>
        {content ? (
          <div>
            <div className="mb-1 font-medium">Thread snapshot</div>
            <p className="rounded-md border bg-muted/40 p-3 text-sm leading-6 text-muted-foreground">{content}</p>
          </div>
        ) : null}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <div className="flex items-center gap-2 font-medium">
              Draft reply
              {isDrafting ? <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" /> : null}
            </div>
            <Badge tone={draftError ? "destructive" : isDrafting ? "warning" : draft ? statusTone(draft.status) : "muted"}>
              {draftError ? "draft failed" : isDrafting ? "drafting" : draft?.status || "not drafted"}
            </Badge>
          </div>
          {draftError ? (
            <div className="mb-2 flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span className="leading-5">
                <span className="font-medium">Draft generation failed. </span>
                {draftError}
              </span>
            </div>
          ) : null}
          <div className="rounded-2xl bg-card shadow-shell ring-1 ring-border/80">
            <Textarea
              readOnly={!draft}
              value={
                isDrafting
                  ? "Drafting a reply..."
                  : draft?.draftText || "Choose a reply style, then regenerate a draft."
              }
              onChange={(event) => onUpdateDraft(event.target.value)}
              className="min-h-44 border-0 bg-transparent px-4 py-3 leading-6 shadow-none focus-visible:ring-0"
            />
            <div className="flex items-center justify-between gap-2 px-2 pb-2">
              <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                <ComposerDropdown
                  ariaLabel="Draft reply style"
                  value={selectedDraftMode}
                  options={draftModeOptions.map((option) => option.mode)}
                  icon={<MessageSquareText className="h-4 w-4" />}
                  onChange={setSelectedDraftMode}
                  getLabel={draftModeLabel}
                  disabled={isDrafting}
                  className="h-8 max-w-none text-foreground"
                />
                <span className="hidden min-w-0 max-w-[240px] truncate text-xs text-muted-foreground sm:block">
                  {selectedDraftOption.instruction || "Create a helpful reply"}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={isDrafting || !canCopyPayload}
                  className="h-8 w-8"
                  title={canCopyPayload ? "Copy LLM payload" : "Generate a draft before copying this rewrite payload"}
                  aria-label="Copy LLM payload"
                  onClick={copySelectedPayload}
                >
                  {payloadCopied ? <Check className="h-4 w-4 text-emerald-600" /> : <Bug className="h-4 w-4" />}
                </Button>
                <Button
                  type="button"
                  variant="default"
                  size="icon"
                  disabled={isDrafting}
                  className="h-9 w-9 rounded-full"
                  title={`Regenerate ${selectedDraftOption.label.toLowerCase()} draft`}
                  aria-label={`Regenerate ${selectedDraftOption.label.toLowerCase()} draft`}
                  onClick={() => onDraftMode(selectedDraftMode)}
                >
                  {isDrafting ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCcw className="h-4 w-4" />}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant="outline" onClick={onApprove} disabled={!draft || isDrafting}>
          <Check className="h-4 w-4" />
          Approve draft
        </Button>
        <Button variant="outline" onClick={onCopy} disabled={!draft || isDrafting}>
          <Clipboard className="h-4 w-4" />
          Copy draft
        </Button>
        <Button variant="outline" onClick={onCopyUrl}>
          <Clipboard className="h-4 w-4" />
          Copy URL
        </Button>
        <Button onClick={onPrepareReply}>
          <ExternalLink className="h-4 w-4" />
          Prepare manual reply
        </Button>
        <Button variant="outline" onClick={onManualPosted} disabled={!draft || isDrafting}>
          <Check className="h-4 w-4" />
          Mark manually posted
        </Button>
        <Button variant="outline" onClick={onOpen}>
          <ExternalLink className="h-4 w-4" />
          {openLabel}
        </Button>
      </div>
    </div>
  );
}

function CampaignsScreen({
  campaigns,
  searchRuns,
  selectedCampaignId,
  activeSection,
  searchSourceOptions,
  isCreating,
  isEditing,
  newCampaignStep,
  newCampaignDraft,
  newCampaignName,
  newCampaignDescription,
  newCampaignError,
  assistantBrief,
  assistantStatus,
  isAssistantRunning,
  sourceTargetAssistantSource,
  providerName,
  settings,
  codexModels,
  openCodeModels,
  openCodeStatus,
  ollamaModels,
  ollamaStatus,
  onAssistantBriefChange,
  onFillWithAgent,
  onFillNewCampaignWithAgent,
  onFindSourceTargets,
  onCreate,
  onEdit,
  onSelectCampaign,
  onStartSearch,
  onSelectSearchRun,
  onNewCampaignStep,
  onNewCampaignDraft,
  onNewCampaignName,
  onNewCampaignDescription,
  onSubmitCreate,
  onCancelCreate,
  onUpdateSettings,
  onSectionChange,
  onUpdate,
  onDelete,
}: {
  campaigns: Campaign[];
  searchRuns: SearchRun[];
  selectedCampaignId?: string;
  activeSection: CampaignFormTab;
  searchSourceOptions: Array<{ id: SearchSource; label: string }>;
  isCreating: boolean;
  isEditing: boolean;
  newCampaignStep: CampaignCreateStep;
  newCampaignDraft: Campaign;
  newCampaignName: string;
  newCampaignDescription: string;
  newCampaignError: string;
  assistantBrief: string;
  assistantStatus: string;
  isAssistantRunning: boolean;
  sourceTargetAssistantSource?: SearchSource;
  providerName: string;
  settings: AppSettings;
  codexModels: string[];
  openCodeModels: string[];
  openCodeStatus: string;
  ollamaModels: string[];
  ollamaStatus: string;
  onAssistantBriefChange: (value: string) => void;
  onFillWithAgent: (campaign: Campaign, brief: string) => void;
  onFillNewCampaignWithAgent: (brief: string) => void;
  onFindSourceTargets: (campaign: Campaign, source: SearchSource, extraContext?: string) => void;
  onCreate: () => void;
  onEdit: (campaignId: string) => void;
  onSelectCampaign: (campaignId: string) => void;
  onStartSearch: (campaignId: string) => void;
  onSelectSearchRun: (campaignId: string, runId: string) => void;
  onNewCampaignStep: (step: CampaignCreateStep) => void;
  onNewCampaignDraft: (campaign: Campaign) => void;
  onNewCampaignName: (value: string) => void;
  onNewCampaignDescription: (value: string) => void;
  onSubmitCreate: () => void;
  onCancelCreate: () => void;
  onUpdateSettings: (settings: Partial<AppSettings>) => void;
  onSectionChange: (section: CampaignFormTab) => void;
  onUpdate: (campaign: Campaign) => void;
  onDelete: (id: string) => void;
}) {
  const selected = campaigns.find((campaign) => campaign.id === selectedCampaignId) || campaigns[0];
  const headerTitle = selected?.name || "Campaigns";
  const headerDescription = selected?.description || "Create focused outreach searches with campaign-specific signals and limits.";
  const selectedSources = selected?.enabledSearchSources?.length
    ? selected.enabledSearchSources
    : searchSourceOptions.map((source) => source.id);
  const selectedSourceLabels = searchSourceOptions
    .filter((source) => selectedSources.includes(source.id))
    .map((source) => source.label)
    .join(", ");
  const selectedTargetCount = selected ? sourceTargetLabels(selected).length : 0;
  if (isCreating) {
    return (
      <CampaignCreatePanel
        step={newCampaignStep}
        campaign={newCampaignDraft}
        searchSourceOptions={searchSourceOptions}
        name={newCampaignName}
        description={newCampaignDescription}
        error={newCampaignError}
        brief={assistantBrief}
        status={assistantStatus}
        isAssistantRunning={isAssistantRunning}
        providerName={providerName}
        settings={settings}
        codexModels={codexModels}
        openCodeModels={openCodeModels}
        openCodeStatus={openCodeStatus}
        ollamaModels={ollamaModels}
        ollamaStatus={ollamaStatus}
        onStep={onNewCampaignStep}
        onCampaign={onNewCampaignDraft}
        onName={onNewCampaignName}
        onDescription={onNewCampaignDescription}
        onBrief={onAssistantBriefChange}
        onFillAll={onFillNewCampaignWithAgent}
        onSubmit={onSubmitCreate}
        onCancel={onCancelCreate}
        onUpdateSettings={onUpdateSettings}
      />
    );
  }

  if (!isEditing) {
    return (
      <CampaignListScreen
        campaigns={campaigns}
        searchRuns={searchRuns}
        searchSourceOptions={searchSourceOptions}
        onCreate={onCreate}
        onEdit={onEdit}
        onSelectCampaign={onSelectCampaign}
        onStartSearch={onStartSearch}
        onSelectSearchRun={onSelectSearchRun}
      />
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <SectionHeader
        title={headerTitle}
        description={headerDescription}
        meta={
          selected ? (
            <>
              <span className="font-medium text-foreground">{selected.enabled ? "Active" : "Disabled"}</span>
              <span aria-hidden="true">·</span>
              <span>
                {selectedSources.length} source{selectedSources.length === 1 ? "" : "s"}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {selectedTargetCount} target{selectedTargetCount === 1 ? "" : "s"}
              </span>
              <span aria-hidden="true">·</span>
              <span className="max-w-96 truncate">{selectedSourceLabels}</span>
              <Switch checked={selected.enabled} onCheckedChange={(enabled) => onUpdate({ ...selected, enabled })} label="Enabled" />
            </>
          ) : null
        }
        action={
          <Button onClick={onCreate}>
            <Plus className="h-4 w-4" />
            New campaign
          </Button>
        }
      />
      <div className="min-h-0 flex-1 overflow-y-auto bg-white">
        <div className="min-h-full w-full">
          {selected ? (
            <CampaignForm
              campaign={selected}
              activeSection={activeSection}
              searchSourceOptions={searchSourceOptions}
              assistantBrief={assistantBrief}
              assistantStatus={assistantStatus}
              isAssistantRunning={isAssistantRunning}
              sourceTargetAssistantSource={sourceTargetAssistantSource}
              providerName={providerName}
              onAssistantBriefChange={onAssistantBriefChange}
              onSectionChange={onSectionChange}
              onFillWithAgent={onFillWithAgent}
              onFindSourceTargets={onFindSourceTargets}
              onUpdate={onUpdate}
              onDelete={onDelete}
            />
          ) : (
            <div className="text-sm text-muted-foreground">Create a campaign to begin.</div>
          )}
        </div>
      </div>
    </div>
  );
}

function CampaignListScreen({
  campaigns,
  searchRuns,
  searchSourceOptions,
  onCreate,
  onEdit,
  onSelectCampaign,
  onStartSearch,
  onSelectSearchRun,
}: {
  campaigns: Campaign[];
  searchRuns: SearchRun[];
  searchSourceOptions: Array<{ id: SearchSource; label: string }>;
  onCreate: () => void;
  onEdit: (campaignId: string) => void;
  onSelectCampaign: (campaignId: string) => void;
  onStartSearch: (campaignId: string) => void;
  onSelectSearchRun: (campaignId: string, runId: string) => void;
}) {
  const activeCount = campaigns.filter((campaign) => campaign.enabled).length;
  const runsByCampaign = useMemo(() => {
    const grouped = new Map<string, SearchRun[]>();
    searchRuns.forEach((run) => {
      const runs = grouped.get(run.campaignId) || [];
      runs.push(run);
      grouped.set(run.campaignId, runs);
    });
    for (const runs of grouped.values()) {
      runs.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
    return grouped;
  }, [searchRuns]);

  return (
    <div className="flex h-full min-h-0 flex-col bg-white">
      <SectionHeader
        title="Campaigns"
        description="Browse and manage campaign setup, sources, filters, and reply style."
        meta={
          <>
            <span>{campaigns.length} campaign{campaigns.length === 1 ? "" : "s"}</span>
            <span aria-hidden="true">·</span>
            <span>{activeCount} active</span>
            <span aria-hidden="true">·</span>
            <span>{searchRuns.length} search{searchRuns.length === 1 ? "" : "es"}</span>
          </>
        }
        action={
          <Button onClick={onCreate}>
            <Plus className="h-4 w-4" />
            New campaign
          </Button>
        }
      />
      <main className="scrollbar-soft min-h-0 flex-1 overflow-y-auto px-5 py-8">
        <div className="mx-auto grid w-full min-w-0 max-w-[900px] gap-7">
          <section className="space-y-4">
            <h2 className="text-sm font-semibold">All campaigns</h2>
            <div className="overflow-hidden rounded-md bg-card">
              {campaigns.length ? (
                <div className="grid gap-4 p-4">
                {campaigns.map((campaign) => {
                const enabledSources = campaign.enabledSearchSources?.length
                  ? campaign.enabledSearchSources
                  : searchSourceOptions.map((source) => source.id);
                const sourceLabels = searchSourceOptions
                  .filter((source) => enabledSources.includes(source.id))
                  .map((source) => source.label)
                  .join(", ");
                const targetCount = sourceTargetLabels(campaign).length;
                const campaignRuns = runsByCampaign.get(campaign.id) || [];
                const runCount = campaignRuns.length;

                return (
                  <div key={campaign.id} className="min-w-0 overflow-hidden rounded-md border bg-card">
                    <div className="grid min-h-16 min-w-0 gap-4 px-4 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-8">
                      <button
                      type="button"
                      className="flex min-w-0 max-w-full items-start gap-3 overflow-hidden rounded-md text-left outline-none transition hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                      onClick={() => onSelectCampaign(campaign.id)}
                    >
                      <CampaignIconAvatar campaign={campaign} size="md" />
                      <span className="grid min-w-0 flex-1 gap-1 overflow-hidden">
                        <span className="flex min-w-0 max-w-full items-center gap-2 overflow-hidden">
                          <span className="min-w-0 truncate text-sm font-semibold">{campaign.name}</span>
                          <Badge tone={campaign.enabled ? "success" : "muted"} className="shrink-0">
                            {campaign.enabled ? "Active" : "Off"}
                          </Badge>
                        </span>
                        <span className="line-clamp-2 max-w-full break-words text-sm leading-5 text-muted-foreground [overflow-wrap:anywhere]">
                          {campaign.description || "No description yet."}
                        </span>
                        <span className="flex min-w-0 max-w-full flex-wrap gap-x-2 gap-y-1 overflow-hidden text-xs text-muted-foreground">
                          <span>
                            {enabledSources.length} source{enabledSources.length === 1 ? "" : "s"}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {targetCount} target{targetCount === 1 ? "" : "s"}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {runCount} search{runCount === 1 ? "" : "es"}
                          </span>
                          {sourceLabels ? (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="min-w-0 max-w-full truncate sm:max-w-80">{sourceLabels}</span>
                            </>
                          ) : null}
                        </span>
                      </span>
                    </button>
                      <div className="flex w-full min-w-0 shrink-0 items-center justify-start gap-2 sm:w-auto sm:justify-end">
                      <Button type="button" variant="outline" size="sm" onClick={() => onStartSearch(campaign.id)}>
                        <Search className="h-4 w-4" />
                        Search
                      </Button>
                      <Button type="button" variant="outline" size="sm" onClick={() => onEdit(campaign.id)}>
                        <Pencil className="h-4 w-4" />
                        Edit
                      </Button>
                      </div>
                    </div>
                    {campaignRuns.length ? (
                      <div className="mx-4 mb-4 min-w-0 overflow-hidden rounded-md border bg-muted/20 sm:ml-16">
                        {campaignRuns.map((run, index) => (
                          <button
                            key={run.id}
                            type="button"
                            title={searchRunLabel(run)}
                            className="grid min-h-10 w-full min-w-0 grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-2 border-b px-4 py-3 text-left text-sm transition last:border-b-0 hover:bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            onClick={() => onSelectSearchRun(campaign.id, run.id)}
                          >
                            <Search className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                            <span className="min-w-0 flex-1 truncate">
                              <span className="font-medium text-foreground">{index === 0 ? "Latest: " : ""}</span>
                              {run.originalPrompt || "Campaign search"}
                            </span>
                            <span className="shrink-0 whitespace-nowrap text-xs text-muted-foreground">
                              {run.resultCount} result{run.resultCount === 1 ? "" : "s"}
                            </span>
                            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                );
              })}
                </div>
              ) : (
                <SettingsRow title="No campaigns yet" description="Create your first campaign to define sources, filters, and reply style.">
                  <Button onClick={onCreate}>
                    <Plus className="h-4 w-4" />
                    New campaign
                  </Button>
                </SettingsRow>
              )}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}

function CampaignCreatePanel({
  step,
  campaign,
  searchSourceOptions,
  name,
  description,
  error,
  brief,
  status,
  isAssistantRunning,
  providerName,
  settings,
  codexModels,
  openCodeModels,
  openCodeStatus,
  ollamaModels,
  ollamaStatus,
  onStep,
  onCampaign,
  onName,
  onDescription,
  onBrief,
  onFillAll,
  onSubmit,
  onCancel,
  onUpdateSettings,
}: {
  step: CampaignCreateStep;
  campaign: Campaign;
  searchSourceOptions: Array<{ id: SearchSource; label: string }>;
  name: string;
  description: string;
  error: string;
  brief: string;
  status: string;
  isAssistantRunning: boolean;
  providerName: string;
  settings: AppSettings;
  codexModels: string[];
  openCodeModels: string[];
  openCodeStatus: string;
  ollamaModels: string[];
  ollamaStatus: string;
  onStep: (step: CampaignCreateStep) => void;
  onCampaign: (campaign: Campaign) => void;
  onName: (value: string) => void;
  onDescription: (value: string) => void;
  onBrief: (value: string) => void;
  onFillAll: (brief: string) => void;
  onSubmit: () => void;
  onCancel: () => void;
  onUpdateSettings: (settings: Partial<AppSettings>) => void;
}) {
  const stepIndex = Math.max(campaignCreateSteps.findIndex((item) => item.id === step), 0);
  const patch = (changes: Partial<Campaign>) => onCampaign({ ...campaign, ...changes });
  const goNext = () => onStep(campaignCreateSteps[Math.min(stepIndex + 1, campaignCreateSteps.length - 1)].id);
  const goBack = () => onStep(campaignCreateSteps[Math.max(stepIndex - 1, 0)].id);
  const stepDescription =
    step === "brief"
      ? "Start from a short brief or let the assistant fill the setup."
      : step === "basics"
        ? "Name the campaign and define who it is for."
        : step === "search"
          ? "Choose where this campaign searches and how fresh threads should be."
          : step === "filters"
            ? "Tune the fit signals, exclusions, and link rules."
            : "Set the reply tone and manual outreach limits.";
  const action = (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <Button type="button" variant="outline" onClick={onCancel}>
        Cancel
      </Button>
      {stepIndex > 0 ? (
        <Button type="button" variant="outline" onClick={goBack}>
          Back
        </Button>
      ) : null}
      {step !== "reply" ? (
        <Button type="button" onClick={goNext}>
          Next
          <ChevronRight className="h-4 w-4" />
        </Button>
      ) : (
        <Button type="submit">
          <Plus className="h-4 w-4" />
          Create campaign
        </Button>
      )}
    </div>
  );

  return (
    <form
      className="flex h-full min-h-0 flex-col bg-white"
      onSubmit={(event) => {
        event.preventDefault();
        if (step === "reply") onSubmit();
        else goNext();
      }}
    >
      <SectionHeader
        title="New campaign"
        description={stepDescription}
        meta={error ? <span className="font-medium text-destructive">{error}</span> : null}
        action={action}
      />
      <Tabs
        value={step}
        onValueChange={(value) => onStep(value as CampaignCreateStep)}
        className="mx-5 mt-5 w-fit max-w-full overflow-x-auto md:hidden"
      >
        <TabsList aria-label="New campaign steps">
          {campaignCreateSteps.map((item, index) => (
            <TabsTrigger key={item.id} value={item.id}>
              {index + 1}. {item.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <main className="scrollbar-soft min-h-0 flex-1 overflow-y-auto px-5 py-8">
        {step === "brief" ? (
          <div className="flex min-h-full w-full items-center justify-center">
            <div className="w-full max-w-[820px]">
              <div className="mb-5 space-y-1 text-center">
                <h2 className="text-xl font-semibold">Start a campaign</h2>
                <p className="text-sm text-muted-foreground">
                  Tell us about the audience, topic, goal, or paste a website URL.
                </p>
              </div>
              <div className="rounded-2xl bg-card shadow-shell ring-1 ring-border/80">
                <Textarea
                  autoFocus
                  value={brief}
                  onChange={(event) => onBrief(event.target.value)}
                  placeholder='Tell us about your campaign, or paste a URL. Example: "Find UK nurses asking about Band 5 take-home pay"'
                  className="max-h-44 min-h-32 resize-none border-0 bg-transparent px-4 py-4 shadow-none focus-visible:ring-0"
                  disabled={isAssistantRunning}
                />
                <div className="flex flex-col gap-2 border-t px-2 py-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                    <Button type="button" variant="ghost" size="icon" title="Add context" className="h-8 w-8">
                      <Plus className="h-4 w-4" />
                    </Button>
                    <ComposerProviderMenu
                      settings={settings}
                      codexModels={codexModels}
                      openCodeModels={openCodeModels}
                      openCodeStatus={openCodeStatus}
                      ollamaModels={ollamaModels}
                      ollamaStatus={ollamaStatus}
                      onUpdateSettings={onUpdateSettings}
                    />
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <Loader2 className={cn("h-4 w-4 text-muted-foreground", isAssistantRunning && "animate-spin")} />
                    <Button type="button" variant="ghost" onClick={goNext}>
                      Next
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                    <Button
                      type="button"
                      className="h-9 rounded-full px-3"
                      disabled={!brief.trim() || isAssistantRunning}
                      title="Fill the campaign from this brief"
                      onClick={() => onFillAll(brief)}
                    >
                      {isAssistantRunning ? <Loader2 className="h-4 w-4 animate-spin" /> : <SendHorizontal className="h-4 w-4" />}
                      {isAssistantRunning ? "Filling..." : "Fill all"}
                    </Button>
                  </div>
                </div>
              </div>
              {status ? <p className="mt-3 text-center text-sm text-muted-foreground">{status}</p> : null}
            </div>
          </div>
        ) : (
          <div className="mx-auto grid w-full max-w-[900px] gap-7">
            {step === "basics" ? (
              <CampaignBasicsSection
                title="Basics"
                campaign={campaign}
                name={name}
                description={description}
                nameError={Boolean(error)}
                isAssistantRunning={isAssistantRunning}
                onNameChange={onName}
                onDescriptionChange={onDescription}
                onPatch={patch}
              />
            ) : null}

            {step === "search" ? (
              <CampaignSearchSection
                campaign={campaign}
                searchSourceOptions={searchSourceOptions}
                isAssistantRunning={isAssistantRunning}
                onPatch={patch}
              />
            ) : null}

            {step === "filters" ? (
              <CampaignFiltersSection campaign={campaign} onPatch={patch} />
            ) : null}

            {step === "reply" ? (
              <CampaignReplySection campaign={campaign} onPatch={patch} />
            ) : null}
          </div>
        )}
      </main>
    </form>
  );
}

function SourceTargetPromptTextarea({
  source,
  label,
  hint,
  placeholder,
  value,
  enabled,
  targetCount,
  isFinding,
  isAssistantRunning,
  onChange,
  onFindTargets,
}: {
  source: SearchSource;
  label: string;
  hint: string;
  placeholder: string;
  value: string;
  enabled: boolean;
  targetCount: number;
  isFinding: boolean;
  isAssistantRunning: boolean;
  onChange: (value: string) => void;
  onFindTargets?: (extraContext?: string) => void;
}) {
  return (
    <div className="grid gap-1.5">
      <div
        className={cn(
          "relative",
          !enabled && "opacity-60",
        )}
      >
        <Textarea
          aria-label={label}
          className={cn("max-h-44 min-h-28", onFindTargets && "pb-12 pr-14")}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          disabled={!enabled}
        />
        {onFindTargets ? (
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label={`Find ${sourceLabels[source]} targets with AI`}
            title={`Ask AI to find relevant ${sourceLabels[source]} targets for this campaign`}
            className="absolute bottom-2 right-2 h-8 w-8 rounded-full"
            disabled={isAssistantRunning || !enabled}
            onClick={() => onFindTargets(value)}
          >
            {isFinding ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Bot className="h-3.5 w-3.5" />}
          </Button>
        ) : null}
      </div>
      <div className="flex min-w-0 items-center gap-2 px-1 text-xs text-muted-foreground">
        <span className="text-xs text-muted-foreground">
          {targetCount} target{targetCount === 1 ? "" : "s"}
        </span>
        <span className="h-1 w-1 rounded-full bg-muted-foreground/35" />
        <span className="truncate">{hint}</span>
      </div>
    </div>
  );
}

function LineListTextarea({
  values,
  onValuesChange,
  className,
  placeholder,
}: {
  values: string[];
  onValuesChange: (values: string[]) => void;
  className?: string;
  placeholder?: string;
}) {
  const formatted = formatLines(values);
  const [draft, setDraft] = useState(formatted);
  const [isFocused, setIsFocused] = useState(false);

  useEffect(() => {
    if (!isFocused) setDraft(formatted);
  }, [formatted, isFocused]);

  return (
    <Textarea
      className={className}
      value={draft}
      placeholder={placeholder}
      onFocus={() => setIsFocused(true)}
      onBlur={() => {
        setIsFocused(false);
        setDraft(formatLines(parseLines(draft)));
      }}
      onChange={(event) => {
        setDraft(event.target.value);
        onValuesChange(parseLines(event.target.value));
      }}
    />
  );
}

function CampaignBasicsSection({
  title,
  campaign,
  name,
  description,
  nameError,
  isAssistantRunning,
  onNameChange,
  onDescriptionChange,
  onPatch,
}: {
  title: string;
  campaign: Campaign;
  name: string;
  description: string;
  nameError?: boolean;
  isAssistantRunning: boolean;
  onNameChange: (value: string) => void;
  onDescriptionChange: (value: string) => void;
  onPatch: (changes: Partial<Campaign>) => void;
}) {
  return (
    <SettingsPanel title={title}>
      <SettingsRow title="Campaign icon" description="Upload an icon or pull a favicon from the campaign website.">
        <div className="w-full sm:w-[420px]">
          <CampaignIconField campaign={campaign} isAssistantRunning={isAssistantRunning} onChange={onPatch} />
        </div>
      </SettingsRow>
      <SettingsRow title="Campaign name" description="The name shown in the sidebar and breadcrumb.">
        <SettingsInput value={name} onChange={(event) => onNameChange(event.target.value)} aria-invalid={nameError} />
      </SettingsRow>
      <SettingsRow title="Target audience" description="Who this campaign is meant to help.">
        <SettingsInput
          value={campaign.targetAudience}
          onChange={(event) => onPatch({ targetAudience: event.target.value })}
        />
      </SettingsRow>
      <SettingsRow title="Description" description="Short summary shown in campaign lists and search context.">
        <Textarea
          value={description}
          onChange={(event) => onDescriptionChange(event.target.value)}
          className="min-h-20 w-full sm:w-[420px]"
        />
      </SettingsRow>
    </SettingsPanel>
  );
}

function CampaignSearchSection({
  campaign,
  searchSourceOptions,
  isAssistantRunning,
  sourceTargetAssistantSource,
  onPatch,
  onFindSourceTargets,
}: {
  campaign: Campaign;
  searchSourceOptions: Array<{ id: SearchSource; label: string }>;
  isAssistantRunning: boolean;
  sourceTargetAssistantSource?: SearchSource;
  onPatch: (changes: Partial<Campaign>) => void;
  onFindSourceTargets?: (source: SearchSource, extraContext?: string) => void;
}) {
  const enabledSources = campaign.enabledSearchSources?.length
    ? campaign.enabledSearchSources
    : searchSourceOptions.map((source) => source.id);
  const toggleSource = (source: SearchSource, enabled: boolean) => {
    if (!enabled && enabledSources.length === 1 && enabledSources.includes(source)) return;
    const next = enabled
      ? Array.from(new Set([...enabledSources, source]))
      : enabledSources.filter((item) => item !== source);
    onPatch({ enabledSearchSources: next });
  };
  const updateSourceTargets = (source: SearchSource, value: string) => {
    const nextTargets = replaceSourceTargets(campaign.sourceTargets || [], source, targetsFromLines(source, value));
    onPatch({
      sourceTargets: nextTargets,
      targetCommunities: legacyCommunitiesFromSourceTargets(nextTargets),
    });
  };

  return (
    <SettingsPanel title="Search">
      <SettingsRow title="Search sources" description="Enable one or more platforms for this campaign.">
        <div className="flex w-full flex-wrap justify-start gap-2 sm:w-[420px] sm:justify-end">
          {searchSourceOptions.map((source) => (
            <Switch
              key={source.id}
              checked={enabledSources.includes(source.id)}
              onCheckedChange={(checked) => toggleSource(source.id, checked)}
              label={source.label}
            />
          ))}
        </div>
      </SettingsRow>
      {searchSourceOptions.map((source) => {
        const enabled = enabledSources.includes(source.id);
        const meta = sourceTargetFieldMeta[source.id];
        const targets = sourceTargetsForSource(campaign, source.id);
        return (
          <SettingsRow
            key={source.id}
            title={meta.label}
            description={`${targets.length} target${targets.length === 1 ? "" : "s"}. ${meta.hint}`}
          >
            <div className={cn("w-full sm:w-[460px]", !enabled && "opacity-60")}>
              <SourceTargetPromptTextarea
                source={source.id}
                label={meta.label}
                hint={meta.hint}
                placeholder={meta.placeholder}
                value={sourceTargetDisplayValue(campaign, source.id)}
                enabled={enabled}
                targetCount={targets.length}
                isFinding={sourceTargetAssistantSource === source.id}
                isAssistantRunning={isAssistantRunning}
                onChange={(value) => updateSourceTargets(source.id, value)}
                onFindTargets={onFindSourceTargets ? (extraContext) => onFindSourceTargets(source.id, extraContext) : undefined}
              />
            </div>
          </SettingsRow>
        );
      })}
      <SettingsRow
        title="Freshness window"
        description={campaignFreshnessOptions.find((option) => option.id === campaign.freshnessWindow)?.description}
      >
        <SettingsSelect
          value={campaign.freshnessWindow}
          onChange={(event) => onPatch({ freshnessWindow: event.target.value as CampaignFreshnessWindow })}
        >
          {campaignFreshnessOptions.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </SettingsSelect>
      </SettingsRow>
      <SettingsRow
        title="Old thread behavior"
        description={oldThreadBehaviorOptions.find((option) => option.id === campaign.oldThreadBehavior)?.description}
      >
        <SettingsSelect
          value={campaign.oldThreadBehavior}
          onChange={(event) => onPatch({ oldThreadBehavior: event.target.value as OldThreadBehavior })}
        >
          {oldThreadBehaviorOptions.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </SettingsSelect>
      </SettingsRow>
    </SettingsPanel>
  );
}

function CampaignFiltersSection({
  campaign,
  onPatch,
}: {
  campaign: Campaign;
  onPatch: (changes: Partial<Campaign>) => void;
}) {
  return (
    <SettingsPanel title="Filters">
      <SettingsRow title="Target topics" description="Comma or line separated topics this campaign should look for.">
        <LineListTextarea
          values={campaign.targetTopics}
          onValuesChange={(targetTopics) => onPatch({ targetTopics })}
          className="min-h-24 w-full sm:w-[420px]"
        />
      </SettingsRow>
      <SettingsRow title="Positive signals" description="Words or phrases that make a result a better fit.">
        <LineListTextarea
          values={campaign.positiveSignals}
          onValuesChange={(positiveSignals) => onPatch({ positiveSignals })}
          className="min-h-24 w-full sm:w-[420px]"
        />
      </SettingsRow>
      <SettingsRow title="Negative signals" description="Words or phrases that should lower confidence.">
        <LineListTextarea
          values={campaign.negativeSignals}
          onValuesChange={(negativeSignals) => onPatch({ negativeSignals })}
          className="min-h-24 w-full sm:w-[420px]"
        />
      </SettingsRow>
      <SettingsRow
        title="Excluded thread patterns"
        description='One per line. Case-insensitive contains match, for example "monthly question thread".'
      >
        <LineListTextarea
          className="min-h-28 w-full sm:w-[420px]"
          values={campaign.excludedThreadPatterns}
          onValuesChange={(excludedThreadPatterns) => onPatch({ excludedThreadPatterns })}
          placeholder={"monthly question thread\nweekly discussion\ndaily thread"}
        />
      </SettingsRow>
      <SettingsRow title="Allowed links" description="Domains or URLs this campaign may include in replies.">
        <LineListTextarea
          values={campaign.allowedLinks}
          onValuesChange={(allowedLinks) => onPatch({ allowedLinks })}
          className="min-h-24 w-full sm:w-[420px]"
        />
      </SettingsRow>
      <SettingsRow title="Blocked links" description="Domains or URLs this campaign should avoid.">
        <LineListTextarea
          values={campaign.blockedLinks}
          onValuesChange={(blockedLinks) => onPatch({ blockedLinks })}
          className="min-h-24 w-full sm:w-[420px]"
        />
      </SettingsRow>
    </SettingsPanel>
  );
}

function CampaignReplySection({
  campaign,
  onPatch,
}: {
  campaign: Campaign;
  onPatch: (changes: Partial<Campaign>) => void;
}) {
  return (
    <SettingsPanel title="Reply">
      <SettingsRow title="Tone preferences" description="How replies should sound for this campaign.">
        <Textarea
          value={campaign.tonePreferences}
          onChange={(event) => onPatch({ tonePreferences: event.target.value })}
          className="min-h-24 w-full sm:w-[420px]"
        />
      </SettingsRow>
      <SettingsRow title="No-link fallback preference" description="What to do when linking is not appropriate.">
        <Textarea
          value={campaign.noLinkFallbackPreference}
          onChange={(event) => onPatch({ noLinkFallbackPreference: event.target.value })}
          className="min-h-24 w-full sm:w-[420px]"
        />
      </SettingsRow>
      <SettingsRow title="Campaign cooldowns" description="Timing and repetition limits for outreach.">
        <Textarea
          value={campaign.campaignCooldowns}
          onChange={(event) => onPatch({ campaignCooldowns: event.target.value })}
          className="min-h-24 w-full sm:w-[420px]"
        />
      </SettingsRow>
    </SettingsPanel>
  );
}

function CampaignForm({
  campaign,
  activeSection,
  searchSourceOptions,
  assistantBrief,
  assistantStatus,
  isAssistantRunning,
  sourceTargetAssistantSource,
  providerName,
  onAssistantBriefChange,
  onSectionChange,
  onFillWithAgent,
  onFindSourceTargets,
  onUpdate,
  onDelete,
}: {
  campaign: Campaign;
  activeSection: CampaignFormTab;
  searchSourceOptions: Array<{ id: SearchSource; label: string }>;
  assistantBrief: string;
  assistantStatus: string;
  isAssistantRunning: boolean;
  sourceTargetAssistantSource?: SearchSource;
  providerName: string;
  onAssistantBriefChange: (value: string) => void;
  onSectionChange: (section: CampaignFormTab) => void;
  onFillWithAgent: (campaign: Campaign, brief: string) => void;
  onFindSourceTargets: (campaign: Campaign, source: SearchSource, extraContext?: string) => void;
  onUpdate: (campaign: Campaign) => void;
  onDelete: (id: string) => void;
}) {
  const patch = (changes: Partial<Campaign>) => onUpdate({ ...campaign, ...changes });
  return (
    <Tabs
      value={activeSection}
      onValueChange={(value) => onSectionChange(value as CampaignFormTab)}
      className="flex h-full min-h-0 w-full flex-col gap-0 bg-white"
    >
      <TabsList aria-label="Campaign settings sections" className="mx-5 mt-5 w-fit max-w-full overflow-x-auto md:hidden">
        {campaignFormTabs.map((tab) => (
          <TabsTrigger key={tab.id} value={tab.id}>
            {tab.label}
          </TabsTrigger>
        ))}
      </TabsList>

      <main className="scrollbar-soft min-h-0 flex-1 overflow-y-auto px-5 py-8">
        <div className="mx-auto grid w-full max-w-[900px] gap-7">
        <TabsContent value="overview" className="m-0">
          <CampaignBasicsSection
            title="Overview"
            campaign={campaign}
            name={campaign.name}
            description={campaign.description}
            isAssistantRunning={isAssistantRunning}
            onNameChange={(name) => patch({ name })}
            onDescriptionChange={(description) => patch({ description })}
            onPatch={patch}
          />
        </TabsContent>

        <TabsContent value="search" className="m-0">
          <CampaignSearchSection
            campaign={campaign}
            searchSourceOptions={searchSourceOptions}
            isAssistantRunning={isAssistantRunning}
            sourceTargetAssistantSource={sourceTargetAssistantSource}
            onPatch={patch}
            onFindSourceTargets={(source, extraContext) => onFindSourceTargets(campaign, source, extraContext)}
          />
        </TabsContent>

        <TabsContent value="filters" className="m-0">
          <CampaignFiltersSection campaign={campaign} onPatch={patch} />
        </TabsContent>

        <TabsContent value="reply" className="m-0">
          <CampaignReplySection campaign={campaign} onPatch={patch} />
        </TabsContent>

      <SettingsPanel title="AI setup">
        <SettingsRow title="Provider" description="Provider used to fill campaign details from a brief.">
          <Badge tone="muted">{providerName}</Badge>
        </SettingsRow>
        <SettingsRow title="Brief" description={assistantStatus}>
        <form
          className="grid w-full gap-3 sm:w-[420px]"
          onSubmit={(event) => {
            event.preventDefault();
            onFillWithAgent(campaign, assistantBrief);
          }}
        >
            <Textarea
              className="min-h-20"
              value={assistantBrief}
              onChange={(event) => onAssistantBriefChange(event.target.value)}
              placeholder="Describe what this campaign should find..."
              disabled={isAssistantRunning}
            />
          <Button type="submit" className="w-fit justify-self-end" disabled={!assistantBrief.trim() || isAssistantRunning}>
            {isAssistantRunning ? <Loader2 className="h-4 w-4 animate-spin" /> : <Bot className="h-4 w-4" />}
            {isAssistantRunning ? "Filling..." : "Fill with AI"}
          </Button>
        </form>
        </SettingsRow>
      </SettingsPanel>

        <TabsContent value="danger" className="m-0">
          <SettingsPanel title="Danger zone">
            <SettingsRow title="Delete campaign" description="Delete this campaign and remove it from the campaign list.">
              <Button
                type="button"
                variant="outline"
                size="sm"
                title="Delete campaign"
                onClick={() => onDelete(campaign.id)}
                className="text-destructive"
              >
                <Trash2 className="h-4 w-4" />
                Delete campaign
              </Button>
            </SettingsRow>
          </SettingsPanel>
        </TabsContent>
        </div>
      </main>
    </Tabs>
  );
}

function GlobalRulesScreen({
  rules,
  history,
  linkUsage,
  ruleTestText,
  onRuleTestText,
  onCreate,
  onUpdate,
  onDelete,
}: {
  rules: GlobalRule[];
  history: HistoryItem[];
  linkUsage: AppState["linkUsage"];
  ruleTestText: string;
  onRuleTestText: (value: string) => void;
  onCreate: () => void;
  onUpdate: (rule: GlobalRule) => void;
  onDelete: (id: string) => void;
}) {
  const sortedRules = useMemo(() => [...rules].sort((a, b) => a.priority - b.priority), [rules]);
  const [expandedRuleIds, setExpandedRuleIds] = useState<Set<string>>(() => new Set());
  const expandedRuleCount = sortedRules.filter((rule) => expandedRuleIds.has(rule.id)).length;
  const testResult: SearchResult = {
    title: "Sample pasted thread",
    url: "local://rule-test",
    source: "Rule tester",
    community: "Sample",
    ageLabel: "now",
    activityLabel: "test",
    content: ruleTestText,
  };
  const evaluations = ruleTestText ? evaluateGlobalRules(testResult, rules, history, linkUsage) : [];
  const triggered = evaluations.filter((item) => item.triggered);

  useEffect(() => {
    setExpandedRuleIds((current) => {
      const validIds = new Set(sortedRules.map((rule) => rule.id));
      let changed = false;
      const next = new Set<string>();

      current.forEach((ruleId) => {
        if (validIds.has(ruleId)) {
          next.add(ruleId);
        } else {
          changed = true;
        }
      });

      return changed ? next : current;
    });
  }, [sortedRules]);

  function toggleRule(ruleId: string) {
    setExpandedRuleIds((current) => {
      const next = new Set(current);
      if (next.has(ruleId)) {
        next.delete(ruleId);
      } else {
        next.add(ruleId);
      }
      return next;
    });
  }

  function expandAllRules() {
    setExpandedRuleIds(new Set(sortedRules.map((rule) => rule.id)));
  }

  function collapseAllRules() {
    setExpandedRuleIds(new Set());
  }

  function move(rule: GlobalRule, delta: number) {
    onUpdate({ ...rule, priority: Math.max(1, rule.priority + delta) });
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <SectionHeader
        title="Global Rules"
        description="Rules apply silently to all campaigns and are editable only here."
        action={
          <div className="flex items-center gap-2">
            {sortedRules.length ? (
              <Button variant="outline" onClick={expandedRuleCount ? collapseAllRules : expandAllRules}>
                {expandedRuleCount ? "Collapse all" : "Expand all"}
              </Button>
            ) : null}
            <Button onClick={onCreate}>
              <Plus className="h-4 w-4" />
              New rule
            </Button>
          </div>
        }
      />
      <div className="scrollbar-soft min-h-0 flex-1 overflow-y-auto px-5 py-8">
        <div className="mx-auto grid w-full max-w-[900px] gap-7">
          {sortedRules.map((rule) => {
            const expanded = expandedRuleIds.has(rule.id);
            const ruleSummary = rule.description || rule.condition || "No description yet.";
            const severityTone = rule.severity === "block" ? "destructive" : rule.severity === "warning" ? "warning" : "muted";

            return (
              <SettingsPanel key={rule.id} title={`Rule ${rule.priority}`}>
                <SettingsRow title={rule.name || "Untitled rule"} description={ruleSummary}>
                  <div className="flex w-full flex-wrap items-center justify-start gap-2 sm:w-auto sm:justify-end">
                    <Badge tone={severityTone}>{rule.severity}</Badge>
                    <Badge tone={rule.enabled ? "success" : "muted"}>{rule.enabled ? "Enabled" : "Off"}</Badge>
                    <Button variant="outline" size="sm" onClick={() => toggleRule(rule.id)}>
                      {expanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                      {expanded ? "Collapse" : "Expand"}
                    </Button>
                  </div>
                </SettingsRow>
                {expanded ? (
                  <>
                    <SettingsRow title="Name" description="Internal label for this rule.">
                      <SettingsInput
                        value={rule.name}
                        onChange={(event) => onUpdate({ ...rule, name: event.target.value })}
                        className="min-w-56 max-w-72 font-medium"
                      />
                    </SettingsRow>
                    <SettingsRow title="Enabled" description="Whether this rule runs during opportunity checks.">
                      <SettingsToggle
                        checked={rule.enabled}
                        onCheckedChange={(enabled) => onUpdate({ ...rule, enabled })}
                      />
                    </SettingsRow>
                    <SettingsRow title="Description" description="Short explanation shown to humans editing this rule.">
                      <SettingsInput
                        value={rule.description}
                        onChange={(event) => onUpdate({ ...rule, description: event.target.value })}
                        className="min-w-56 max-w-80"
                      />
                    </SettingsRow>
                    <SettingsRow title="Type" description="The category this rule belongs to.">
                      <SettingsSelect value={rule.type} onChange={(event) => onUpdate({ ...rule, type: event.target.value as RuleType })}>
                        {ruleTypes.map((type) => (
                          <option key={type} value={type}>
                            {type}
                          </option>
                        ))}
                      </SettingsSelect>
                    </SettingsRow>
                    <SettingsRow title="Severity" description="How strongly matching opportunities should be treated.">
                      <SettingsSelect
                        value={rule.severity}
                        onChange={(event) => onUpdate({ ...rule, severity: event.target.value as RuleSeverity })}
                      >
                        {ruleSeverities.map((severity) => (
                          <option key={severity} value={severity}>
                            {severity}
                          </option>
                        ))}
                      </SettingsSelect>
                    </SettingsRow>
                    <SettingsRow title="Action" description="What the app should do when this rule triggers.">
                      <SettingsSelect
                        value={rule.action}
                        onChange={(event) => onUpdate({ ...rule, action: event.target.value as RuleAction })}
                        className="max-w-72"
                      >
                        {ruleActions.map((action) => (
                          <option key={action} value={action}>
                            {action}
                          </option>
                        ))}
                      </SettingsSelect>
                    </SettingsRow>
                    <SettingsRow title="Priority" description="Lower numbers run earlier. Move buttons adjust this value.">
                      <div className="flex items-center gap-2">
                        <SettingsInput
                          type="number"
                          value={rule.priority}
                          onChange={(event) => onUpdate({ ...rule, priority: Number(event.target.value) })}
                          className="min-w-24 max-w-24"
                        />
                        <Button variant="ghost" size="icon" title="Move earlier" onClick={() => move(rule, -1)}>
                          <RefreshCcw className="h-4 w-4 -rotate-90" />
                        </Button>
                        <Button variant="ghost" size="icon" title="Move later" onClick={() => move(rule, 1)}>
                          <RefreshCcw className="h-4 w-4 rotate-90" />
                        </Button>
                      </div>
                    </SettingsRow>
                    <SettingsRow title="Condition" description="Comma-separated words or phrases that should trigger the rule.">
                      <Textarea
                        value={rule.condition}
                        onChange={(event) => onUpdate({ ...rule, condition: event.target.value })}
                        className="min-h-20 w-full sm:w-[420px]"
                      />
                    </SettingsRow>
                    <SettingsRow title="Delete rule" description="Remove this global rule from future evaluations.">
                      <Button variant="outline" size="sm" className="text-destructive" onClick={() => onDelete(rule.id)}>
                        <Trash2 className="h-4 w-4" />
                        Delete
                      </Button>
                    </SettingsRow>
                  </>
                ) : null}
              </SettingsPanel>
            );
          })}

          <SettingsPanel title="Rule test box">
            <SettingsRow title="Sample thread text" description="Paste sample text to see which global rules trigger.">
              <Textarea
                value={ruleTestText}
                onChange={(event) => onRuleTestText(event.target.value)}
                placeholder="Paste thread title, body, or community notes..."
                className="min-h-28 w-full sm:w-[420px]"
              />
            </SettingsRow>
            <SettingsRow title="Triggered rules" description={triggered.length ? `${triggered.length} matching rule${triggered.length === 1 ? "" : "s"}.` : "No rules triggered yet."}>
              <Badge tone={triggered.length ? "warning" : "success"}>{triggered.length} triggered</Badge>
            </SettingsRow>
            {triggered.map((item) => {
              const severity = "severity" in item.rule ? item.rule.severity : "warning";
              return (
                <SettingsRow key={item.rule.id} title={item.rule.name} description={item.reason}>
                  <Badge tone={severity === "block" ? "destructive" : severity === "warning" ? "warning" : "muted"}>
                    {severity}
                  </Badge>
                </SettingsRow>
              );
            })}
          </SettingsPanel>
        </div>
      </div>
    </div>
  );
}

function DraftQueueScreen({
  drafts,
  opportunities,
  campaigns,
  onCopy,
  onApprove,
  onUpdate,
  onManualPosted,
  onPrepareReply,
  openLabel,
  onOpen,
}: {
  drafts: Draft[];
  opportunities: Opportunity[];
  campaigns: Campaign[];
  onCopy: (draft: Draft) => void;
  onApprove: (draft: Draft) => void;
  onUpdate: (draft: Draft, draftText: string) => void;
  onManualPosted: (draft: Draft) => void;
  onPrepareReply: (draft: Draft) => void;
  openLabel: string;
  onOpen: (draft: Draft) => void;
}) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <SectionHeader title="Draft Queue" description="Pending and approved drafts stay local until you copy or post manually." />
      <div className="scrollbar-soft min-h-0 flex-1 overflow-y-auto p-5">
        <div className="grid gap-3">
          {drafts.length ? (
            drafts.map((draft) => {
              const campaign = campaigns.find((item) => item.id === draft.campaignId);
              const opportunity = opportunities.find((item) => item.id === draft.opportunityId);
              return (
                <div key={draft.id} className="rounded-md border bg-card p-4">
                  <div className="mb-3 flex items-start justify-between gap-3">
                    <div>
                      <div className="font-medium">{draft.threadTitle}</div>
                      <div className="mt-1 text-sm text-muted-foreground">
                        {campaign?.name || "Unknown campaign"} - {new Date(draft.createdAt).toLocaleString()}
                      </div>
                    </div>
                    <Badge tone={statusTone(draft.status)}>{draft.status}</Badge>
                  </div>
                  <Textarea
                    value={draft.draftText}
                    onChange={(event) => onUpdate(draft, event.target.value)}
                    className="min-h-28 bg-white leading-6"
                  />
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button variant="outline" onClick={() => onApprove(draft)}>
                      <Check className="h-4 w-4" />
                      Approve
                    </Button>
                    <Button variant="outline" onClick={() => onCopy(draft)}>
                      <Clipboard className="h-4 w-4" />
                      Copy
                    </Button>
                    <Button onClick={() => onOpen(draft)} disabled={!opportunity}>
                      <ExternalLink className="h-4 w-4" />
                      {openLabel}
                    </Button>
                    <Button onClick={() => onPrepareReply(draft)} disabled={!opportunity}>
                      <ExternalLink className="h-4 w-4" />
                      Prepare manual reply
                    </Button>
                    <Button variant="outline" onClick={() => onManualPosted(draft)}>
                      <Check className="h-4 w-4" />
                      Mark manually posted
                    </Button>
                  </div>
                </div>
              );
            })
          ) : (
            <div className="rounded-md border bg-card p-8 text-center text-sm text-muted-foreground">
              Drafts appear here after reviewing a thread.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function HistoryScreen({
  history,
  campaign,
  onDelete,
  onClearCampaign,
}: {
  history: HistoryItem[];
  campaign?: Campaign;
  onDelete: (id: string) => void;
  onClearCampaign: () => void;
}) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <SectionHeader
        title="History"
        description={
          campaign
            ? `${campaign.name} history: reviewed, skipped, archived, copied, opened, and manually posted items.`
            : "Select a campaign to view its history."
        }
        action={
          <Button
            variant="outline"
            size="sm"
            title="Delete all history for this campaign"
            onClick={onClearCampaign}
            disabled={!history.length}
          >
            <Trash2 className="h-4 w-4" />
            Delete all
          </Button>
        }
      />
      <div className="scrollbar-soft min-h-0 flex-1 overflow-y-auto p-5">
        <div className="overflow-hidden rounded-md border bg-card">
          <div className="grid grid-cols-[150px_minmax(260px,1fr)_180px_48px] border-b bg-muted/60 px-3 py-2 text-xs font-semibold text-muted-foreground">
            <div>Action</div>
            <div>Thread</div>
            <div>Date</div>
            <div />
          </div>
          {history.length ? (
            history.map((item) => (
              <div
                key={item.id}
                className="grid grid-cols-[150px_minmax(260px,1fr)_180px_48px] items-center border-b px-3 py-3 text-sm last:border-b-0"
              >
                <div>
                  <Badge tone={statusTone(item.action)}>{item.action}</Badge>
                </div>
                <div className="min-w-0">
                  <div className="truncate font-medium">{item.threadTitle}</div>
                  {item.wording ? <div className="mt-1 truncate text-xs text-muted-foreground">{item.wording}</div> : null}
                </div>
                <div className="text-muted-foreground">{new Date(item.createdAt).toLocaleString()}</div>
                <div className="flex justify-end">
                  <Button variant="ghost" size="icon" title="Delete history item" onClick={() => onDelete(item.id)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ))
          ) : (
            <div className="px-3 py-10 text-center text-sm text-muted-foreground">
              No history for this campaign yet.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function SettingsScreen({
  settings,
  activeSection,
  searchProviderOptions,
  codexModels,
  openCodeModels,
  openCodeStatus,
  ollamaModels,
  ollamaStatus,
  providerTestStatus,
  onUpdate,
  onTestLLM,
  onTestSearch,
  exportJson,
  importText,
  onImportText,
  onImport,
}: {
  settings: AppSettings;
  activeSection: SettingsSectionKey;
  searchProviderOptions: SearchProviderKind[];
  codexModels: string[];
  openCodeModels: string[];
  openCodeStatus: string;
  ollamaModels: string[];
  ollamaStatus: string;
  providerTestStatus: string;
  onUpdate: (settings: Partial<AppSettings>) => void;
  onTestLLM: () => void;
  onTestSearch: () => void;
  exportJson: string;
  importText: string;
  onImportText: (value: string) => void;
  onImport: () => void;
}) {
  const section = settingsSections.find((item) => item.key === activeSection) || settingsSections[0];

  return (
    <div className="flex h-full min-h-0 flex-col">
      <SectionHeader title={section.label} description={section.description} />
      <div className="scrollbar-soft min-h-0 flex-1 overflow-y-auto px-5 py-8">
        <div className="mx-auto grid w-full max-w-[800px] gap-7">
          {activeSection === "general" ? (
            <SettingsPanel title="General">
              <SettingsRow title="Browser behavior" description="Choose what happens when opening discussion threads.">
                <SettingsSelect
                  value={settings.browserBehavior}
                  onChange={(event) => onUpdate({ browserBehavior: event.target.value as AppSettings["browserBehavior"] })}
                >
                  <option value="system">Open with system browser</option>
                  <option value="copy_only">Copy only</option>
                </SettingsSelect>
              </SettingsRow>
              <SettingsRow title="Request timeout" description="Maximum time local provider requests can run before stopping.">
                <SettingsInput
                  type="number"
                  value={settings.requestTimeoutMs}
                  onChange={(event) => onUpdate({ requestTimeoutMs: Number(event.target.value) })}
                />
              </SettingsRow>
              <SettingsRow title="Manual final submit" description="Keep final posting in your hands. Automation never submits a final reply.">
                <SettingsToggle
                  checked={settings.requireManualFinalSubmit}
                  onCheckedChange={(requireManualFinalSubmit) => onUpdate({ requireManualFinalSubmit })}
                />
              </SettingsRow>
              <SettingsRow title="Local database location" description="Where this workspace stores app data on this computer.">
                <SettingsInput readOnly value={settings.databaseLocation} className="max-w-80" />
              </SettingsRow>
            </SettingsPanel>
          ) : null}

          {activeSection === "providers" ? (
            <SettingsPanel title="Providers">
              <SettingsRow title="LLM provider" description="Choose which model provider fills campaigns and drafts replies.">
                <SettingsSelect
                  value={settings.provider}
                  onChange={(event) => onUpdate({ provider: event.target.value as ProviderKind })}
                >
                  {providerOptions.map((provider) => (
                    <option key={provider} value={provider}>
                      {providerLabel(provider)}
                    </option>
                  ))}
                </SettingsSelect>
              </SettingsRow>
              <SettingsRow title="Model" description="Model used for prompt enhancement, campaign setup, and drafting.">
                <ModelControl
                  provider={settings.provider}
                  model={settings.llmModel}
                  codexModels={codexModels}
                  openCodeModels={openCodeModels}
                  openCodeStatus={openCodeStatus}
                  ollamaModels={ollamaModels}
                  ollamaStatus={ollamaStatus}
                  onChange={(model) => onUpdate({ llmModel: model })}
                  controlClassName="w-full min-w-52 max-w-[420px] justify-between"
                />
              </SettingsRow>
              <SettingsRow title="OpenAI-compatible base URL" description="Endpoint for Ollama, LM Studio, or compatible hosted APIs.">
                <SettingsInput
                  value={settings.openAiCompatibleBaseUrl}
                  onChange={(event) => onUpdate({ openAiCompatibleBaseUrl: event.target.value })}
                />
              </SettingsRow>
              <SettingsRow title="API key" description="Optional for local providers; stored only in this local app state.">
                <SettingsInput
                  type="password"
                  value={settings.openAiCompatibleApiKey}
                  onChange={(event) => onUpdate({ openAiCompatibleApiKey: event.target.value })}
                  placeholder="sk-..."
                />
              </SettingsRow>
              <SettingsRow title="Provider check" description={providerTestStatus}>
                <Button variant="outline" size="sm" onClick={onTestLLM}>
                  Test LLM
                </Button>
              </SettingsRow>
            </SettingsPanel>
          ) : null}

          {activeSection === "search" ? (
            <SettingsPanel title="Search">
              <SettingsRow title="Search provider" description="Choose the backend used to discover discussion threads.">
                {settings.provider !== "codex" ? (
                  <SettingsSelect
                    value={settings.searchProvider}
                    onChange={(event) => onUpdate({ searchProvider: event.target.value as SearchProviderKind })}
                  >
                    {searchProviderOptions.map((provider) => (
                      <option key={provider} value={provider}>
                        {providerLabel(provider)}
                      </option>
                    ))}
                  </SettingsSelect>
                ) : (
                  <SettingsInput readOnly value="Codex web search" />
                )}
              </SettingsRow>
              <SettingsRow title="Max search results" description="How many results to keep for each search run.">
                <SettingsSelect
                  value={settings.maxSearchResults}
                  onChange={(event) => onUpdate({ maxSearchResults: Number(event.target.value) })}
                >
                  {searchResultLimitOptions.map((count) => (
                    <option key={count} value={count}>
                      {count}
                    </option>
                  ))}
                </SettingsSelect>
              </SettingsRow>
              <SettingsRow title="Date range" description="Default freshness window for search providers.">
                <SettingsSelect
                  value={settings.searchDateRange}
                  onChange={(event) => onUpdate({ searchDateRange: event.target.value as SearchDateRange })}
                >
                  {searchDateRangeOptions.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.label}
                    </option>
                  ))}
                </SettingsSelect>
              </SettingsRow>
              <SettingsRow title="Search sort" description="Default result ordering for provider searches.">
                <SettingsSelect
                  value={settings.searchSort}
                  onChange={(event) => onUpdate({ searchSort: event.target.value as SearchSort })}
                >
                  {searchSortOptions.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.label}
                    </option>
                  ))}
                </SettingsSelect>
              </SettingsRow>
              <SettingsRow title="Scoring mode" description="Fast local ranking is quick; AI scoring is deeper but slower.">
                <SettingsToggle
                  checked={settings.enableAiScoring}
                  onCheckedChange={(enableAiScoring) => onUpdate({ enableAiScoring })}
                />
              </SettingsRow>
              <SettingsRow title="Search check" description={providerTestStatus}>
                <Button variant="outline" size="sm" onClick={onTestSearch}>
                  Test search
                </Button>
              </SettingsRow>
            </SettingsPanel>
          ) : null}

          {activeSection === "appearance" ? (
            <SettingsPanel title="Appearance">
              <SettingsRow title="Theme" description="Choose the app color mode.">
                <SettingsSegmented
                  value={settings.theme}
                  options={[
                    { value: "light", label: "Light" },
                    { value: "system", label: "System" },
                  ]}
                  onChange={(theme) => onUpdate({ theme })}
                />
              </SettingsRow>
            </SettingsPanel>
          ) : null}

          {activeSection === "data" ? (
            <SettingsPanel title="Import/export JSON">
              <div className="grid gap-4 border-b px-3 py-3 md:grid-cols-2">
                <div className="grid gap-2">
                  <div>
                    <div className="text-sm font-medium">Export</div>
                    <div className="mt-1 text-sm text-muted-foreground">Current local app state.</div>
                  </div>
                  <Textarea readOnly value={exportJson} className="min-h-60 font-mono text-xs" />
                </div>
                <div className="grid gap-2">
                  <div>
                    <div className="text-sm font-medium">Import</div>
                    <div className="mt-1 text-sm text-muted-foreground">Paste exported app JSON to restore it.</div>
                  </div>
                  <Textarea
                    value={importText}
                    onChange={(event) => onImportText(event.target.value)}
                    className="min-h-60 font-mono text-xs"
                  />
                </div>
              </div>
              <SettingsRow title="Import workbench data" description="Replace local state with the JSON above.">
                <Button onClick={onImport} disabled={!importText.trim()}>
                  Import
                </Button>
              </SettingsRow>
            </SettingsPanel>
          ) : null}
        </div>
      </div>
    </div>
  );
}
