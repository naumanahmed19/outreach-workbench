import type {
  AppState,
  Campaign,
  CampaignFreshnessWindow,
  LLMRun,
  OldThreadBehavior,
  Opportunity,
  PipelineProgressEvent,
  PipelineResult,
  SearchResult,
  ThreadSnapshot,
} from "../types";
import type { LLMProvider, SearchProvider } from "../providers/interfaces";
import { debugLog, debugWarn } from "./debug";
import { extractUrls, searchResultFromUrl } from "./discussionUrls";
import { applyRuleEffects, evaluateCampaignRules, evaluateGlobalRules } from "./rules";
import { searchSourceContext, sourceQueryTerms } from "./searchSourceContext";
import { sourceTargetContext, sourceTargetLabels } from "./sourceTargets";
import { compactText, createId, nowIso, uniqueStrings } from "./utils";

function campaignTraceContext(campaign: Campaign) {
  return {
    campaign: campaign.name,
    targetAudience: campaign.targetAudience,
    targetTopics: campaign.targetTopics,
    targetCommunities: campaign.targetCommunities,
    sourceTargets: campaign.sourceTargets,
    enabledSearchSources: campaign.enabledSearchSources,
    freshnessWindow: campaign.freshnessWindow,
    oldThreadBehavior: campaign.oldThreadBehavior,
    excludedThreadPatterns: campaign.excludedThreadPatterns,
  };
}

const freshnessWindowDays: Record<CampaignFreshnessWindow, number | undefined> = {
  day: 1,
  week: 7,
  month: 30,
  quarter: 90,
  year: 365,
  all: undefined,
};

const freshnessWindowLabels: Record<CampaignFreshnessWindow, string> = {
  day: "last 24 hours",
  week: "last 7 days",
  month: "last 30 days",
  quarter: "last 90 days",
  year: "last year",
  all: "any time",
};

const oldThreadBehaviorLabels: Record<OldThreadBehavior, string> = {
  hide: "hide old threads",
  lower_fit_score: "lower fit score for old threads",
  mark_risk_high: "mark old threads high risk",
  allow_warn: "allow old threads with a warning",
};

function compactQueryText(value: string) {
  return value
    .replace(/[.*+?^${}()|[\]\\]/g, " ")
    .replace(/["'`]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function shortPromptQuery(prompt: string) {
  const cleaned = compactQueryText(
    prompt
      .replace(/^find\s+(?:broader\s+related\s+)?(?:relevant\s+)?discussion\s+threads\s+for\s*/i, "")
      .replace(/\b(?:audience|topics|preferred source targets|exclude|freshness|old threads):.*$/i, ""),
  );
  const words = cleaned.split(/\s+/).filter(Boolean);
  return cleaned.length <= 90 && words.length <= 10 ? cleaned : "";
}

function topicLevelQueries(values: string[]) {
  return values.flatMap((value) => Array.from(value.matchAll(/\b(?:A1|A2|B1|B2|C1|C2|NT2)\b/gi)).map((match) => match[0].toUpperCase()));
}

function fallbackQueries(prompt: string, _enhancedPrompt: string, campaign: Campaign) {
  const promptQuery = shortPromptQuery(prompt.trim());
  const topics = campaign.targetTopics.map(compactQueryText).filter((topic) => topic.length > 1);
  const positiveSignals = campaign.positiveSignals
    .map(compactQueryText)
    .filter((signal) => signal.length > 2 && signal.length <= 60)
    .slice(0, 4);
  const targetLabels = sourceTargetLabels(campaign).map(compactQueryText).filter((target) => target.length > 1);
  const campaignName = compactQueryText(campaign.name);

  return uniqueStrings([
    promptQuery,
    ...topics,
    ...topicLevelQueries([...campaign.targetTopics, campaign.name, prompt]),
    ...positiveSignals,
    ...targetLabels.slice(0, 3),
    campaignName,
    `${campaignName} discussion`,
    ...sourceQueryTerms(campaign).slice(0, 3).map((term) => [topics[0] || campaignName, term].filter(Boolean).join(" ")),
  ].filter(Boolean)).slice(0, 8);
}

function searchBrief(prompt: string, campaign: Campaign) {
  const userPrompt = prompt.trim() || "Run this campaign using its saved audience, topics, signals, sources, and communities.";
  const lines = [
    `User prompt: ${userPrompt}`,
    `Campaign: ${campaign.name}`,
    campaign.targetAudience ? `Target audience: ${campaign.targetAudience}` : "",
    campaign.targetTopics.length ? `Target topics: ${campaign.targetTopics.join(", ")}` : "",
    campaign.positiveSignals.length ? `Positive signals: ${campaign.positiveSignals.join(", ")}` : "",
    campaign.negativeSignals.length ? `Avoid: ${campaign.negativeSignals.join(", ")}` : "",
    campaign.excludedThreadPatterns.length ? `Exclude thread patterns: ${campaign.excludedThreadPatterns.join(", ")}` : "",
    sourceTargetContext(campaign) ? `Source-specific targets:\n${sourceTargetContext(campaign)}` : "",
    `Freshness window: ${freshnessWindowLabels[campaign.freshnessWindow]}.`,
    `Old thread handling: ${oldThreadBehaviorLabels[campaign.oldThreadBehavior]}.`,
    `Selected sources: ${searchSourceContext(campaign)}`,
    "Return actual discussion threads only. Final posting is manual.",
  ].filter(Boolean);
  return lines.join("\n");
}

function normalizedExclusionPatterns(campaign: Campaign) {
  return uniqueStrings(campaign.excludedThreadPatterns.map((pattern) => pattern.trim().toLowerCase()))
    .filter((pattern) => pattern.length > 1);
}

function textForExclusion(result: SearchResult) {
  return `${result.title} ${result.community} ${result.source} ${result.url} ${result.content}`.toLowerCase();
}

function matchingExclusionPattern(result: SearchResult, patterns: string[]) {
  const text = textForExclusion(result);
  return patterns.find((pattern) => text.includes(pattern));
}

function applyCampaignExclusions(results: SearchResult[], campaign: Campaign) {
  const patterns = normalizedExclusionPatterns(campaign);
  if (!patterns.length) {
    return { results, hiddenCount: 0, patterns, hiddenSamples: [] as Array<{ title: string; pattern: string; url: string }> };
  }

  const kept: SearchResult[] = [];
  const hiddenSamples: Array<{ title: string; pattern: string; url: string }> = [];
  let hiddenCount = 0;

  for (const result of results) {
    const pattern = matchingExclusionPattern(result, patterns);
    if (pattern) {
      hiddenCount += 1;
      if (hiddenSamples.length < 5) hiddenSamples.push({ title: result.title, pattern, url: result.url });
      continue;
    }
    kept.push(result);
  }

  return { results: kept, hiddenCount, patterns, hiddenSamples };
}

function parseThreadAgeDays(ageLabel: string) {
  const lower = ageLabel.trim().toLowerCase();
  if (!lower || lower === "unknown" || lower === "imported") return undefined;
  if (/\b(now|today|just now|seconds?|secs?|minutes?|mins?)\b/.test(lower)) return 0;
  if (/\byesterday\b/.test(lower)) return 1;

  const unitMatch = lower.match(
    /(\d+(?:\.\d+)?)\s*(s|sec|secs|second|seconds|min|mins|minute|minutes|h|hr|hrs|hour|hours|d|day|days|w|wk|wks|week|weeks|mo|mos|month|months|y|yr|yrs|year|years)\b/,
  );
  if (unitMatch) {
    const value = Number(unitMatch[1]);
    const unit = unitMatch[2];
    if (unit.startsWith("s") || unit.startsWith("min")) return 0;
    if (unit === "h" || unit.startsWith("hr") || unit.startsWith("hour")) return Math.max(0, value / 24);
    if (unit === "d" || unit.startsWith("day")) return value;
    if (unit === "w" || unit.startsWith("wk") || unit.startsWith("week")) return value * 7;
    if (unit === "mo" || unit === "mos" || unit.startsWith("month")) return value * 30;
    if (unit === "y" || unit.startsWith("yr") || unit.startsWith("year")) return value * 365;
  }

  const parsedDate = Date.parse(ageLabel);
  if (!Number.isNaN(parsedDate)) {
    return Math.max(0, (Date.now() - parsedDate) / 864e5);
  }

  return undefined;
}

interface FreshnessEvaluation {
  stale: boolean;
  ageDays?: number;
  maxDays?: number;
  note?: string;
}

function evaluateFreshness(result: SearchResult, campaign: Campaign): FreshnessEvaluation {
  const maxDays = freshnessWindowDays[campaign.freshnessWindow];
  if (!maxDays) return { stale: false };
  const ageDays = parseThreadAgeDays(result.ageLabel);
  const stale = ageDays !== undefined && ageDays > maxDays;
  return {
    stale,
    ageDays,
    maxDays,
    note: stale
      ? `Thread age (${result.ageLabel}) is older than this campaign's ${freshnessWindowLabels[campaign.freshnessWindow]} window.`
      : undefined,
  };
}

function applyCampaignFreshness(results: SearchResult[], campaign: Campaign) {
  const evaluations = new Map<string, FreshnessEvaluation>();
  const kept: SearchResult[] = [];
  let staleCount = 0;
  let hiddenCount = 0;

  for (const result of results) {
    const evaluation = evaluateFreshness(result, campaign);
    evaluations.set(result.url || result.title, evaluation);
    if (evaluation.stale) staleCount += 1;
    if (evaluation.stale && campaign.oldThreadBehavior === "hide") {
      hiddenCount += 1;
      continue;
    }
    kept.push(result);
  }

  return {
    results: kept,
    evaluations,
    staleCount,
    hiddenCount,
    maxDays: freshnessWindowDays[campaign.freshnessWindow],
  };
}

function applyFreshnessEffects(
  base: ReturnType<typeof applyRuleEffects>,
  evaluation: FreshnessEvaluation | undefined,
  campaign: Campaign,
) {
  if (!evaluation?.stale) return base;
  const suggestedAction = `${evaluation.note} ${base.suggestedAction}`;

  if (campaign.oldThreadBehavior === "mark_risk_high") {
    return {
      ...base,
      riskScore: Math.max(base.riskScore, 72),
      riskLabel: "high" as const,
      suggestedAction,
    };
  }

  if (campaign.oldThreadBehavior === "lower_fit_score") {
    return {
      ...base,
      fitScore: Math.max(0, base.fitScore - 25),
      suggestedAction,
    };
  }

  return {
    ...base,
    suggestedAction,
  };
}

function countMatches(text: string, values: string[]) {
  return values
    .map((value) => value.trim())
    .filter((value) => value.length > 2)
    .filter((value) => text.includes(value.toLowerCase()));
}

function fastScoreOpportunity(
  result: Awaited<ReturnType<SearchProvider["search"]>>[number],
  campaign: Campaign,
): Awaited<ReturnType<LLMProvider["scoreOpportunity"]>> {
  const text = `${result.title} ${result.community} ${result.source} ${result.content}`.toLowerCase();
  const positiveMatches = countMatches(text, [
    ...campaign.targetTopics,
    ...campaign.positiveSignals,
    ...campaign.targetCommunities,
    ...sourceTargetLabels(campaign),
  ]);
  const negativeMatches = countMatches(text, [
    ...campaign.negativeSignals,
    ...campaign.blockedLinks,
    "job ad",
    "recruiter",
    "captcha",
    "no promotion",
    "no self-promo",
  ]);
  const sensitiveMatches = countMatches(text, ["legal advice", "medical advice", "tax advice", "financial advice", "guaranteed"]);
  const fitScore = Math.max(0, Math.min(100, 45 + positiveMatches.length * 9 - negativeMatches.length * 14));
  const riskScore = Math.max(0, Math.min(100, 12 + negativeMatches.length * 18 + sensitiveMatches.length * 16));
  const riskLabel = riskScore >= 55 ? "high" : riskScore >= 28 ? "medium" : "low";
  const matched = positiveMatches.slice(0, 4);

  return {
    summary: compactText(result.content || result.title, 240),
    matchReason: matched.length
      ? `Fast local ranking matched campaign signals: ${matched.join(", ")}.`
      : "Fast local ranking based on source result relevance and campaign context.",
    fitScore,
    riskScore,
    riskLabel,
    suggestedAction:
      riskLabel === "high"
        ? "Review manually and prefer a no-link reply or skip."
        : "Review manually and draft a helpful, non-promotional reply if the thread is a good fit.",
  };
}

async function safeSearch(search: SearchProvider, query: string, campaign: Campaign) {
  try {
    const results = await search.search(query, campaign);
    debugLog("Search query returned", {
      provider: search.id,
      query,
      resultCount: results.length,
      sampleTitles: results.slice(0, 3).map((result) => result.title),
    });
    return results;
  } catch (error) {
    debugWarn("Search query failed", {
      provider: search.id,
      query,
      error: error instanceof Error ? error.message : error,
    });
    return [];
  }
}

function emitProgress(
  onProgress: ((event: PipelineProgressEvent) => void) | undefined,
  event: PipelineProgressEvent,
) {
  onProgress?.(event);
}

export async function runAgentPipeline({
  prompt,
  campaign,
  state,
  llm,
  search,
  onProgress,
}: {
  prompt: string;
  campaign: Campaign;
  state: AppState;
  llm: LLMProvider;
  search: SearchProvider;
  onProgress?: (event: PipelineProgressEvent) => void;
}): Promise<PipelineResult> {
  const createdAt = nowIso();
  const effectivePrompt = prompt.trim() || `Campaign search: ${campaign.name}`;
  debugLog("Pipeline started", {
    prompt: effectivePrompt,
    campaign: campaign.name,
    llm: llm.id,
    search: search.id,
    enabledSearchSources: campaign.enabledSearchSources,
    freshnessWindow: campaign.freshnessWindow,
    oldThreadBehavior: campaign.oldThreadBehavior,
  });
  const enhancedPrompt = searchBrief(effectivePrompt, campaign);
  const allQueries = fallbackQueries(effectivePrompt, effectivePrompt, campaign);
  const visibleQueries = allQueries.slice(0, 8);
  const useCombinedAgentSearch = search.id === "codex-web-search" || search.id === "agent-search";
  const searchQueries =
    useCombinedAgentSearch
      ? [
          [
            enhancedPrompt,
            "",
            "Query ideas:",
            ...visibleQueries.map((query) => `- ${query}`),
          ].join("\n"),
        ]
      : allQueries.slice(0, 4);
  const importedUrlResults = search.normalizeResults(
    extractUrls(effectivePrompt)
      .map((url) => searchResultFromUrl(url, "Imported from the user's prompt."))
      .filter((result): result is NonNullable<typeof result> => Boolean(result)),
  );

  emitProgress(onProgress, {
    stage: "enhance_prompt",
    label: "Prepare brief",
    status: "complete",
    detail: "Campaign context ready",
    traceTitle: "Prepared campaign search brief",
    traceInput: {
      prompt,
      effectivePrompt,
      sourceContext: searchSourceContext(campaign),
      campaign: campaignTraceContext(campaign),
    },
    traceOutput: enhancedPrompt,
  });
  emitProgress(onProgress, {
    stage: "generate_queries",
    label: "Plan search",
    status: "complete",
    detail: useCombinedAgentSearch ? "1 campaign-aware request" : `${visibleQueries.length} local queries`,
    traceTitle: "Final query plan",
    traceOutput: {
      visibleQueries,
      searchRequests:
        useCombinedAgentSearch
          ? ["1 combined agent search request"]
          : searchQueries,
    },
  });
  debugLog("Pipeline final query list", searchQueries);
  const llmRuns: LLMRun[] = [];

  emitProgress(onProgress, {
    stage: "search_sources",
    label: "Search sources",
    status: "running",
    detail:
      useCombinedAgentSearch
        ? `1 combined request with ${visibleQueries.length} query ideas`
        : `${searchQueries.length} queries with ${search.id}`,
    traceTitle: "Starting source search",
    traceInput: {
      searchProvider: search.id,
      enabledSearchSources: campaign.enabledSearchSources,
      maxSearchResults: state.settings.maxSearchResults,
      searchDateRange: state.settings.searchDateRange,
      searchSort: state.settings.searchSort,
      campaignFreshnessWindow: campaign.freshnessWindow,
      oldThreadBehavior: campaign.oldThreadBehavior,
      queries: visibleQueries,
      requestCount: searchQueries.length,
      importedUrls: importedUrlResults.map((result) => result.url),
    },
  });
  if (importedUrlResults.length) {
    emitProgress(onProgress, {
      stage: "search_sources",
      label: "Import URLs",
      status: "complete",
      detail: `${importedUrlResults.length} pasted URL${importedUrlResults.length === 1 ? "" : "s"}`,
      traceTitle: "Imported pasted discussion URLs",
      traceOutput: importedUrlResults.map((result) => ({
        title: result.title,
        source: result.source,
        community: result.community,
        url: result.url,
      })),
    });
  }
  const rawBatches: SearchResult[][] = [];
  for (const [index, query] of searchQueries.entries()) {
    emitProgress(onProgress, {
      stage: "search_sources",
      label: "Search sources",
      status: "running",
      detail: `${index + 1}/${searchQueries.length} searching`,
      traceTitle: `Searching request ${index + 1}`,
      traceInput: useCombinedAgentSearch ? visibleQueries : query,
    });
    const results = await safeSearch(search, query, campaign);
    emitProgress(onProgress, {
      stage: "search_sources",
      label: "Search sources",
      status: "running",
      detail: `${index + 1}/${searchQueries.length} complete, ${results.length} results`,
      traceTitle: `Search request ${index + 1} returned`,
      traceOutput: {
        resultCount: results.length,
        sampleTitles: results.slice(0, 5).map((result) => result.title),
      },
      traceMeta: search.getDebugSnapshot?.(),
    });
    rawBatches.push(results);
  }
  const rawResults = [...importedUrlResults, ...rawBatches.flat()];
  emitProgress(onProgress, {
    stage: "search_sources",
    label: "Search sources",
    status: rawResults.length ? "complete" : "warning",
    detail: `${rawResults.length} raw results`,
    traceTitle: "Source search complete",
    traceOutput: {
      rawResultCount: rawResults.length,
      sourceCounts: rawResults.reduce<Record<string, number>>((counts, result) => {
        counts[result.source] = (counts[result.source] || 0) + 1;
        return counts;
      }, {}),
    },
  });
  emitProgress(onProgress, {
    stage: "deduplicate_results",
    label: "Deduplicate",
    status: "running",
    detail: "Normalizing thread URLs",
    traceTitle: "Deduplicating thread URLs",
    traceInput: { rawResultCount: rawResults.length },
  });
  const normalizedResults = search.normalizeResults(rawResults);
  emitProgress(onProgress, {
    stage: "deduplicate_results",
    label: "Deduplicate",
    status: "complete",
    detail: `${normalizedResults.length} unique results`,
    traceTitle: "Deduplication complete",
    traceOutput: {
      uniqueResultCount: normalizedResults.length,
      removedDuplicates: Math.max(0, rawResults.length - normalizedResults.length),
    },
  });
  const exclusions = applyCampaignExclusions(normalizedResults, campaign);
  emitProgress(onProgress, {
    stage: "deduplicate_results",
    label: "Exclude",
    status: exclusions.hiddenCount ? "warning" : "complete",
    detail: exclusions.patterns.length
      ? `${exclusions.hiddenCount} hidden by campaign filters`
      : "No exclusion filters",
    traceTitle: "Campaign exclusion filters applied",
    traceInput: {
      excludedThreadPatterns: campaign.excludedThreadPatterns,
      uniqueResultCount: normalizedResults.length,
    },
    traceOutput: {
      keptResultCount: exclusions.results.length,
      hiddenCount: exclusions.hiddenCount,
      hiddenSamples: exclusions.hiddenSamples,
    },
  });
  const freshness = applyCampaignFreshness(exclusions.results, campaign);
  const results = freshness.results;
  emitProgress(onProgress, {
    stage: "deduplicate_results",
    label: "Freshness",
    status: freshness.hiddenCount || freshness.staleCount ? "warning" : "complete",
    detail: freshness.maxDays
      ? `${freshness.hiddenCount} hidden, ${Math.max(0, freshness.staleCount - freshness.hiddenCount)} kept old`
      : "Any age allowed",
    traceTitle: "Campaign freshness policy applied",
    traceInput: {
      freshnessWindow: campaign.freshnessWindow,
      oldThreadBehavior: campaign.oldThreadBehavior,
      uniqueResultCount: exclusions.results.length,
    },
    traceOutput: {
      keptResultCount: results.length,
      staleCount: freshness.staleCount,
      hiddenCount: freshness.hiddenCount,
      staleSamples: exclusions.results
        .filter((result) => freshness.evaluations.get(result.url || result.title)?.stale)
        .slice(0, 5)
        .map((result) => ({
          title: result.title,
          ageLabel: result.ageLabel,
          url: result.url,
        })),
    },
  });
  debugLog("Pipeline search results normalized", {
    rawCount: rawResults.length,
    normalizedCount: normalizedResults.length,
    exclusionHiddenCount: exclusions.hiddenCount,
    freshnessKeptCount: results.length,
    freshnessHiddenCount: freshness.hiddenCount,
    sample: results.slice(0, 5).map((result) => ({
      title: result.title,
      source: result.source,
      community: result.community,
      url: result.url,
    })),
  });
  const searchRun = {
    id: createId("run"),
    campaignId: campaign.id,
    originalPrompt: effectivePrompt,
    enhancedPrompt,
    generatedQueries: visibleQueries,
    resultCount: results.length,
    createdAt,
  };

  const opportunities: Opportunity[] = [];
  const snapshots: ThreadSnapshot[] = [];

  emitProgress(onProgress, {
    stage: "score_results",
    label: "Score results",
    status: "running",
    detail: state.settings.enableAiScoring
      ? `${results.length} results to rank with AI`
      : `${results.length} results to rank locally`,
    traceTitle: state.settings.enableAiScoring ? "Scoring opportunities with AI" : "Fast local ranking",
    traceInput: {
      resultCount: results.length,
      mode: state.settings.enableAiScoring ? "ai" : "fast_local",
      sampleTitles: results.slice(0, 5).map((result) => result.title),
    },
  });
  for (const [index, result] of results.entries()) {
    emitProgress(onProgress, {
      stage: "score_results",
      label: "Score results",
      status: "running",
      detail: `${index + 1}/${results.length}: ${result.title}`,
      traceTitle: state.settings.enableAiScoring
        ? `AI scoring ${index + 1}/${results.length}`
        : `Local ranking ${index + 1}/${results.length}`,
      traceInput: {
        title: result.title,
        source: result.source,
        community: result.community,
        url: result.url,
      },
    });
    const scored = state.settings.enableAiScoring
      ? await llm.scoreOpportunity(result, campaign, state.globalRules)
      : fastScoreOpportunity(result, campaign);
    emitProgress(onProgress, {
      stage: "score_results",
      label: "Score results",
      status: "running",
      detail: `${index + 1}/${results.length} scored`,
      traceTitle: `${state.settings.enableAiScoring ? "AI score" : "Local score"} ready for ${result.title}`,
      traceOutput: {
        mode: state.settings.enableAiScoring ? "ai" : "fast_local",
        fitScore: scored.fitScore,
        riskLabel: scored.riskLabel,
        matchReason: scored.matchReason,
      },
    });
    const globalEvaluations = evaluateGlobalRules(result, state.globalRules, state.history, state.linkUsage);
    const campaignEvaluations = evaluateCampaignRules(result, campaign, state.campaignRules);
    const freshnessEvaluation = freshness.evaluations.get(result.url || result.title);
    const effects = applyFreshnessEffects(
      applyRuleEffects(scored, [...globalEvaluations, ...campaignEvaluations]),
      freshnessEvaluation,
      campaign,
    );
    const freshnessReason = freshnessEvaluation?.stale ? ` Freshness note: ${freshnessEvaluation.note}` : "";
    const id = createId("opp");
    const now = nowIso();

    opportunities.push({
      id,
      campaignId: campaign.id,
      searchRunId: searchRun.id,
      title: result.title,
      url: result.url,
      source: result.source,
      community: result.community,
      authorOptional: result.authorOptional,
      ageLabel: result.ageLabel,
      activityLabel: result.activityLabel,
      summary: scored.summary,
      matchReason: `${scored.matchReason}${freshnessReason}`,
      fitScore: effects.fitScore,
      riskScore: effects.riskScore,
      riskLabel: effects.riskLabel,
      suggestedAction: effects.suggestedAction,
      status: effects.skip ? "skipped" : "new",
      createdAt: now,
      updatedAt: now,
    });

    snapshots.push({
      id: createId("snap"),
      opportunityId: id,
      title: result.title,
      url: result.url,
      source: result.source,
      community: result.community,
      content: result.content,
      capturedAt: now,
    });
  }

  opportunities.sort((a, b) => b.fitScore - a.fitScore || a.riskScore - b.riskScore);
  emitProgress(onProgress, {
    stage: "score_results",
    label: "Score results",
    status: "complete",
    detail: `${opportunities.length} opportunities ranked`,
    traceTitle: "Ranking complete",
    traceOutput: {
      rankedCount: opportunities.length,
      topResults: opportunities.slice(0, 5).map((opportunity) => ({
        title: opportunity.title,
        fitScore: opportunity.fitScore,
        riskLabel: opportunity.riskLabel,
      })),
    },
  });
  debugLog("Pipeline finished", {
    resultCount: searchRun.resultCount,
    opportunityCount: opportunities.length,
    skippedCount: opportunities.filter((opportunity) => opportunity.status === "skipped").length,
  });

  return {
    searchRun,
    opportunities,
    snapshots,
    llmRuns,
  };
}
