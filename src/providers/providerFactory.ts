import type { AppSettings, Campaign } from "../types";
import { defaultSearchSources } from "../data/defaults";
import { defaultOpenAiModel } from "../data/appOptions";
import { sourceLabels } from "../lib/sourceTargets";
import { shouldUseGooglePlacesDirectApi } from "../searchSources";
import type { LLMProvider, SearchProvider } from "./interfaces";
import { CodexProvider } from "./codexProvider";
import { CodexWebSearchProvider } from "./codexWebSearchProvider";
import { FacebookAwareSearchProvider } from "./facebookAwareSearchProvider";
import { HybridSearchProvider } from "./hybridSearchProvider";
import { OpenCodeProvider } from "./openCodeProvider";
import { OpenAICompatibleProvider } from "./openAICompatibleProvider";
import { ApiSearchProvider } from "./realSearchProvider";

export function createLLMProvider(settings: AppSettings): LLMProvider {
  if (settings.provider === "codex") return new CodexProvider(settings);
  if (settings.provider === "opencode") return new OpenCodeProvider(settings);
  return new OpenAICompatibleProvider(settings);
}

export function createSearchProvider(settings: AppSettings, campaign?: Campaign): SearchProvider {
  const baseProvider =
    shouldUseGooglePlacesDirectApi(campaign)
      ? new ApiSearchProvider(settings)
      : settings.provider === "codex"
      ? new HybridSearchProvider(settings)
      : settings.searchProvider === "agent_search"
        ? new HybridSearchProvider(settings)
        : settings.searchProvider === "codex_web_search"
          ? new CodexWebSearchProvider(settings)
          : new ApiSearchProvider(settings);
  return new FacebookAwareSearchProvider(settings, baseProvider);
}

export function providerSummary(settings: AppSettings, campaign?: Campaign) {
  const llm =
    settings.provider === "codex"
      ? `Codex CLI${settings.llmModel && !settings.llmModel.includes(":") ? ` (${settings.llmModel})` : ""}`
      : settings.provider === "openai"
        ? `OpenAI API (${settings.llmModel || defaultOpenAiModel})`
      : settings.provider === "opencode"
        ? `OpenCode (${settings.llmModel || "default"})`
      : settings.provider === "ollama"
      ? `Ollama (${settings.llmModel || "llama3.1"})`
      : settings.provider === "lmstudio"
        ? `LM Studio (${settings.llmModel || "local-model"})`
        : `${settings.provider} (${settings.llmModel || "local-model"})`;
  const search = shouldUseGooglePlacesDirectApi(campaign)
    ? "Google Places API search"
    : settings.provider === "codex"
      ? "Agent search + API fallback"
      : settings.searchProvider === "codex_web_search"
        ? "Codex web search"
      : settings.searchProvider === "agent_search"
        ? "Agent search + API fallback"
      : "API source search";
  const sources = (campaign?.enabledSearchSources?.length ? campaign.enabledSearchSources : defaultSearchSources)
    .map((source) => source === "hacker_news" ? "HN" : sourceLabels[source] || source)
    .join(", ");
  return `${llm} / ${search}: ${sources}`;
}
