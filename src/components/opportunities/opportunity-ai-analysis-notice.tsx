import { Bot } from "lucide-react";
import { cn } from "../../lib/utils";
import type { Opportunity } from "../../types";
import { Button } from "../ui/button";

export function opportunityNeedsAiAnalysis(opportunity: Opportunity) {
  return (opportunity.analysisStatus || "local") === "local";
}

export function OpportunityAiAnalysisNotice({
  opportunity,
  compact = false,
  className,
  onStartAiAnalysis,
}: {
  opportunity: Opportunity;
  compact?: boolean;
  className?: string;
  onStartAiAnalysis?: (opportunity: Opportunity) => void;
}) {
  if (!opportunityNeedsAiAnalysis(opportunity)) return null;

  return (
    <div
      className={cn(
        "flex items-start gap-2 rounded-md border border-violet-200 bg-violet-50 px-3 py-2 text-xs text-violet-900",
        compact && "px-2.5 py-1.5",
        className,
      )}
    >
      <Bot className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      <span className="min-w-0 flex-1 leading-5">
        AI analysis has not run for this result. Run it for better scoring, summaries, and reply context.
      </span>
      {onStartAiAnalysis ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 shrink-0 bg-card px-2 text-xs"
          onClick={() => onStartAiAnalysis(opportunity)}
        >
          Run AI analysis
        </Button>
      ) : null}
    </div>
  );
}
