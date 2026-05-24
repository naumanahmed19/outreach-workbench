import {
  defaultOpenAiModel,
  fallbackCodexModelOptions,
  lmStudioApiBaseUrl,
  ollamaApiBaseUrl,
  providerOptions,
  searchDateRangeOptions,
  searchProviderOptions,
  searchResultLimitOptions,
  searchSortOptions,
} from "../data/appOptions";
import { defaultCampaignType, isCampaignType } from "../data/campaignTypes";
import { normalizeFacebookCaptureMode, normalizeOpportunityContentKind } from "./facebookCapture";
import { normalizeLocalLeadFilters } from "./localLeadFilters";
import { sanitizeReplyTemplates } from "./replyTemplates";
import { sanitizeSearchSuggestions } from "./searchSuggestions";
import type { AppSettings, AppState, ProviderKind, SearchDateRange, SearchProviderKind, SearchSort, SearchTraceItem } from "../types";

export function defaultModelForProvider(provider: ProviderKind) {
  if (provider === "codex") return fallbackCodexModelOptions[0];
  if (provider === "openai") return defaultOpenAiModel;
  if (provider === "ollama") return "llama3.1";
  if (provider === "opencode") return "opencode/big-pickle";
  return "local-model";
}

function defaultCompatibleBaseUrlForProvider(provider: ProviderKind) {
  if (provider === "ollama") return ollamaApiBaseUrl;
  if (provider === "lmstudio") return lmStudioApiBaseUrl;
  return "";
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

function sanitizeDebugTrace(value: unknown): SearchTraceItem[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return value
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object" && !Array.isArray(item))
    .map((item) => ({
      id: typeof item.id === "string" ? item.id : "trace_imported",
      stage: item.stage as SearchTraceItem["stage"],
      label: typeof item.label === "string" ? item.label : "Log",
      status: item.status as SearchTraceItem["status"],
      detail: typeof item.detail === "string" ? item.detail : "",
      title: typeof item.title === "string" ? item.title : "Pipeline event",
      elapsedMs: typeof item.elapsedMs === "number" ? item.elapsedMs : 0,
      input: item.input,
      output: item.output,
      meta: item.meta,
    }));
}

export function sanitizeSettings(settings: AppSettings, codexModels = fallbackCodexModelOptions): AppSettings {
  const provider = isProviderKind(settings.provider) ? settings.provider : "codex";
  const visibleCodexModels = codexModels.length ? codexModels : fallbackCodexModelOptions;
  const searchProvider =
    provider === "codex"
      ? "codex_web_search"
      : isSearchProviderKind(settings.searchProvider)
        ? settings.searchProvider
        : "api_search";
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
  const currentCompatibleBaseUrl =
    typeof settings.openAiCompatibleBaseUrl === "string" ? settings.openAiCompatibleBaseUrl : "";
  const comparableCompatibleBaseUrl = currentCompatibleBaseUrl.replace(/\/$/, "");
  const openAiCompatibleBaseUrl =
    provider === "lmstudio" && (!currentCompatibleBaseUrl || comparableCompatibleBaseUrl === ollamaApiBaseUrl)
      ? lmStudioApiBaseUrl
      : provider === "ollama" && !currentCompatibleBaseUrl
        ? ollamaApiBaseUrl
        : currentCompatibleBaseUrl;

  return {
    provider,
    openAiApiKey: typeof settings.openAiApiKey === "string" ? settings.openAiApiKey : "",
    openAiCompatibleApiKey:
      typeof settings.openAiCompatibleApiKey === "string" ? settings.openAiCompatibleApiKey : "",
    openAiCompatibleBaseUrl,
    googlePlacesApiKey: typeof settings.googlePlacesApiKey === "string" ? settings.googlePlacesApiKey : "",
    searchProvider,
    llmModel,
    localBusinessDefaultLocation: typeof settings.localBusinessDefaultLocation === "string" ? settings.localBusinessDefaultLocation : "",
    requestTimeoutMs: typeof settings.requestTimeoutMs === "number" ? settings.requestTimeoutMs : 45000,
    maxSearchResults,
    searchDateRange,
    searchSort,
    theme: settings.theme === "dark" || settings.theme === "system" ? settings.theme : "light",
    enableAiScoring: settings.enableAiScoring === true,
  };
}

export function sanitizeAppState(state: AppState, codexModels = fallbackCodexModelOptions): AppState {
  const savedSearchIdsByLegacyKey = new Map<string, string>();
  const sortedSearchRuns = [...state.searchRuns].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  for (const run of sortedSearchRuns) {
    if (run.savedSearchId) continue;
    const legacyKey = `${run.campaignId}:${run.originalPrompt.trim().toLowerCase()}`;
    if (!savedSearchIdsByLegacyKey.has(legacyKey)) savedSearchIdsByLegacyKey.set(legacyKey, run.id);
  }

  return {
    ...state,
    campaigns: state.campaigns.map((campaign) => ({
      ...campaign,
      type: isCampaignType(campaign.type) ? campaign.type : defaultCampaignType,
      facebookCaptureMode: normalizeFacebookCaptureMode((campaign as { facebookCaptureMode?: unknown }).facebookCaptureMode),
      allowRedditBroadFallback: (campaign as { allowRedditBroadFallback?: unknown }).allowRedditBroadFallback === true,
      localLeadFilters: normalizeLocalLeadFilters(campaign.localLeadFilters),
      replyTemplates: sanitizeReplyTemplates((campaign as { replyTemplates?: unknown }).replyTemplates),
      searchSuggestions: sanitizeSearchSuggestions(campaign.searchSuggestions || []),
    })),
    opportunities: state.opportunities.map((opportunity) => ({
      ...opportunity,
      contentKind: normalizeOpportunityContentKind((opportunity as { contentKind?: unknown }).contentKind),
    })),
    threadSnapshots: state.threadSnapshots.map((snapshot) => ({
      ...snapshot,
      contentKind: normalizeOpportunityContentKind((snapshot as { contentKind?: unknown }).contentKind),
    })),
    localLeadProfiles: (state.localLeadProfiles || []).filter((profile) =>
      state.opportunities.some((opportunity) => opportunity.id === profile.opportunityId),
    ),
    settings: sanitizeSettings(state.settings, codexModels),
    searchRuns: state.searchRuns.map((run) => {
      const legacyKey = `${run.campaignId}:${run.originalPrompt.trim().toLowerCase()}`;
      return {
        ...run,
        savedSearchId: run.savedSearchId || savedSearchIdsByLegacyKey.get(legacyKey) || run.id,
        syncOnStart: (run as { syncOnStart?: unknown }).syncOnStart === true,
        debugTrace: sanitizeDebugTrace((run as { debugTrace?: unknown }).debugTrace),
      };
    }),
    llmRuns: state.llmRuns.filter(
      (run) => isProviderKind(run.provider) && run.operation !== "scoreOpportunityFallback",
    ),
  };
}

export function normalizeSettingsUpdate(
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
    if (provider !== previousProvider && !next.llmModel && provider !== "codex") {
      normalized.llmModel = defaultModelForProvider(provider);
    }
    const defaultCompatibleBaseUrl = defaultCompatibleBaseUrlForProvider(provider);
    if (provider !== previousProvider && defaultCompatibleBaseUrl && !next.openAiCompatibleBaseUrl) {
      normalized.openAiCompatibleBaseUrl = defaultCompatibleBaseUrl;
    }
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
      normalized.searchProvider = "api_search";
    }
  }

  return normalized;
}
