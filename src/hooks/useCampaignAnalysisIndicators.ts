import { useMemo } from "react";
import { useWorkbenchStore } from "../store/workbenchStore";

export interface CampaignAnalysisIndicator {
  pendingCount: number;
  analyzingCount: number;
  activeCount: number;
}

export function useCampaignAnalysisIndicators() {
  const opportunities = useWorkbenchStore((state) => state.appState.opportunities);

  return useMemo(() => {
    const indicators: Record<string, CampaignAnalysisIndicator> = {};

    for (const opportunity of opportunities) {
      const status = opportunity.analysisStatus || "local";
      if (status !== "pending_ai" && status !== "analyzing_ai") continue;

      const current = indicators[opportunity.campaignId] || {
        pendingCount: 0,
        analyzingCount: 0,
        activeCount: 0,
      };

      if (status === "pending_ai") current.pendingCount += 1;
      if (status === "analyzing_ai") current.analyzingCount += 1;
      current.activeCount += 1;
      indicators[opportunity.campaignId] = current;
    }

    return indicators;
  }, [opportunities]);
}
