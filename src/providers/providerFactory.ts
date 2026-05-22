import type { AppSettings, Campaign } from "../types";
import { defaultSearchSources } from "../data/defaults";
import { sourceLabels } from "../lib/sourceTargets";
import { shouldUseGooglePlacesDirectApi } from "../searchSources";
import type { LLMProvider, SearchProvider } from "./interfaces";
import { CodexProvider } from "./codexProvider";
import { CodexWebSearchProvider } from "./codexWebSearchProvider";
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
  if (shouldUseGooglePlacesDirectApi(campaign)) return new ApiSearchProvider(settings);
  if (settings.provider === "codex") return new HybridSearchProvider(settings);
  if (settings.searchProvider === "agent_search") return new HybridSearchProvider(settings);
  if (settings.searchProvider === "codex_web_search") return new CodexWebSearchProvider(settings);
  return new ApiSearchProvider(settings);
}

export function providerSummary(settings: AppSettings, campaign?: Campaign) {
  const llm =
    settings.provider === "codex"
      ? `Codex CLI${settings.llmModel && !settings.llmModel.includes(":") ? ` (${settings.llmModel})` : ""}`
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
