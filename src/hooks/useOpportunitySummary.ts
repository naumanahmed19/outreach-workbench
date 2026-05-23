import { useEffect, useRef } from "react";
import { debugWarn } from "../lib/debug";
import { compactText, nowIso } from "../lib/utils";
import type { LLMProvider } from "../providers/interfaces";
import { useWorkbenchAppState, useWorkbenchUiField } from "../store/workbenchStore";
import type { SearchResult } from "../types";

function normalizeComparableText(value: string) {
  return value
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function textOverlapRatio(a: string, b: string) {
  const aWords = new Set(normalizeComparableText(a).split(" ").filter(Boolean));
  const bWords = normalizeComparableText(b).split(" ").filter(Boolean);
  if (!aWords.size || !bWords.length) return 0;
  return bWords.filter((word) => aWords.has(word)).length / bWords.length;
}

function summaryNeedsRefresh(summary: string, content?: string, hasRelevance?: boolean) {
  if (!summary.trim()) return true;
  if (!hasRelevance) return true;
  if (!content) return false;
  const normalizedSummary = normalizeComparableText(summary);
  const normalizedContent = normalizeComparableText(content);
  if (!normalizedSummary || !normalizedContent) return false;
  if (normalizedContent.startsWith(normalizedSummary.slice(0, 90))) return true;
  return textOverlapRatio(content, summary) > 0.82;
}

export function useOpportunitySummaryRefresh({ activeLLM }: { activeLLM: LLMProvider }) {
  const [state, setState] = useWorkbenchAppState();
  const [selectedOpportunityId] = useWorkbenchUiField("selectedOpportunityId");
  const refreshedKeys = useRef(new Set<string>());

  const selectedOpportunity = state.opportunities.find((opportunity) => opportunity.id === selectedOpportunityId);
  const selectedSnapshot = state.threadSnapshots.find((snapshot) => snapshot.opportunityId === selectedOpportunity?.id);
  const selectedCampaign = state.campaigns.find((campaign) => campaign.id === selectedOpportunity?.campaignId);
  const selectedRun = state.searchRuns.find((run) => run.id === selectedOpportunity?.searchRunId);

  useEffect(() => {
    if (!selectedOpportunity || !selectedCampaign) return;
    if (
      selectedOpportunity.analysisStatus === "pending_ai" ||
      selectedOpportunity.analysisStatus === "analyzing_ai" ||
      selectedOpportunity.analysisStatus === "ai_complete"
    ) {
      return;
    }
    if (!summaryNeedsRefresh(selectedOpportunity.summary, selectedSnapshot?.content, Boolean(selectedOpportunity.relevance))) return;

    const refreshKey = `${activeLLM.id}:${selectedOpportunity.id}`;
    if (refreshedKeys.current.has(refreshKey)) return;
    refreshedKeys.current.add(refreshKey);

    const result: SearchResult = {
      title: selectedOpportunity.title,
      url: selectedOpportunity.url,
      source: selectedOpportunity.source,
      community: selectedOpportunity.community,
      contentKind: selectedOpportunity.contentKind,
      authorOptional: selectedOpportunity.authorOptional,
      ageLabel: selectedOpportunity.ageLabel,
      activityLabel: selectedOpportunity.activityLabel,
      content: selectedSnapshot?.content || selectedOpportunity.summary,
    };

    activeLLM
      .summarizeOpportunity(result, selectedCampaign, {
        searchPrompt: selectedRun?.originalPrompt || selectedCampaign.name,
        enhancedPrompt: selectedRun?.enhancedPrompt,
        generatedQueries: selectedRun?.generatedQueries,
      })
      .then((summary) => {
        const nextSummary = compactText(summary, 260);
        if (!nextSummary) return;
        setState((current) => ({
          ...current,
          opportunities: current.opportunities.map((opportunity) =>
            opportunity.id === selectedOpportunity.id
              ? { ...opportunity, summary: nextSummary, updatedAt: nowIso() }
              : opportunity,
          ),
        }));
      })
      .catch((error) => {
        debugWarn("Selected opportunity summary refresh failed", {
          provider: activeLLM.id,
          opportunityId: selectedOpportunity.id,
          error: error instanceof Error ? error.message : error,
        });
      });
  }, [activeLLM, selectedCampaign, selectedOpportunity, selectedRun, selectedSnapshot, setState]);
}
