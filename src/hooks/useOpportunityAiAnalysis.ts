import { useEffect, useRef } from "react";
import { debugWarn } from "../lib/debug";
import { providerActionErrorMessage } from "../lib/providerErrors";
import { applyRuleEffects, evaluateCampaignRules, evaluateGlobalRules } from "../lib/rules";
import { compactText, nowIso } from "../lib/utils";
import type { LLMProvider } from "../providers/interfaces";
import { useWorkbenchAppState } from "../store/workbenchStore";
import type { OpportunityScore, SearchResult } from "../types";

function applyScoreWithRules(score: OpportunityScore, riskInputs: ReturnType<typeof applyRuleEffects>) {
  return {
    ...score,
    fitScore: riskInputs.fitScore,
    riskScore: riskInputs.riskScore,
    riskLabel: riskInputs.riskLabel,
    suggestedAction: riskInputs.suggestedAction,
  };
}

function shouldPauseQueueForError(message: string) {
  return /requires the Tauri desktop app|model .*not found|404 Not Found|timed out|Unable to start|Failed to fetch|NetworkError|connection refused|ECONNREFUSED|returned an empty response|No content returned|tokens to keep|context window|context length|n_keep|CLI failed|exited with \d+|exited before finishing/i.test(
    message,
  );
}

function waitForVisibleAnalysisState() {
  return new Promise((resolve) => window.setTimeout(resolve, 150));
}

export function useOpportunityAiAnalysis({ activeLLM }: { activeLLM: LLMProvider }) {
  const [state, setState] = useWorkbenchAppState();
  const runningOpportunityIdRef = useRef<string>();

  useEffect(() => {
    if (runningOpportunityIdRef.current) {
      const stillAnalyzing = state.opportunities.some(
        (item) => item.id === runningOpportunityIdRef.current && item.analysisStatus === "analyzing_ai",
      );
      if (stillAnalyzing) return;
      runningOpportunityIdRef.current = undefined;
    }

    const opportunity = state.opportunities.find(
      (item) =>
        item.analysisStatus === "pending_ai" &&
        state.campaigns.some((campaign) => campaign.id === item.campaignId),
    );
    if (!opportunity) {
      const orphanedOpportunity = state.opportunities.find((item) => item.analysisStatus === "pending_ai");
      if (orphanedOpportunity) {
        setState((current) => ({
          ...current,
          opportunities: current.opportunities.map((item) =>
            item.id === orphanedOpportunity.id
              ? {
                  ...item,
                  analysisStatus: "ai_failed",
                  analysisError: "Campaign no longer exists for this queued AI analysis.",
                  updatedAt: nowIso(),
                }
              : item,
          ),
        }));
      }
      return;
    }

    const campaign = state.campaigns.find((item) => item.id === opportunity.campaignId);
    const snapshot = state.threadSnapshots.find((item) => item.opportunityId === opportunity.id);
    const run = state.searchRuns.find((item) => item.id === opportunity.searchRunId);
    if (!campaign) return;
    const queuedOpportunity = opportunity;
    const currentCampaign = campaign;

    runningOpportunityIdRef.current = queuedOpportunity.id;
    setState((current) => ({
      ...current,
      opportunities: current.opportunities.map((item) =>
        item.id === queuedOpportunity.id
          ? { ...item, analysisStatus: "analyzing_ai", analysisError: undefined, updatedAt: nowIso() }
          : item,
      ),
    }));

    const result: SearchResult = {
      title: opportunity.title,
      url: opportunity.url,
      source: opportunity.source,
      community: opportunity.community,
      contentKind: opportunity.contentKind,
      authorOptional: opportunity.authorOptional,
      ageLabel: opportunity.ageLabel,
      activityLabel: opportunity.activityLabel,
      content: snapshot?.content || opportunity.summary,
    };

    async function analyzeOpportunity() {
      try {
        await waitForVisibleAnalysisState();
        const score = await activeLLM.scoreOpportunity(result, currentCampaign, state.globalRules, {
          searchPrompt: run?.originalPrompt || currentCampaign.name,
          enhancedPrompt: run?.enhancedPrompt,
          generatedQueries: run?.generatedQueries,
        });
        const globalEvaluations = evaluateGlobalRules(result, state.globalRules, state.history, state.linkUsage);
        const campaignEvaluations = evaluateCampaignRules(result, currentCampaign, state.campaignRules);
        const ruleEffects = applyRuleEffects(score, [...globalEvaluations, ...campaignEvaluations]);
        const scored = applyScoreWithRules(score, ruleEffects);
        const now = nowIso();

        setState((current) => ({
          ...current,
          opportunities: current.opportunities.map((item) =>
            item.id === queuedOpportunity.id && item.analysisStatus === "analyzing_ai"
              ? {
                  ...item,
                  summary: compactText(scored.summary || item.summary, 260),
                  matchReason: compactText(scored.matchReason || item.matchReason, 260),
                  fitScore: scored.fitScore,
                  riskScore: scored.riskScore,
                  riskLabel: scored.riskLabel,
                  suggestedAction: scored.suggestedAction || item.suggestedAction,
                  relevance: scored.relevance || item.relevance,
                  analysisStatus: "ai_complete",
                  analysisError: undefined,
                  updatedAt: now,
                }
              : item,
          ),
        }));
      } catch (error) {
        const message = providerActionErrorMessage(error, state.settings, "AI analysis");
        const shouldPauseQueue = shouldPauseQueueForError(message);
        debugWarn("Opportunity AI analysis failed", {
          provider: activeLLM.id,
          opportunityId: queuedOpportunity.id,
          title: queuedOpportunity.title,
          error: message,
        });
        setState((current) => ({
          ...current,
          opportunities: current.opportunities.map((item) =>
            item.id === queuedOpportunity.id && item.analysisStatus === "analyzing_ai"
              ? {
                  ...item,
                  analysisStatus: "ai_failed",
                  analysisError: message,
                  updatedAt: nowIso(),
                }
              : shouldPauseQueue && item.analysisStatus === "pending_ai"
                ? {
                    ...item,
                    analysisStatus: "local",
                    analysisError: undefined,
                    updatedAt: nowIso(),
                  }
              : item,
          ),
        }));
      } finally {
        if (runningOpportunityIdRef.current === queuedOpportunity.id) {
          runningOpportunityIdRef.current = undefined;
        }
      }
    }

    void analyzeOpportunity();
  }, [activeLLM, setState, state]);
}
