import type { AppSettings, Campaign, SearchResult } from "../types";
import { debugLog, debugWarn } from "../lib/debug";
import { searchResultDedupeKey } from "../lib/searchResultKeys";
import { enabledSources } from "../lib/searchSourceContext";
import type { SearchProvider } from "./interfaces";
import { CodexWebSearchProvider } from "./codexWebSearchProvider";
import { ApiSearchProvider } from "./realSearchProvider";

const apiOnlySources = new Set(["reddit", "hacker_news", "stackoverflow", "google_places"]);

export class HybridSearchProvider implements SearchProvider {
  id = "agent-search";
  private debugSnapshot: unknown;
  private agentSearch: CodexWebSearchProvider;
  private apiSearch: ApiSearchProvider;

  constructor(private settings: AppSettings) {
    this.agentSearch = new CodexWebSearchProvider(settings);
    this.apiSearch = new ApiSearchProvider(settings);
  }

  getDebugSnapshot() {
    return this.debugSnapshot;
  }

  private fallbackQueries(query: string) {
    const lines = query
      .split(/\r?\n/)
      .map((item) => item.trim())
      .filter(Boolean);
    const queryIdeas = lines
      .filter((line) => line.startsWith("- "))
      .map((line) => line.replace(/^-\s+/, "").trim())
      .filter(Boolean);
    const userPrompt = lines
      .find((line) => line.toLowerCase().startsWith("user prompt:"))
      ?.replace(/^user prompt:\s*/i, "")
      .trim();
    return Array.from(new Set([userPrompt, ...queryIdeas, query].filter((item): item is string => Boolean(item)))).slice(0, 10);
  }

  private addUniqueResults(target: SearchResult[], seen: Set<string>, results: SearchResult[]) {
    for (const result of results) {
      const key = searchResultDedupeKey(result);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      target.push(result);
    }
  }

  private shouldTryAgentSearch(apiResultCount: number, targetResultCount: number, campaign?: Campaign) {
    const sources = enabledSources(campaign);
    const hasAgentOnlySource = sources.some((source) => !apiOnlySources.has(source));
    return apiResultCount < targetResultCount || hasAgentOnlySource;
  }

  async search(query: string, campaign?: Campaign): Promise<SearchResult[]> {
    const attempts: Array<{ provider: string; resultCount: number; skipped?: string; error?: string }> = [];
    const apiSnapshots: Array<{ query: string; snapshot: unknown; resultCount: number }> = [];
    const fallbackQueries = this.fallbackQueries(query);
    const targetResultCount = Math.max(this.settings.maxSearchResults || 18, 1);
    const results: SearchResult[] = [];
    const seenResults = new Set<string>();
    const sources = enabledSources(campaign);
    const hasApiSource = sources.some((source) => apiOnlySources.has(source));

    if (hasApiSource) {
      for (const fallbackQuery of fallbackQueries) {
        const apiResults = await this.apiSearch.search(fallbackQuery, campaign);
        apiSnapshots.push({
          query: fallbackQuery,
          resultCount: apiResults.length,
          snapshot: this.apiSearch.getDebugSnapshot?.(),
        });
        this.addUniqueResults(results, seenResults, apiResults);
        if (results.length >= targetResultCount) break;
      }
      attempts.push({ provider: this.apiSearch.id, resultCount: results.length });
    } else {
      attempts.push({
        provider: this.apiSearch.id,
        resultCount: 0,
        skipped: "No enabled sources are covered by API search.",
      });
    }

    const apiResultCount = results.length;
    const needsAgentSearch = this.shouldTryAgentSearch(apiResultCount, targetResultCount, campaign);
    const manualOnlySources = sources.filter((source) => !apiOnlySources.has(source));
    let agentSnapshot: unknown;

    if (needsAgentSearch) {
      if (typeof window !== "undefined" && window.__TAURI_INTERNALS__) {
        try {
          const agentResults = await this.agentSearch.search(query, campaign);
          attempts.push({ provider: this.agentSearch.id, resultCount: agentResults.length });
          agentSnapshot = this.agentSearch.getDebugSnapshot?.();
          this.addUniqueResults(results, seenResults, agentResults);
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          debugWarn("Codex web search supplement failed after API search", message);
          attempts.push({ provider: this.agentSearch.id, resultCount: 0, error: message });
        }
      } else {
        attempts.push({
          provider: this.agentSearch.id,
          resultCount: 0,
          skipped: "Desktop Codex web search is not available in browser preview.",
        });
      }
    } else {
      attempts.push({
        provider: this.agentSearch.id,
        resultCount: 0,
        skipped: "API search returned enough results.",
      });
    }

    const strategy = needsAgentSearch ? "api_first_with_codex_supplement" : "api_first";
    this.debugSnapshot = {
      strategy,
      attempts,
      apiQueries: fallbackQueries,
      apiSnapshots,
      targetResultCount,
      manualOnlySources,
      agentSnapshot,
    };
    debugLog("Hybrid search finished", { attempts });
    return this.normalizeResults(results).slice(0, targetResultCount);
  }

  normalizeResults(results: SearchResult[]): SearchResult[] {
    const seen = new Set<string>();
    return results.filter((result) => {
      const key = searchResultDedupeKey(result);
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }
}
