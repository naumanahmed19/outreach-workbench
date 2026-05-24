import { useMemo } from "react";
import { useWorkbenchStore } from "../store/workbenchStore";

export interface CampaignAnalysisIndicator {
  pendingCount: number;
  analyzingCount: number;
  failedCount: number;
  activeCount: number;
  attentionCount: number;
}

export function useCampaignAnalysisIndicators() {
  const opportunities = useWorkbenchStore((state) => state.appState.opportunities);

  return useMemo(() => {
    const indicators: Record<string, CampaignAnalysisIndicator> = {};

    for (const opportunity of opportunities) {
      const status = opportunity.analysisStatus || "local";
      if (status !== "pending_ai" && status !== "analyzing_ai" && status !== "ai_failed") continue;

      const current = indicators[opportunity.campaignId] || {
        pendingCount: 0,
        analyzingCount: 0,
        failedCount: 0,
        activeCount: 0,
        attentionCount: 0,
      };

      if (status === "pending_ai") current.pendingCount += 1;
      if (status === "analyzing_ai") current.analyzingCount += 1;
      if (status === "ai_failed") current.failedCount += 1;
      if (status === "pending_ai" || status === "analyzing_ai") current.activeCount += 1;
      current.attentionCount += 1;
      indicators[opportunity.campaignId] = current;
    }

    return indicators;
  }, [opportunities]);
}
