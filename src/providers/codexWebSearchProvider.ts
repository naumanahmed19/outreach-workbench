import type { AppSettings, Campaign, SearchResult } from "../types";
import { debugLog, debugWarn } from "../lib/debug";
import { canonicalizeDiscussionUrl, normalizeDiscussionUrl } from "../lib/discussionUrls";
import { enabledSources, enabledSourceLabels } from "../lib/searchSourceContext";
import { sourceTargetContext, sourceTargetsForSource } from "../lib/sourceTargets";
import type { SearchProvider } from "./interfaces";

interface CodexSearchResponse {
  results?: Array<{
    title?: string;
    url?: string;
    source?: string;
    community?: string;
    authorOptional?: string;
    ageLabel?: string;
    activityLabel?: string;
    content?: string;
  }>;
}

function stripFence(text: string) {
  return text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
}

function readString(value: unknown, key: string) {
  if (!value || typeof value !== "object") return "";
  const record = value as Record<string, unknown>;
  return typeof record[key] === "string" ? record[key].trim() : "";
}

function cleanUrl(url: string) {
  return url.trim().replace(/[)\].,;]+$/g, "");
}

function titleFromUrl(url: string) {
  const redditSlug = url.match(/\/comments\/[^/]+\/([^/?#]+)/i)?.[1];
  const stackSlug = url.match(/\/questions\/\d+\/([^/?#]+)/i)?.[1];
  const slug = redditSlug || stackSlug;
  if (slug) return decodeURIComponent(slug.replace(/[-_]+/g, " ")).trim();

  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "Untitled discussion";
  }
}

function sourceDetailsFromUrl(url: string, source?: string, community?: string) {
  const details = canonicalizeDiscussionUrl(url);
  if (details) {
    return {
      source: source || details.source,
      community: community || details.community,
    };
  }
  const lowerUrl = url.toLowerCase();
  const redditMatch = url.match(/reddit\.com\/r\/([A-Za-z0-9_]+)/i);
  if (redditMatch || lowerUrl.includes("redd.it/")) {
    return {
      source: source || "Reddit",
      community: community || (redditMatch ? `r/${redditMatch[1]}` : "Reddit"),
    };
  }
  if (lowerUrl.includes("news.ycombinator.com/item")) {
    return { source: source || "Hacker News", community: community || "Hacker News" };
  }
  if (lowerUrl.includes("stackoverflow.com/questions/")) {
    return { source: source || "Stack Overflow", community: community || "Stack Overflow" };
  }
  return { source: source || "Web", community: community || source || "Discussion" };
}

function isDiscussionUrl(url: string) {
  return Boolean(canonicalizeDiscussionUrl(url));
}

function resultFromItem(item: unknown): SearchResult | undefined {
  const url = cleanUrl(
    readString(item, "url") ||
      readString(item, "link") ||
      readString(item, "threadUrl") ||
      readString(item, "permalink"),
  );
  if (!/^https?:\/\//i.test(url) || !isDiscussionUrl(url)) return undefined;

  const explicitSource = readString(item, "source");
  const explicitCommunity = readString(item, "community");
  const details = sourceDetailsFromUrl(url, explicitSource, explicitCommunity);
  const canonical = canonicalizeDiscussionUrl(url);
  const title = readString(item, "title") || readString(item, "name") || canonical?.title || titleFromUrl(url);
  const content = readString(item, "content") || readString(item, "summary") || title;

  return {
    title,
    url: canonical?.url || url,
    source: details.source,
    community: details.community,
    authorOptional: readString(item, "authorOptional") || readString(item, "author") || undefined,
    ageLabel: readString(item, "ageLabel") || readString(item, "age") || "unknown",
    activityLabel: readString(item, "activityLabel") || readString(item, "activity") || "discussion",
    content,
  };
}

function tryParseJson(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    return undefined;
  }
}

function parseJsonPayload(text: string) {
  const direct = tryParseJson(text);
  if (direct) return direct;

  const objectStart = text.indexOf("{");
  const objectEnd = text.lastIndexOf("}");
  if (objectStart >= 0 && objectEnd > objectStart) {
    const objectPayload = tryParseJson(text.slice(objectStart, objectEnd + 1));
    if (objectPayload) return objectPayload;
  }

  const arrayStart = text.indexOf("[");
  const arrayEnd = text.lastIndexOf("]");
  if (arrayStart >= 0 && arrayEnd > arrayStart) {
    const arrayPayload = tryParseJson(text.slice(arrayStart, arrayEnd + 1));
    if (arrayPayload) return arrayPayload;
  }

  return undefined;
}

function parseStructuredResults(text: string) {
  const parsed = parseJsonPayload(text) as CodexSearchResponse | unknown[] | undefined;
  const items = Array.isArray(parsed) ? parsed : parsed?.results;
  return Array.isArray(items) ? items.map(resultFromItem).filter((result): result is SearchResult => Boolean(result)) : [];
}

function parseLinkedResults(text: string) {
  const results: SearchResult[] = [];
  const lines = text.split(/\r?\n/);
  const markdownLinkPattern = /\[([^\]]{3,220})\]\((https?:\/\/[^)\s]+)\)/gi;
  const bareUrlPattern = /https?:\/\/[^\s<>"']+/gi;

  for (const line of lines) {
    for (const match of line.matchAll(markdownLinkPattern)) {
      const url = cleanUrl(match[2]);
      const result = resultFromItem({
        title: match[1].replace(/\s+/g, " ").trim(),
        url,
        content: line.replace(markdownLinkPattern, "$1").replace(/\s+/g, " ").trim(),
      });
      if (result) results.push(result);
    }

    for (const match of line.matchAll(bareUrlPattern)) {
      const url = cleanUrl(match[0]);
      const title = line
        .replace(match[0], "")
        .replace(/^\s*[-*+\d.)\]]+\s*/, "")
        .replace(/\[[^\]]+\]\(\s*$/g, "")
        .replace(/\s+/g, " ")
        .trim();
      const result = resultFromItem({
        title: title || titleFromUrl(url),
        url,
        content: line.replace(/\s+/g, " ").trim(),
      });
      if (result) results.push(result);
    }
  }

  return results;
}

function parseCodexResults(text: string): SearchResult[] {
  const cleaned = stripFence(text);
  const structuredResults = parseStructuredResults(cleaned);
  if (structuredResults.length) return structuredResults;
  return parseLinkedResults(cleaned);
}

function sourceInstructions(campaign?: Campaign) {
  const sources = enabledSources(campaign);
  const customDomains = sourceTargetsForSource(campaign, "custom_web")
    .flatMap((target) => [target.url || target.label])
    .filter(Boolean);
  const facebookTargets = sourceTargetsForSource(campaign, "facebook_groups")
    .flatMap((target) => [target.url || target.label])
    .filter(Boolean);
  const domains = [
    sources.includes("reddit") ? "reddit.com" : "",
    sources.includes("hacker_news") ? "news.ycombinator.com" : "",
    sources.includes("stackoverflow") ? "stackoverflow.com" : "",
    sources.includes("facebook_groups") ? "facebook.com/groups" : "",
    sources.includes("custom_web") ? customDomains.join(", ") : "",
  ].filter(Boolean);

  const manualNotes = [
    sources.includes("facebook_groups")
      ? `Facebook Groups are manual/public targets. Use only public or web-search-visible group posts from these targets: ${facebookTargets.join(", ") || "saved Facebook group targets"}.`
      : "",
    sources.includes("custom_web")
      ? `Custom Web targets must be actual public forum/community thread URLs from these targets: ${customDomains.join(", ") || "saved custom targets"}.`
      : "",
  ].filter(Boolean);

  return [
    domains.length
      ? `Enabled sources: ${enabledSourceLabels(campaign)}. Search these discussion domains/targets only: ${domains.join(", ")}.`
      : "Prioritize public online discussion threads.",
    ...manualNotes,
  ].join("\n");
}

function codexModel(settings: AppSettings) {
  if (settings.provider !== "codex") return undefined;
  const model = settings.llmModel.trim();
  if (!model || model.includes(":") || model === "local-model") return undefined;
  return model;
}

const dateRangeLabels: Record<AppSettings["searchDateRange"] | Campaign["freshnessWindow"], string> = {
  day: "last 24 hours",
  week: "last 7 days",
  month: "last 30 days",
  quarter: "last 90 days",
  year: "last year",
  all: "all time",
};

function dateRangeInstruction(settings: AppSettings, campaign?: Campaign) {
  return dateRangeLabels[campaign?.freshnessWindow || settings.searchDateRange] || dateRangeLabels.year;
}

function campaignFreshnessInstruction(campaign?: Campaign) {
  return campaign ? dateRangeLabels[campaign.freshnessWindow] : "prefer recent threads";
}

function oldThreadBehaviorInstruction(campaign?: Campaign) {
  const labels: Record<Campaign["oldThreadBehavior"], string> = {
    hide: "do not return threads older than the campaign freshness window",
    lower_fit_score: "prefer fresh threads; older evergreen threads are acceptable only if clearly useful",
    mark_risk_high: "return older threads only when important, and flag them as risky in the content",
    allow_warn: "older evergreen threads are acceptable, but include their visible age",
  };
  return campaign ? labels[campaign.oldThreadBehavior] : "prefer recent threads";
}

function sortInstruction(settings: AppSettings) {
  const labels: Record<AppSettings["searchSort"], string> = {
    relevance: "best match to the outreach intent",
    latest: "newest threads first",
    activity: "threads with stronger recent activity first",
  };
  return labels[settings.searchSort] || labels.relevance;
}

function compactCampaignContext(campaign?: Campaign) {
  if (!campaign) return "No campaign selected.";
  return [
    `Campaign: ${campaign.name}`,
    campaign.targetAudience ? `Audience: ${campaign.targetAudience}` : "",
    campaign.targetTopics.length ? `Topics: ${campaign.targetTopics.join(", ")}` : "",
    campaign.positiveSignals.length ? `Good signals: ${campaign.positiveSignals.join(", ")}` : "",
    campaign.negativeSignals.length ? `Avoid: ${campaign.negativeSignals.join(", ")}` : "",
    campaign.excludedThreadPatterns.length ? `Exclude thread patterns: ${campaign.excludedThreadPatterns.join(", ")}` : "",
    sourceTargetContext(campaign) || (campaign.targetCommunities.length ? `Communities: ${campaign.targetCommunities.join(", ")}` : ""),
    `Freshness: ${campaignFreshnessInstruction(campaign)}`,
    `Old thread handling: ${oldThreadBehaviorInstruction(campaign)}`,
  ].filter(Boolean).join("\n");
}

function compactSearchIntent(query: string) {
  const lines = query
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const userPrompt = lines
    .find((line) => line.toLowerCase().startsWith("user prompt:"))
    ?.replace(/^user prompt:\s*/i, "")
    .trim();
  const queryIdeas = lines
    .filter((line) => line.startsWith("- "))
    .map((line) => line.replace(/^-\s+/, "").trim())
    .filter(Boolean)
    .slice(0, 8);

  return {
    intent: userPrompt || query,
    queryIdeas: queryIdeas.length ? queryIdeas : [userPrompt || query],
  };
}

export class CodexWebSearchProvider implements SearchProvider {
  id = "codex-web-search";
  private debugSnapshot: unknown;

  constructor(private settings: AppSettings) {}

  getDebugSnapshot() {
    return this.debugSnapshot;
  }

  async search(query: string, campaign?: Campaign): Promise<SearchResult[]> {
    if (!window.__TAURI_INTERNALS__) {
      throw new Error("Codex web search requires the Tauri desktop app.");
    }

    const { invoke } = await import("@tauri-apps/api/core");
    const searchIntent = compactSearchIntent(query);
    const prompt = `Use Codex web search to find real online discussion thread opportunities for a manual outreach assistant.

Search intent:
${searchIntent.intent}

Query ideas:
${searchIntent.queryIdeas.map((item) => `- ${item}`).join("\n")}

Campaign:
${compactCampaignContext(campaign)}

${sourceInstructions(campaign)}

Search options:
- Return up to ${this.settings.maxSearchResults || 12} results.
- Campaign freshness window: ${dateRangeInstruction(this.settings, campaign)}.
- Old thread handling: ${oldThreadBehaviorInstruction(campaign)}.
- Sort preference: ${sortInstruction(this.settings)}.

Rules:
- Return only actual discussion thread URLs, not a domain home page, search page, profile, or submitted external article.
- Every result must include a verified canonical thread URL. For Reddit, use post permalinks like https://www.reddit.com/r/{community}/comments/{id}/{slug}/.
- Do not return title-only results. If a promising title has no URL, search that exact title plus the source name and only include it when you find the actual thread URL.
- Use only the enabled source domains named above.
- Do not invent URLs or metadata. If activity or age is not visible, use "unknown".
- Keep results relevant to people asking for help, recommendations, templates, pay/salary comparisons, calculations, or practical advice.
- Avoid job ads, recruiter posts, explicit no-promotion contexts, and unrelated articles.
- Do not return threads matching the campaign's excluded thread patterns.
- Final posting is always manual; do not suggest auto-posting.

Return JSON that matches the requested schema. Include at most ${this.settings.maxSearchResults || 12} results. If no URL can be verified, return {"results":[]}.`;

    debugLog("Codex web search request", {
      query,
      campaign: campaign?.name,
      enabledSearchSources: campaign?.enabledSearchSources,
      sourceTargets: campaign?.sourceTargets,
    });
    this.debugSnapshot = {
      request: {
        intent: searchIntent.intent,
        queryIdeas: searchIntent.queryIdeas,
        campaign: campaign?.name,
        enabledSearchSources: campaign?.enabledSearchSources,
        sourceTargets: campaign?.sourceTargets,
        maxSearchResults: this.settings.maxSearchResults || 12,
        searchDateRange: this.settings.searchDateRange,
        campaignFreshnessWindow: campaign?.freshnessWindow,
        oldThreadBehavior: campaign?.oldThreadBehavior,
        searchSort: this.settings.searchSort,
        model: codexModel(this.settings) || "default",
      },
    };

    const output = await invoke<string>("run_codex_web_search", {
      prompt,
      model: codexModel(this.settings) || null,
      timeoutMs: Math.min(Math.max(this.settings.requestTimeoutMs || 60000, 30000), 60000),
    });

    debugLog("Codex web search raw output", output);
    try {
      const results = this.normalizeResults(parseCodexResults(output)).slice(0, this.settings.maxSearchResults || 12);
      this.debugSnapshot = {
        ...(this.debugSnapshot as object),
        response: {
          parsedCount: results.length,
          rawOutput: output,
          sampleTitles: results.slice(0, 5).map((result) => result.title),
        },
      };
      debugLog("Codex web search parsed results", {
        count: results.length,
        sample: results.slice(0, 3).map((result) => ({
          title: result.title,
          source: result.source,
          url: result.url,
        })),
      });
      return results;
    } catch (error) {
      debugWarn("Codex web search parse failed", error instanceof Error ? error.message : error);
      this.debugSnapshot = {
        ...(this.debugSnapshot as object),
        response: {
          parsedCount: 0,
          rawOutput: output,
          parseError: error instanceof Error ? error.message : String(error),
        },
      };
      return [];
    }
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
