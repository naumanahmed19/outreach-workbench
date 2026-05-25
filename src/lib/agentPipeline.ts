import type {
  AppState,
  Campaign,
  CampaignFreshnessWindow,
  LLMRun,
  LocalLeadProfile,
  Opportunity,
  OpportunityRelevance,
  OpportunityRelevanceDimension,
  OpportunityScoreContext,
  PipelineProgressEvent,
  PipelineResult,
  SearchResult,
  SearchSource,
  ThreadSnapshot,
} from "../types";
import type { LLMProvider, SearchProvider } from "../providers/interfaces";
import { campaignTypePromptContext } from "../data/campaignTypes";
import { debugLog, debugWarn } from "./debug";
import { normalizeOpportunityContentKind } from "./facebookCapture";
import { normalizeLocalLeadFilters } from "./localLeadFilters";
import { clampScore } from "./opportunityScoring";
import { applyRuleEffects, evaluateCampaignRules, evaluateGlobalRules } from "./rules";
import { searchSourceContext } from "./searchSourceContext";
import { sourceLabels, sourceTargetLabels } from "./sourceTargets";
import { compactText, createId, nowIso, uniqueStrings } from "./utils";
import { pipelineSearchBriefPrompt } from "../prompts";
import { createCampaignSearchPlan, searchStrategyForCampaign } from "../searchSources";
import { compactQueryText } from "../searchSources/shared/queryText";

function campaignTraceContext(campaign: Campaign) {
  return {
    campaign: campaign.name,
    type: campaignTypePromptContext(campaign.type),
    targetAudience: campaign.targetAudience,
    targetTopics: campaign.targetTopics,
    targetCommunities: campaign.targetCommunities,
    sourceTargets: campaign.sourceTargets,
    facebookCaptureMode: campaign.facebookCaptureMode,
    allowRedditBroadFallback: campaign.allowRedditBroadFallback,
    enabledSearchSources: campaign.enabledSearchSources,
    freshnessWindow: campaign.freshnessWindow,
    oldThreadBehavior: campaign.oldThreadBehavior,
    excludedThreadPatterns: campaign.excludedThreadPatterns,
  };
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
}

function numberValue(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function facebookCaptureSummary(snapshot: unknown) {
  const root = asRecord(snapshot);
  const facebook = asRecord(root?.facebook) || root;
  const response = asRecord(facebook?.response);
  const debug = asRecord(response?.debug);
  const batches = Array.isArray(debug?.batches) ? debug.batches.map(asRecord).filter(Boolean) : [];
  const capturedPosts = batches.reduce((total, batch) => total + numberValue(batch?.captured), 0);
  const capturedComments = batches.reduce((total, batch) => total + numberValue(batch?.commentsCaptured), 0);
  const parsedCount = numberValue(response?.parsedCount);
  const totalCaptured = capturedPosts + capturedComments || parsedCount;

  if (!totalCaptured) return undefined;

  return {
    totalCaptured,
    capturedPosts,
    capturedComments,
    groupsVisited: batches.length,
    parsedCount,
    partial: Boolean(debug?.partial || batches.some((batch) => batch?.partial || batch?.error)),
    partialReason: typeof debug?.partialReason === "string" ? debug.partialReason : "",
  };
}

function formatFacebookCaptureDetail(summary: ReturnType<typeof facebookCaptureSummary>) {
  if (!summary) return "";
  if (summary.capturedComments > 0) {
    return `${summary.capturedPosts} Facebook posts + ${summary.capturedComments} comments captured${summary.partial ? " (partial)" : ""}`;
  }
  return `${summary.totalCaptured} Facebook post${summary.totalCaptured === 1 ? "" : "s"} captured${summary.partial ? " (partial)" : ""}`;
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

const apiOnlySearchSources = new Set<SearchSource>(["reddit", "hacker_news", "stackoverflow", "google_places"]);

function canStopAfterSearchTarget(campaign: Campaign) {
  return campaign.enabledSearchSources.length > 0 &&
    campaign.enabledSearchSources.every((source) => apiOnlySearchSources.has(source));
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

const signalStopWords = new Set([
  "about",
  "after",
  "again",
  "also",
  "and",
  "are",
  "based",
  "best",
  "campaign",
  "discussion",
  "find",
  "for",
  "from",
  "have",
  "into",
  "latest",
  "more",
  "new",
  "people",
  "relevant",
  "search",
  "show",
  "that",
  "the",
  "their",
  "thread",
  "threads",
  "this",
  "with",
  "you",
]);

function signalTermsFromText(value: string, max = 10) {
  return uniqueStrings(
    compactQueryText(value)
      .toLowerCase()
      .split(/\s+/)
      .map((term) => term.trim())
      .filter((term) => term.length > 1 && !signalStopWords.has(term)),
  ).slice(0, max);
}

function scoreFromMatches(matches: string[], signalCount: number, fallback = 62) {
  if (!signalCount) return fallback;
  if (!matches.length) return 28;
  const breadthBonus = Math.min(matches.length / Math.min(signalCount, 6), 1) * 30;
  return clampScore(44 + Math.min(matches.length, 4) * 8 + breadthBonus, fallback);
}

function ageLabelToDays(label: string) {
  const normalized = label.toLowerCase();
  const match = normalized.match(/(\d+(?:\.\d+)?)\s*(m|min|h|hr|d|day|w|wk|mo|month|y|yr)/);
  if (!match) return undefined;
  const value = Number(match[1]);
  if (!Number.isFinite(value)) return undefined;
  const unit = match[2];
  if (unit === "m" || unit === "min") return value / 1440;
  if (unit === "h" || unit === "hr") return value / 24;
  if (unit === "d" || unit === "day") return value;
  if (unit === "w" || unit === "wk") return value * 7;
  if (unit === "mo" || unit === "month") return value * 30;
  return value * 365;
}

function freshnessScoreFor(result: Awaited<ReturnType<SearchProvider["search"]>>[number], campaign: Campaign) {
  const windowDays = freshnessWindowDays[campaign.freshnessWindow];
  if (!windowDays) return 78;
  const ageDays = ageLabelToDays(result.ageLabel);
  if (ageDays === undefined) return 55;
  if (ageDays <= windowDays) return 92;
  const overageRatio = Math.min((ageDays - windowDays) / Math.max(windowDays, 1), 2);
  const staleScore = 78 - overageRatio * 28;
  return clampScore(campaign.oldThreadBehavior === "allow_warn" ? staleScore + 10 : staleScore, 45);
}

function dimension(
  key: OpportunityRelevanceDimension["key"],
  label: string,
  score: number,
  evidence: string,
): OpportunityRelevanceDimension {
  return {
    key,
    label,
    score: clampScore(score),
    evidence: compactText(evidence, 120),
  };
}

function fastScoreOpportunity(
  result: Awaited<ReturnType<SearchProvider["search"]>>[number],
  campaign: Campaign,
  context: OpportunityScoreContext,
): Awaited<ReturnType<LLMProvider["scoreOpportunity"]>> {
  const text = `${result.title} ${result.community} ${result.source} ${result.content}`.toLowerCase();
  const isLocalLead = Boolean(result.localLead);
  const localLeadFilters = normalizeLocalLeadFilters(campaign.localLeadFilters);
  const localLeadMissingRequiredPhone = Boolean(isLocalLead && localLeadFilters.requirePhone && !result.localLead?.phone);
  const searchTerms = uniqueStrings([
    ...signalTermsFromText(context.searchPrompt),
    ...(context.generatedQueries || []).flatMap((query) => signalTermsFromText(query, 4)),
  ]).slice(0, 12);
  const audienceTerms = signalTermsFromText(campaign.targetAudience, 8);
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
  const searchMatches = countMatches(text, searchTerms);
  const audienceMatches = countMatches(text, audienceTerms);
  const sourceSignals = uniqueStrings([
    ...sourceTargetLabels(campaign),
    ...campaign.targetCommunities,
    ...campaign.enabledSearchSources.flatMap((source) => [source, sourceLabels[source]]),
  ]);
  const sourceMatches = countMatches(text, sourceSignals);
  const searchIntentScore = scoreFromMatches(searchMatches, searchTerms.length, 68);
  const campaignFitScore = scoreFromMatches(positiveMatches, campaign.targetTopics.length + campaign.positiveSignals.length, 64);
  const audienceFitScore = scoreFromMatches(audienceMatches, audienceTerms.length, 62);
  const sourceFitScore = sourceMatches.length || campaign.enabledSearchSources.some((source) => source === result.source) ? 82 : 55;
  const freshnessScore = isLocalLead ? 86 : freshnessScoreFor(result, campaign);
  const fitScore = clampScore(
    searchIntentScore * 0.36 +
      campaignFitScore * 0.28 +
      audienceFitScore * 0.16 +
      sourceFitScore * 0.1 +
      freshnessScore * 0.1 -
      negativeMatches.length * 12 +
      (localLeadMissingRequiredPhone ? 22 : 0),
  );
  const riskScore = Math.max(0, Math.min(100, 12 + negativeMatches.length * 18 + sensitiveMatches.length * 16));
  const riskLabel = riskScore >= 55 ? "high" : riskScore >= 28 ? "medium" : "low";
  const matched = uniqueStrings([
    ...searchMatches,
    ...positiveMatches,
    ...audienceMatches,
  ]).slice(0, 4);
  const concerns = uniqueStrings([
    ...(localLeadMissingRequiredPhone ? ["phone missing"] : []),
    ...negativeMatches,
    ...sensitiveMatches,
  ]).slice(0, 4);
  const relevance: OpportunityRelevance = {
    dimensions: [
      dimension(
        "search_intent",
        "Search intent",
        searchIntentScore,
        searchMatches.length
          ? `Matches this search through ${searchMatches.slice(0, 3).join(", ")}.`
          : `Weak direct overlap with "${compactText(context.searchPrompt || campaign.name, 70)}".`,
      ),
      dimension(
        "campaign_fit",
        "Campaign fit",
        campaignFitScore,
        positiveMatches.length
          ? `Matches campaign signals ${positiveMatches.slice(0, 3).join(", ")}.`
          : "Limited match against saved topics or positive signals.",
      ),
      dimension(
        "audience_fit",
        "Audience",
        audienceFitScore,
        audienceMatches.length
          ? `Audience terms found: ${audienceMatches.slice(0, 3).join(", ")}.`
          : "Audience is inferred from the broader campaign context.",
      ),
      dimension(
        "source_fit",
        "Source",
        sourceFitScore,
        sourceMatches.length ? `Source or target match: ${sourceMatches.slice(0, 2).join(", ")}.` : `${result.source} is not a direct saved target match.`,
      ),
      dimension("freshness", "Freshness", freshnessScore, `${result.ageLabel} against ${freshnessWindowLabels[campaign.freshnessWindow]}.`),
      dimension("safety", "Safety", 100 - riskScore, riskLabel === "low" ? "Low rule or promotional risk found locally." : "Review due to risk or weak-fit signals."),
    ],
    positiveSignals: matched,
    concerns,
  };

  return {
    summary: compactText(result.content || result.title, 240),
    matchReason: matched.length
      ? `Matches this search for "${compactText(context.searchPrompt || campaign.name, 70)}" through ${matched.slice(0, 3).join(", ")}.`
      : `Possible fit for "${compactText(context.searchPrompt || campaign.name, 70)}", but needs manual review against campaign requirements.`,
    fitScore,
    riskScore,
    riskLabel,
    suggestedAction: isLocalLead
      ? "Review the business contact path, then prepare a manual email, call note, or contact-form message."
      : riskLabel === "high"
        ? "Review manually and prefer a no-link reply or skip."
        : "Review manually and draft a helpful, non-promotional reply if the thread is a good fit.",
    relevance,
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
  searchRunId,
  sourcePrompt,
  onProgress,
}: {
  prompt: string;
  sourcePrompt?: string;
  campaign: Campaign;
  state: AppState;
  llm: LLMProvider;
  search: SearchProvider;
  searchRunId?: string;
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
  const enhancedPrompt = pipelineSearchBriefPrompt(effectivePrompt, campaign);
  const sourceStrategy = searchStrategyForCampaign(campaign);
  const searchPlan = createCampaignSearchPlan({
    prompt: effectivePrompt,
    sourcePrompt,
    campaign,
    searchId: search.id,
  });
  const localBusinessOnly = sourceStrategy.kind === "local_business";
  const visibleQueries = searchPlan.visibleQueries;
  const searchQueries = searchPlan.searchRequests;

  emitProgress(onProgress, {
    stage: "enhance_prompt",
    label: "Prepare brief",
    status: "complete",
    detail: "Campaign context ready",
    traceTitle: "Prepared campaign search brief",
    traceInput: {
      prompt,
      effectivePrompt,
      sourcePrompt,
      sourceContext: searchSourceContext(campaign),
      campaign: campaignTraceContext(campaign),
    },
    traceOutput: enhancedPrompt,
  });
  emitProgress(onProgress, {
    stage: "generate_queries",
    label: "Plan search",
    status: "complete",
    detail: searchPlan.planDetail,
    traceTitle: "Final query plan",
    traceOutput: {
      visibleQueries,
      searchRequests: searchQueries,
    },
  });
  debugLog("Pipeline final query list", searchQueries);
  const llmRuns: LLMRun[] = [];

  emitProgress(onProgress, {
    stage: "search_sources",
    label: "Search sources",
    status: "running",
    detail: searchPlan.startDetail,
    traceTitle: "Starting source search",
    traceInput: {
      searchProvider: search.id,
      enabledSearchSources: campaign.enabledSearchSources,
      allowRedditBroadFallback: campaign.allowRedditBroadFallback,
      maxSearchResults: state.settings.maxSearchResults,
      searchDateRange: state.settings.searchDateRange,
      searchSort: state.settings.searchSort,
      campaignFreshnessWindow: campaign.freshnessWindow,
      oldThreadBehavior: campaign.oldThreadBehavior,
      queries: visibleQueries,
      requestCount: searchQueries.length,
    },
  });
  const rawBatches: SearchResult[][] = [];
  const stopAtSearchTarget = canStopAfterSearchTarget(campaign);
  const targetSearchResultCount = Math.max(state.settings.maxSearchResults || 18, 1);
  for (const [index, query] of searchQueries.entries()) {
    emitProgress(onProgress, {
      stage: "search_sources",
      label: "Search sources",
      status: "running",
      detail: `${index + 1}/${searchQueries.length} searching`,
      traceTitle: `Searching request ${index + 1}`,
      traceInput: query,
    });
    const results = await safeSearch(search, query, campaign);
    const debugSnapshot = search.getDebugSnapshot?.();
    const facebookSummary = facebookCaptureSummary(debugSnapshot);
    const facebookDetail = formatFacebookCaptureDetail(facebookSummary);
    emitProgress(onProgress, {
      stage: "search_sources",
      label: "Search sources",
      status: "running",
      detail: facebookDetail
        ? `${index + 1}/${searchQueries.length} complete, ${facebookDetail}`
        : `${index + 1}/${searchQueries.length} complete, ${results.length} results`,
      traceTitle: `Search request ${index + 1} returned`,
      traceOutput: {
        resultCount: results.length,
        facebookCapture: facebookSummary,
        sampleTitles: results.slice(0, 5).map((result) => result.title),
      },
      traceMeta: debugSnapshot,
    });
    rawBatches.push(results);
    if (stopAtSearchTarget && index < searchQueries.length - 1) {
      const uniqueCount = search.normalizeResults(rawBatches.flat()).length;
      if (uniqueCount >= targetSearchResultCount) {
        emitProgress(onProgress, {
          stage: "search_sources",
          label: "Search sources",
          status: "complete",
          detail: `Search target reached; skipped ${searchQueries.length - index - 1} remaining`,
          traceTitle: "Search target reached",
          traceOutput: {
            uniqueResultCount: uniqueCount,
            targetResultCount: targetSearchResultCount,
            skippedRequests: searchQueries.slice(index + 1),
          },
        });
        break;
      }
    }
  }
  const rawResults = rawBatches.flat();
  const finalFacebookDetail = formatFacebookCaptureDetail(facebookCaptureSummary(search.getDebugSnapshot?.()));
  emitProgress(onProgress, {
    stage: "search_sources",
    label: "Search sources",
    status: rawResults.length ? "complete" : "warning",
    detail: finalFacebookDetail ? `${rawResults.length} raw results, ${finalFacebookDetail}` : `${rawResults.length} raw results`,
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
    detail: localBusinessOnly ? "Normalizing lead IDs" : "Normalizing thread URLs",
    traceTitle: localBusinessOnly ? "Deduplicating local business leads" : "Deduplicating thread URLs",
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
  const freshness = localBusinessOnly
    ? {
        results: exclusions.results,
        evaluations: new Map<string, FreshnessEvaluation>(),
        staleCount: 0,
        hiddenCount: 0,
        maxDays: undefined,
      }
    : applyCampaignFreshness(exclusions.results, campaign);
  const results = freshness.results;
  emitProgress(onProgress, {
    stage: "deduplicate_results",
    label: "Freshness",
    status: freshness.hiddenCount || freshness.staleCount ? "warning" : "complete",
    detail: localBusinessOnly
      ? "Live Places results"
      : freshness.maxDays
      ? `${freshness.hiddenCount} hidden, ${Math.max(0, freshness.staleCount - freshness.hiddenCount)} kept old`
      : "Any age allowed",
    traceTitle: localBusinessOnly ? "Places freshness bypassed" : "Campaign freshness policy applied",
    traceInput: localBusinessOnly
      ? { resultCount: exclusions.results.length }
      : {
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
    id: searchRunId || createId("run"),
    campaignId: campaign.id,
    originalPrompt: effectivePrompt,
    enhancedPrompt,
    generatedQueries: visibleQueries,
    resultCount: results.length,
    createdAt,
  };
  const scoreContext: OpportunityScoreContext = {
    searchPrompt: effectivePrompt,
    enhancedPrompt,
    generatedQueries: visibleQueries,
  };

  const opportunities: Opportunity[] = [];
  const localLeadProfiles: LocalLeadProfile[] = [];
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
    const baseScore = state.settings.enableAiScoring
      ? await llm.scoreOpportunity(result, campaign, state.globalRules, scoreContext)
      : fastScoreOpportunity(result, campaign, scoreContext);
    const scored = baseScore;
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
        summary: scored.summary,
        summarySource: state.settings.enableAiScoring ? "scoreOpportunity" : "fastLocal",
        matchReason: scored.matchReason,
        relevance: scored.relevance,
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
      contentKind: normalizeOpportunityContentKind(result.contentKind),
      authorOptional: result.authorOptional,
      ageLabel: result.ageLabel,
      activityLabel: result.activityLabel,
      summary: scored.summary,
      matchReason: `${scored.matchReason}${freshnessReason}`,
      fitScore: effects.fitScore,
      riskScore: effects.riskScore,
      riskLabel: effects.riskLabel,
      suggestedAction: effects.suggestedAction,
      relevance: scored.relevance,
      analysisStatus: state.settings.enableAiScoring ? "ai_complete" : "local",
      analysisError: undefined,
      status: effects.skip ? "skipped" : "new",
      createdAt: now,
      updatedAt: now,
    });

    if (result.localLead) {
      localLeadProfiles.push({
        ...result.localLead,
        id: createId("lead"),
        campaignId: campaign.id,
        opportunityId: id,
        searchRunId: searchRun.id,
        createdAt: now,
        updatedAt: now,
      });
    }

    snapshots.push({
      id: createId("snap"),
      opportunityId: id,
      title: result.title,
      url: result.url,
      source: result.source,
      community: result.community,
      contentKind: normalizeOpportunityContentKind(result.contentKind),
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
    localLeadProfiles,
    snapshots,
    llmRuns,
  };
}
