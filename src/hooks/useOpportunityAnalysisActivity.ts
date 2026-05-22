import { useMemo } from "react";
import { useWorkbenchStore } from "../store/workbenchStore";
import type { Opportunity } from "../types";

export function useOpportunityAnalysisActivity(scopedOpportunities?: Opportunity[]) {
  const storedOpportunities = useWorkbenchStore((state) => state.appState.opportunities);
  const opportunities = scopedOpportunities || storedOpportunities;

  return useMemo(() => {
    let pendingCount = 0;
    let analyzingCount = 0;
    let failedCount = 0;
    let completedCount = 0;
    let localCount = 0;
    const analyzingTitles: string[] = [];
    const pendingIds: string[] = [];
    const analyzingIds: string[] = [];
    const failedIds: string[] = [];
    const localIds: string[] = [];
    let latestFailureMessage = "";

    for (const opportunity of opportunities) {
      const status = opportunity.analysisStatus || "local";
      if (status === "pending_ai") {
        pendingCount += 1;
        pendingIds.push(opportunity.id);
      } else if (status === "analyzing_ai") {
        analyzingCount += 1;
        analyzingIds.push(opportunity.id);
        analyzingTitles.push(opportunity.title);
      } else if (status === "ai_failed") {
        failedCount += 1;
        failedIds.push(opportunity.id);
        if (!latestFailureMessage && opportunity.analysisError) {
          latestFailureMessage = opportunity.analysisError;
        }
      } else if (status === "ai_complete") {
        completedCount += 1;
      } else {
        localCount += 1;
        localIds.push(opportunity.id);
      }
    }

    return {
      pendingCount,
      analyzingCount,
      failedCount,
      completedCount,
      localCount,
      activeCount: pendingCount + analyzingCount,
      analyzingTitles,
      latestFailureMessage,
      pendingIds,
      analyzingIds,
      activeIds: [...analyzingIds, ...pendingIds],
      failedIds,
      localIds,
      startableIds: [...localIds, ...failedIds],
    };
  }, [opportunities]);
}
