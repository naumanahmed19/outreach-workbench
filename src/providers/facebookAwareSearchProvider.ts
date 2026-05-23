import type { AppSettings, Campaign, SearchResult, SearchSource } from "../types";
import { debugLog } from "../lib/debug";
import { normalizeFacebookCaptureMode } from "../lib/facebookCapture";
import { searchResultDedupeKey } from "../lib/searchResultKeys";
import type { SearchProvider } from "./interfaces";
import { FacebookGroupsPlaywrightProvider } from "./facebookGroupsPlaywrightProvider";

function withoutFacebookGroups(campaign?: Campaign): Campaign | undefined {
  if (!campaign?.enabledSearchSources?.includes("facebook_groups")) return campaign;
  const enabledSearchSources = campaign.enabledSearchSources.filter(
    (source): source is Exclude<SearchSource, "facebook_groups"> => source !== "facebook_groups",
  );
  return {
    ...campaign,
    enabledSearchSources,
  };
}

function hasNonFacebookSources(campaign?: Campaign) {
  if (!campaign?.enabledSearchSources?.length) return true;
  return campaign.enabledSearchSources.some((source) => source !== "facebook_groups");
}

export class FacebookAwareSearchProvider implements SearchProvider {
  id: string;
  private facebookSearch: FacebookGroupsPlaywrightProvider;
  private debugSnapshot: unknown;
  private facebookCaptureCache = new Map<string, Promise<SearchResult[]>>();

  constructor(
    settings: AppSettings,
    private baseSearch: SearchProvider,
  ) {
    this.id = baseSearch.id;
    this.facebookSearch = new FacebookGroupsPlaywrightProvider(settings);
  }

  getDebugSnapshot() {
    return this.debugSnapshot;
  }

  private facebookCacheKey(campaign: Campaign, query: string) {
    const targets = campaign.sourceTargets
      .filter((target) => target.enabled !== false && target.source === "facebook_groups")
      .map((target) => `${target.id}:${target.label}:${target.url || ""}`)
      .sort()
      .join("|");
    return `${campaign.id}:${normalizeFacebookCaptureMode(campaign.facebookCaptureMode)}:${query.trim().toLowerCase()}:${targets}`;
  }

  private captureFacebook(query: string, campaign?: Campaign) {
    if (!campaign?.enabledSearchSources?.includes("facebook_groups")) return Promise.resolve([]);
    const key = this.facebookCacheKey(campaign, query);
    const cached = this.facebookCaptureCache.get(key);
    if (cached) return cached;
    const promise = this.facebookSearch.search(query, campaign);
    this.facebookCaptureCache.set(key, promise);
    return promise;
  }

  async search(query: string, campaign?: Campaign): Promise<SearchResult[]> {
    const facebookResults = await this.captureFacebook(query, campaign);
    const baseCampaign = withoutFacebookGroups(campaign);
    const baseResults = hasNonFacebookSources(campaign)
      ? await this.baseSearch.search(query, baseCampaign)
      : [];
    const results = this.normalizeResults([...facebookResults, ...baseResults]);

    this.debugSnapshot = {
      strategy: "facebook_capture_plus_base",
      facebook: this.facebookSearch.getDebugSnapshot?.(),
      base: this.baseSearch.getDebugSnapshot?.(),
      response: {
        facebookCount: facebookResults.length,
        baseCount: baseResults.length,
        resultCount: results.length,
      },
    };
    debugLog("Facebook-aware search finished", this.debugSnapshot);
    return results;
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
