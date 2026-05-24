import { Bot } from "lucide-react";
import { useOpportunityAnalysisActivity } from "../../hooks/useOpportunityAnalysisActivity";
import type { Opportunity } from "../../types";
import { Button } from "../ui/button";

function itemLabel(count: number) {
  return `${count} item${count === 1 ? "" : "s"}`;
}

export function OpportunityAiAnalysisBanner({
  opportunities,
  onStartAnalysis,
}: {
  opportunities: Opportunity[];
  onStartAnalysis: (opportunityIds: string[]) => void;
}) {
  const { localCount, localIds } = useOpportunityAnalysisActivity(opportunities);
  if (!localCount) return null;

  return (
    <div className="flex min-w-0 items-center gap-3 border-b border-violet-200 bg-violet-50 px-4 py-2.5 text-violet-950 dark:border-violet-900/70 dark:bg-violet-950/25 dark:text-violet-100">
      <Bot className="h-4 w-4 shrink-0 text-violet-700 dark:text-violet-300" />
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium">
          AI analysis required for {itemLabel(localCount)}
        </div>
        <div className="truncate text-xs text-violet-800/80 dark:text-violet-200/80">
          Run the configured AI provider to improve scoring, summaries, and reply context.
        </div>
      </div>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="h-8 shrink-0 border-violet-200 bg-background px-2.5 text-violet-800 hover:bg-violet-100 dark:border-violet-800 dark:text-violet-100 dark:hover:bg-violet-950/60"
        onClick={() => onStartAnalysis(localIds)}
      >
        Start analysis
      </Button>
    </div>
  );
}
