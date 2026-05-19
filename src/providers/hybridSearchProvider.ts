import type { AppSettings, Campaign, SearchResult } from "../types";
import { debugLog, debugWarn } from "../lib/debug";
import { normalizeDiscussionUrl } from "../lib/discussionUrls";
import type { SearchProvider } from "./interfaces";
import { CodexWebSearchProvider } from "./codexWebSearchProvider";
import { ApiSearchProvider } from "./realSearchProvider";

export class HybridSearchProvider implements SearchProvider {
  id = "agent-search";
  private debugSnapshot: unknown;
  private agentSearch: CodexWebSearchProvider;
  private apiSearch: ApiSearchProvider;

  constructor(settings: AppSettings) {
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

  async search(query: string, campaign?: Campaign): Promise<SearchResult[]> {
    const attempts: Array<{ provider: string; resultCount: number; skipped?: string; error?: string }> = [];

    if (typeof window !== "undefined" && window.__TAURI_INTERNALS__) {
      try {
        const agentResults = await this.agentSearch.search(query, campaign);
        attempts.push({ provider: this.agentSearch.id, resultCount: agentResults.length });
        if (agentResults.length) {
          this.debugSnapshot = {
            strategy: "agent_first",
            attempts,
            active: this.agentSearch.getDebugSnapshot?.(),
          };
          return this.normalizeResults(agentResults);
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        debugWarn("Agent search failed, falling back to source APIs", message);
        attempts.push({ provider: this.agentSearch.id, resultCount: 0, error: message });
      }
    } else {
      attempts.push({
        provider: this.agentSearch.id,
        resultCount: 0,
        skipped: "Desktop Codex web search is not available in browser preview.",
      });
    }

    const fallbackQueries = this.fallbackQueries(query);
    const apiResults = (
      await Promise.all(fallbackQueries.map((fallbackQuery) => this.apiSearch.search(fallbackQuery, campaign)))
    ).flat();
    attempts.push({ provider: this.apiSearch.id, resultCount: apiResults.length });
    this.debugSnapshot = {
      strategy: "api_fallback",
      attempts,
      active: this.apiSearch.getDebugSnapshot?.(),
    };
    debugLog("Hybrid search finished", { attempts });
    return this.normalizeResults(apiResults);
  }

  normalizeResults(results: SearchResult[]): SearchResult[] {
    const seen = new Set<string>();
    return results.filter((result) => {
      const key = normalizeDiscussionUrl(result.url || result.title);
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }
}
