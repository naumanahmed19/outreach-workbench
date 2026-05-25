import type { AppSettings, Campaign, SearchDateRange, SearchResult, SearchSource } from "../types";
import type { SearchProvider } from "./interfaces";
import { defaultSearchSources } from "../data/defaults";
import { debugLog, debugWarn } from "../lib/debug";
import { canonicalizeDiscussionUrl } from "../lib/discussionUrls";
import { searchResultDedupeKey } from "../lib/searchResultKeys";
import { sourceTargetLabels, sourceTargetsForSource } from "../lib/sourceTargets";
import type { JsonRequestOptions } from "./httpClient";
import { requestJson } from "./httpClient";
import { GooglePlacesProvider } from "./googlePlacesProvider";

interface HnHit {
  title?: string;
  story_title?: string;
  url?: string;
  story_url?: string;
  objectID: string;
  author?: string;
  points?: number;
  num_comments?: number;
  created_at?: string;
  story_text?: string;
  comment_text?: string;
}

interface HnResponse {
  hits?: HnHit[];
}

interface StackExchangeItem {
  title: string;
  link: string;
  owner?: { display_name?: string };
  tags?: string[];
  answer_count?: number;
  score?: number;
  last_activity_date?: number;
  creation_date?: number;
  excerpt?: string;
}

interface StackExchangeResponse {
  items?: StackExchangeItem[];
}

interface RedditChild {
  data?: {
    title?: string;
    permalink?: string;
    subreddit_name_prefixed?: string;
    author?: string;
    num_comments?: number;
    score?: number;
    created_utc?: number;
    selftext?: string;
  };
}

interface RedditResponse {
  data?: { children?: RedditChild[] };
}

interface RedditUrlCandidate {
  primaryUrl: string;
  fallbackUrl?: string;
}

function decodeHtml(value: string) {
  const textarea = document.createElement("textarea");
  textarea.innerHTML = value;
  return textarea.value.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

function ageLabelFromDate(date?: string | number) {
  const time = typeof date === "number" ? date * 1000 : date ? Date.parse(date) : Date.now();
  const diffHours = Math.max(1, Math.round((Date.now() - time) / 36e5));
  if (diffHours < 24) return `${diffHours}h`;
  const days = Math.round(diffHours / 24);
  return `${days}d`;
}

function enabledSources(campaign?: Campaign): SearchSource[] {
  return campaign?.enabledSearchSources?.length ? campaign.enabledSearchSources : defaultSearchSources;
}

function campaignSubreddits(campaign?: Campaign) {
  return [
    ...(campaign?.targetCommunities || []),
    ...sourceTargetsForSource(campaign, "reddit").map((target) => target.label),
  ]
    .map((community) => community.trim())
    .map((community) => {
      const match = community.match(/^\/?r\/([A-Za-z0-9_]+)$/i);
      return match?.[1];
    })
    .filter((subreddit): subreddit is string => Boolean(subreddit));
}

function querySubreddits(query: string) {
  const matches = Array.from(
    query.matchAll(/(?:site:)?(?:https?:\/\/)?(?:www\.)?reddit\.com\/r\/([A-Za-z0-9_]+)/gi),
  )
    .map((match) => match[1])
    .concat(Array.from(query.matchAll(/\br\/([A-Za-z0-9_]+)\b/gi)).map((match) => match[1]));
  return Array.from(new Set(matches.filter(Boolean)));
}

function inferredSubreddits(query: string, campaign?: Campaign) {
  const context = [
    query,
    campaign?.name,
    campaign?.description,
    ...(campaign?.targetTopics || []),
    ...(campaign?.positiveSignals || []),
    ...sourceTargetLabels(campaign),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  const subreddits: string[] = [];

  if (/\b(nurs|nurse|nurses|nursing|nhs|band\s*[2-8]|midwife|midwives|healthcare)\b/i.test(context)) {
    subreddits.push("NursingUK", "nhs", "AskUK", "UKJobs", "nursing");
  }

  if (/\b(uk|england|scotland|wales|britain|british|london|manchester|birmingham)\b/i.test(context)) {
    subreddits.push("AskUK", "UKJobs", "UKPersonalFinance", "personalfinance");
  }

  if (/\b(salary|pay|wage|take home|take-home|income|cost of living|tax|hourly|annual)\b/i.test(context)) {
    subreddits.push("UKJobs", "UKPersonalFinance", "personalfinance", "cscareerquestionsEU");
  }

  return Array.from(new Set(subreddits));
}

function searchApiQuery(query: string) {
  return query
    .replace(/(?:site:)?(?:https?:\/\/)?(?:www\.)?reddit\.com\/r\/[A-Za-z0-9_]+/gi, " ")
    .replace(/(?:site:)?(?:https?:\/\/)?(?:www\.)?(?:reddit\.com|news\.ycombinator\.com|stackoverflow\.com)\b/gi, " ")
    .replace(/\b(?:site|inurl|intitle):\S+/gi, " ")
    .replace(/\bOR\b/gi, " ")
    .replace(/\br\/[A-Za-z0-9_]+\b/gi, " ")
    .replace(/["()[\]{}]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function uniqueValues(values: string[]) {
  return Array.from(new Set(values.map((value) => value.trim()).filter(Boolean)));
}

function compactQueryTerm(value: string) {
  return value
    .replace(/[.*+?^${}()|[\]\\]/g, " ")
    .replace(/["'`]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function inferredRedditQueryVariants(query: string) {
  const lowerQuery = query.toLowerCase();
  const variants: string[] = [];

  if (/(nurs|nhs|band\s*[2-8]|midwife)/i.test(lowerQuery)) {
    variants.push("UK nursing salary take home pay", "NHS nurse band 5 pay", "UK nurse private NHS salary");
  }

  if (/(take home|take-home|net pay|after tax)/i.test(lowerQuery)) {
    variants.push("take home pay UK salary");
  }

  return variants;
}

function campaignRedditQueryVariants(campaign?: Campaign) {
  if (!campaign) return [];
  const terms = campaign.targetTopics.map(compactQueryTerm).filter((term) => term.length > 1);
  const levels = terms.flatMap((term) =>
    Array.from(term.matchAll(/\b(?:A1|A2|B1|B2|C1|C2|NT2)\b/gi)).map((match) => match[0].toUpperCase()),
  );
  return uniqueValues([...terms, ...levels]);
}

function redditQueryVariants(query: string, campaign?: Campaign) {
  const cleaned = searchApiQuery(query) || query;
  const stopWords = new Set(["discussion", "reddit", "forum", "people", "looking", "asking", "help", "need", "needs"]);
  const words = cleaned.split(/\s+/).filter(Boolean);
  const compact = words.filter((word) => !stopWords.has(word.toLowerCase())).join(" ");
  const focused = words
    .filter((word) =>
      /salary|pay|income|tax|calculator|cost|living|usa|us|uk|netherlands|hourly|annual|nurs|nhs|band|takehome|take-home|private|dutch|inburgering|inburgeringsexamen|nt2|nederlands|taal|exam|examen|a2|b1|b2|spreken|schrijven|lezen|luisteren|knm|pvt/i.test(
        word,
      ),
    )
    .join(" ");

  return uniqueValues([
    cleaned.length <= 120 ? cleaned : "",
    compact.length <= 120 ? compact : "",
    focused,
    ...inferredRedditQueryVariants(cleaned),
    ...campaignRedditQueryVariants(campaign),
  ].filter((value) => value.trim().length > 1));
}

type EffectiveDateRange = SearchDateRange;

function campaignDateRange(settings: AppSettings, _campaign?: Campaign): EffectiveDateRange {
  return settings.searchDateRange || "year";
}

function redditSearchRange(settings: AppSettings, campaign?: Campaign) {
  return campaignDateRange(settings, campaign);
}

function redditSearchSort(settings: AppSettings) {
  if (settings.searchSort === "latest") return "new";
  if (settings.searchSort === "activity") return "comments";
  return "relevance";
}

function searchLimit(settings: AppSettings, fallback = 18) {
  return Math.min(Math.max(settings.maxSearchResults || fallback, 1), 50);
}

function sinceUnix(settings: AppSettings, campaign?: Campaign) {
  const days: Record<EffectiveDateRange, number | undefined> = {
    day: 1,
    week: 7,
    month: 30,
    year: 365,
    all: undefined,
  };
  const rangeDays = days[campaignDateRange(settings, campaign)];
  return rangeDays ? Math.floor(Date.now() / 1000) - rangeDays * 86400 : undefined;
}

function redditSearchCandidatesForSettings(query: string, subreddits: string[], settings: AppSettings, campaign?: Campaign): RedditUrlCandidate[] {
  const encoded = encodeURIComponent(query);
  const redditTimeRange = redditSearchRange(settings, campaign);
  const redditSort = redditSearchSort(settings);
  const limit = Math.min(searchLimit(settings), subreddits.length ? 12 : 25);
  if (!subreddits.length) {
    return [
      {
        primaryUrl: `https://api.reddit.com/search?q=${encoded}&sort=${redditSort}&t=${redditTimeRange}&limit=${limit}&raw_json=1`,
        fallbackUrl: `https://www.reddit.com/search.json?q=${encoded}&sort=${redditSort}&t=${redditTimeRange}&limit=${limit}&raw_json=1`,
      },
    ];
  }

  return subreddits.map((subreddit) => ({
    primaryUrl: `https://api.reddit.com/r/${encodeURIComponent(subreddit)}/search?q=${encoded}&restrict_sr=1&sort=${redditSort}&t=${redditTimeRange}&limit=${limit}&raw_json=1`,
    fallbackUrl: `https://www.reddit.com/r/${encodeURIComponent(subreddit)}/search.json?q=${encoded}&restrict_sr=1&sort=${redditSort}&t=${redditTimeRange}&limit=${limit}&raw_json=1`,
  }));
}

function redditLatestCandidatesForSettings(subreddits: string[], settings: AppSettings): RedditUrlCandidate[] {
  const limit = Math.min(searchLimit(settings), 25);
  return subreddits.map((subreddit) => ({
    primaryUrl: `https://api.reddit.com/r/${encodeURIComponent(subreddit)}/new?limit=${limit}&raw_json=1`,
    fallbackUrl: `https://www.reddit.com/r/${encodeURIComponent(subreddit)}/new.json?limit=${limit}&raw_json=1`,
  }));
}

function uniqueRedditCandidates(candidates: RedditUrlCandidate[]) {
  const seen = new Set<string>();
  return candidates.filter((candidate) => {
    const key = `${candidate.primaryUrl}|${candidate.fallbackUrl || ""}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function redditChildKey(child: RedditChild) {
  const data = child.data;
  return data?.permalink || [data?.subreddit_name_prefixed, data?.title].filter(Boolean).join(":");
}

async function safeSource<T>(label: string, source: () => Promise<T[]>): Promise<T[]> {
  try {
    const results = await source();
    debugLog(`${label} source returned`, { count: results.length });
    return results;
  } catch (error) {
    debugWarn(`${label} source failed`, error instanceof Error ? error.message : error);
    return [];
  }
}

function searchRequestOptions(timeoutMs: number, headers?: Record<string, string>): JsonRequestOptions {
  return {
    timeoutMs: Math.min(Math.max(timeoutMs || 12000, 3000), 12000),
    useDevProxy: true,
    headers: headers || {
      Accept: "application/json,text/plain,*/*",
    },
  };
}

function redditRequestOptions(timeoutMs: number): JsonRequestOptions {
  return searchRequestOptions(timeoutMs, {
    Accept: "application/json,text/plain,*/*",
    "Accept-Language": "en-US,en;q=0.9",
    "Cache-Control": "no-cache",
    Pragma: "no-cache",
    Referer: "https://www.reddit.com/",
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36",
  });
}

export class ApiSearchProvider implements SearchProvider {
  id = "api-search";
  private static redditResponseCache = new Map<string, { createdAt: number; promise: Promise<RedditChild[]> }>();
  private debugSnapshot: unknown;

  constructor(private settings: AppSettings) {}

  getDebugSnapshot() {
    return this.debugSnapshot;
  }

  async search(query: string, campaign?: Campaign): Promise<SearchResult[]> {
    const sources = new Set(enabledSources(campaign));
    const sourceCalls: Array<Promise<SearchResult[]>> = [];
    const googlePlacesSnapshots: unknown[] = [];

    debugLog("Real search started", {
      query,
      cleanedQuery: searchApiQuery(query) || query,
      sources: Array.from(sources),
      campaign: campaign?.name,
      campaignCommunities: campaign?.targetCommunities,
      sourceTargets: campaign?.sourceTargets,
      campaignFreshnessWindow: campaign?.freshnessWindow,
      oldThreadBehavior: campaign?.oldThreadBehavior,
    });
    this.debugSnapshot = {
      request: {
        query,
        cleanedQuery: searchApiQuery(query) || query,
        sources: Array.from(sources),
        maxSearchResults: this.settings.maxSearchResults,
        searchDateRange: this.settings.searchDateRange,
        campaignFreshnessWindow: campaign?.freshnessWindow,
        oldThreadBehavior: campaign?.oldThreadBehavior,
        searchSort: this.settings.searchSort,
        campaign: campaign?.name,
        campaignCommunities: campaign?.targetCommunities,
        sourceTargets: campaign?.sourceTargets,
        manualOnlySources: Array.from(sources).filter((source) => source === "facebook_groups" || source === "custom_web"),
      },
    };

    if (sources.has("hacker_news")) sourceCalls.push(safeSource("Hacker News", () => this.searchHackerNews(query, campaign)));
    if (sources.has("stackoverflow")) sourceCalls.push(safeSource("Stack Overflow", () => this.searchStackExchange(query, campaign)));
    if (sources.has("reddit")) sourceCalls.push(safeSource("Reddit", () => this.searchReddit(query, campaign)));
    if (sources.has("google_places")) {
      sourceCalls.push((async () => {
        const places = new GooglePlacesProvider(this.settings);
        try {
          const results = await places.search(query, campaign);
          googlePlacesSnapshots.push(places.getDebugSnapshot?.());
          return results;
        } catch (error) {
          googlePlacesSnapshots.push({
            error: error instanceof Error ? error.message : String(error),
            snapshot: places.getDebugSnapshot?.(),
          });
          debugWarn("Google Places source failed", error instanceof Error ? error.message : error);
          return [];
        }
      })());
    }
    if (sources.has("facebook_groups") || sources.has("custom_web")) {
      debugLog("Manual/custom sources skipped by API provider", {
        facebookGroups: sources.has("facebook_groups"),
        customWeb: sources.has("custom_web"),
        reason: "Use Codex/agent search or add source targets in campaign settings.",
      });
    }

    const results = this.normalizeResults((await Promise.all(sourceCalls)).flat()).slice(
      0,
      searchLimit(this.settings),
    );
    debugLog("Real search normalized results", {
      query,
      count: results.length,
      sample: results.slice(0, 3).map((result) => ({
        title: result.title,
        source: result.source,
        community: result.community,
        url: result.url,
      })),
    });
    this.debugSnapshot = {
      ...(this.debugSnapshot as object),
      response: {
        resultCount: results.length,
        googlePlacesSnapshots,
        sample: results.slice(0, 5).map((result) => ({
          title: result.title,
          source: result.source,
          community: result.community,
          url: result.url,
        })),
      },
    };

    return results;
  }

  normalizeResults(results: SearchResult[]): SearchResult[] {
    const seen = new Set<string>();
    return results.map((result) => {
      const canonical = canonicalizeDiscussionUrl(result.url);
      return canonical
        ? {
            ...result,
            url: canonical.url,
            source: result.source || canonical.source,
            community: result.community || canonical.community,
          }
        : result;
    }).filter((result) => {
      const key = searchResultDedupeKey(result);
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  private async searchHackerNews(query: string, campaign?: Campaign): Promise<SearchResult[]> {
    const apiQuery = searchApiQuery(query) || query;
    const since = sinceUnix(this.settings, campaign);
    const endpoint = this.settings.searchSort === "latest" ? "search_by_date" : "search";
    const numericFilters = since ? `&numericFilters=${encodeURIComponent(`created_at_i>${since}`)}` : "";
    debugLog("Hacker News search request", { query, apiQuery, endpoint, since });
    const url = `https://hn.algolia.com/api/v1/${endpoint}?tags=story&hitsPerPage=${searchLimit(this.settings)}&query=${encodeURIComponent(apiQuery)}${numericFilters}`;
    const data = await requestJson<HnResponse>(url, searchRequestOptions(this.settings.requestTimeoutMs));
    return (data.hits || [])
      .filter((hit) => hit.title || hit.story_title)
      .map((hit) => ({
        title: decodeHtml(hit.title || hit.story_title || "Untitled Hacker News thread"),
        url: `https://news.ycombinator.com/item?id=${hit.objectID}`,
        source: "Hacker News",
        community: "Hacker News",
        authorOptional: hit.author,
        ageLabel: ageLabelFromDate(hit.created_at),
        activityLabel: `${hit.num_comments || 0} comments`,
        content: decodeHtml(
          hit.story_text ||
            hit.comment_text ||
            `${hit.points || 0} points on Hacker News.${hit.url || hit.story_url ? ` Submitted link: ${hit.url || hit.story_url}` : ""}`,
        ),
      }));
  }

  private async searchStackExchange(query: string, campaign?: Campaign): Promise<SearchResult[]> {
    const stackTargets = sourceTargetsForSource(campaign, "stackoverflow").flatMap((target) => target.tags?.length ? target.tags : [target.label]);
    const apiQuery = searchApiQuery([query, ...stackTargets.slice(0, 3)].join(" ")) || query;
    const since = sinceUnix(this.settings, campaign);
    const sort = this.settings.searchSort === "latest"
      ? "creation"
      : this.settings.searchSort === "activity"
        ? "activity"
        : "relevance";
    const fromDate = since ? `&fromdate=${since}` : "";
    debugLog("Stack Overflow search request", { query, apiQuery, sort, since });
    const url = `https://api.stackexchange.com/2.3/search/advanced?order=desc&sort=${sort}&site=stackoverflow&pagesize=${searchLimit(this.settings)}&q=${encodeURIComponent(apiQuery)}&filter=default${fromDate}`;
    const data = await requestJson<StackExchangeResponse>(url, searchRequestOptions(this.settings.requestTimeoutMs));
    return (data.items || []).map((item) => ({
      title: decodeHtml(item.title),
      url: item.link,
      source: "Stack Overflow",
      community: item.tags?.slice(0, 3).join(", ") || "stackoverflow",
      authorOptional: item.owner?.display_name,
      ageLabel: ageLabelFromDate(item.creation_date),
      activityLabel: `${item.answer_count || 0} answers`,
      content: decodeHtml(item.excerpt || `${item.score || 0} score. Tags: ${(item.tags || []).join(", ")}`),
    }));
  }

  private async searchReddit(query: string, campaign?: Campaign): Promise<SearchResult[]> {
    const apiQuery = searchApiQuery(query) || query;
    const queryVariants = redditQueryVariants(query, campaign).slice(0, 4);
    const subreddits = Array.from(
      new Set([...querySubreddits(query), ...inferredSubreddits(query, campaign), ...campaignSubreddits(campaign)]),
    );
    const allowBroadFallback = !subreddits.length || campaign?.allowRedditBroadFallback === true;
    const redditDebug: {
      apiQuery: string;
      queryVariants: string[];
      subreddits: string[];
      allowBroadFallback: boolean;
      attemptedUrls: string[];
      fetches: Array<{ url: string; count: number }>;
      cacheHits: Array<{ url: string; count: number }>;
      failures: Array<{ url: string; error: string }>;
      skippedCandidates: number;
      stopReason?: string;
    } = {
      apiQuery,
      queryVariants,
      subreddits,
      allowBroadFallback,
      attemptedUrls: [],
      fetches: [],
      cacheHits: [],
      failures: [],
      skippedCandidates: 0,
    };
    const fetchRedditChildren = async (url: string) => {
      redditDebug.attemptedUrls.push(url);
      const cached = ApiSearchProvider.redditResponseCache.get(url);
      if (cached && Date.now() - cached.createdAt < 30000) {
        try {
          const children = await cached.promise;
          redditDebug.cacheHits.push({ url, count: children.length });
          return { children, failed: false, error: "" };
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          ApiSearchProvider.redditResponseCache.delete(url);
          redditDebug.failures.push({ url, error: message });
          return { children: [], failed: true, error: message };
        }
      }

      const promise = requestJson<RedditResponse>(url, redditRequestOptions(this.settings.requestTimeoutMs))
        .then((data) => data.data?.children || []);
      ApiSearchProvider.redditResponseCache.set(url, { createdAt: Date.now(), promise });
      try {
        const children = await promise;
        redditDebug.fetches.push({ url, count: children.length });
        return { children, failed: false, error: "" };
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        ApiSearchProvider.redditResponseCache.delete(url);
        redditDebug.failures.push({ url, error: message });
        debugWarn(`Reddit fetch failed`, { url, error: message });
        return { children: [], failed: true, error: message };
      }
    };

    const fetchRedditCandidate = async (candidate: RedditUrlCandidate) => {
      const primary = await fetchRedditChildren(candidate.primaryUrl);
      if (!primary.failed || !candidate.fallbackUrl || /429|too many requests/i.test(primary.error)) {
        return primary.children;
      }
      const fallback = await fetchRedditChildren(candidate.fallbackUrl);
      return fallback.children;
    };

    const fetchRedditCandidates = async (
      candidates: RedditUrlCandidate[],
      targetCount: number,
      minimumCandidatesBeforeStop = 1,
    ) => {
      const results: RedditChild[] = [];
      const seen = new Set<string>();
      for (const [index, candidate] of candidates.entries()) {
        const children = await fetchRedditCandidate(candidate);
        for (const child of children) {
          const key = redditChildKey(child);
          if (!key || seen.has(key)) continue;
          seen.add(key);
          results.push(child);
        }
        if (results.length >= targetCount && index + 1 >= minimumCandidatesBeforeStop) {
          redditDebug.skippedCandidates += Math.max(0, candidates.length - index - 1);
          redditDebug.stopReason = `Reached ${targetCount} unique Reddit results.`;
          break;
        }
      }
      return results;
    };

    debugLog("Reddit search request", {
      query,
      apiQuery,
      queryVariants,
      subreddits,
      willUseBroadSearchIfRestrictedEmpty: allowBroadFallback,
    });
    const targetResultCount = searchLimit(this.settings);
    const firstPassCandidateLimit = Math.min(Math.max(targetResultCount, 6), 12);
    const fallbackCandidateLimit = Math.min(Math.max(Math.ceil(targetResultCount / 2), 4), 8);
    const latestCandidates = this.settings.searchSort === "latest" || this.settings.searchDateRange === "day"
      ? redditLatestCandidatesForSettings(subreddits, this.settings)
      : [];
    const restrictedCandidates = queryVariants
      .flatMap((variant) => redditSearchCandidatesForSettings(variant, subreddits, this.settings, campaign))
      .slice(0, firstPassCandidateLimit);
    const broadCandidates = allowBroadFallback
      ? queryVariants
        .flatMap((variant) => redditSearchCandidatesForSettings(variant, [], this.settings, campaign))
        .slice(0, 4)
      : [];
    const firstPassCandidates = uniqueRedditCandidates([
      ...(restrictedCandidates.length ? restrictedCandidates : broadCandidates),
    ]).slice(0, firstPassCandidateLimit);
    const firstPassMinimumCandidates = Math.min(Math.max(subreddits.length, 1), firstPassCandidates.length);

    const restrictedResults = await fetchRedditCandidates(
      firstPassCandidates,
      targetResultCount,
      firstPassMinimumCandidates,
    );
    debugLog("Reddit restricted/broad first pass", {
      query,
      apiQuery,
      restrictedCandidateCount: restrictedCandidates.length,
      latestCandidateCount: latestCandidates.length,
      resultCount: restrictedResults.length,
    });
    const fallbackCandidates = uniqueRedditCandidates([
      ...broadCandidates,
      ...latestCandidates,
    ]).slice(0, fallbackCandidateLimit);
    const results = restrictedResults.length
      ? restrictedResults
      : fallbackCandidates.length
        ? await fetchRedditCandidates(fallbackCandidates, targetResultCount)
        : [];

    const normalized = results
      .map((child) => child.data)
      .filter((item): item is NonNullable<typeof item> => Boolean(item?.title && item.permalink))
      .map((item) => ({
        title: decodeHtml(item.title || "Untitled Reddit thread"),
        url: `https://www.reddit.com${item.permalink}`,
        source: "Reddit",
        community: item.subreddit_name_prefixed || "Reddit",
        authorOptional: item.author,
        ageLabel: ageLabelFromDate(item.created_utc),
        activityLabel: `${item.num_comments || 0} comments`,
        content: decodeHtml(item.selftext || `${item.score || 0} score on Reddit.`),
      }));
    debugLog("Reddit normalized results", {
      query,
      apiQuery,
      count: normalized.length,
      sample: normalized.slice(0, 3).map((result) => ({
        title: result.title,
        community: result.community,
        url: result.url,
      })),
    });
    this.debugSnapshot = {
      ...(this.debugSnapshot as object),
      reddit: {
        ...redditDebug,
        rawCount: results.length,
        normalizedCount: normalized.length,
        sampleTitles: normalized.slice(0, 5).map((result) => result.title),
      },
    };
    return normalized;
  }
}
