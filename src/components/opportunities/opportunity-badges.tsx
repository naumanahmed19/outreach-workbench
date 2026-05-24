import type { ReactNode } from "react";
import { AlertTriangle, Bot, Loader2 } from "lucide-react";
import { cn, riskTone } from "../../lib/utils";
import type { Opportunity, OpportunityStatus } from "../../types";
import { Badge } from "../ui/badge";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "../ui/tooltip";

export function DraftingBadge() {
  return (
    <Badge tone="warning" className="gap-1">
      <Loader2 className="h-3 w-3 animate-spin" />
      Drafting
    </Badge>
  );
}

export function DraftErrorBadge({ message }: { message: string }) {
  return (
    <Badge tone="destructive" className="gap-1" title={message}>
      <AlertTriangle className="h-3 w-3" />
      Draft failed
    </Badge>
  );
}

export function analysisStatusLabel(status: Opportunity["analysisStatus"]) {
  if (status === "pending_ai") return "AI queued";
  if (status === "analyzing_ai") return "AI analyzing";
  if (status === "ai_complete") return "AI analyzed";
  if (status === "ai_failed") return "AI failed";
  return "Local analysis";
}

export function analysisStatusDescription(status: Opportunity["analysisStatus"], error?: string) {
  if (status === "pending_ai") {
    return "This item is using the fast local score while it waits for AI analysis.";
  }
  if (status === "analyzing_ai") {
    return "AI is reviewing the result and will update the score, summary, match reason, and relevance.";
  }
  if (status === "ai_complete") {
    return "Score, summary, match reason, and relevance were reviewed by AI.";
  }
  if (status === "ai_failed") {
    return error || "AI analysis failed. The local score remains available.";
  }
  return "This score was generated locally from search, campaign, source, freshness, and risk signals.";
}

export function OpportunityAnalysisBadge({ opportunity }: { opportunity: Opportunity }) {
  const status = opportunity.analysisStatus || "local";
  const label = analysisStatusLabel(status);
  const iconClassName = "h-3.5 w-3.5";
  const Icon = status === "ai_failed" ? AlertTriangle : Bot;
  const tone =
    status === "ai_failed"
      ? "text-red-700"
      : status === "ai_complete"
        ? "text-blue-700"
        : status === "pending_ai" || status === "analyzing_ai"
          ? "text-violet-700"
          : "text-muted-foreground";

  return (
    <TooltipProvider delay={250}>
      <Tooltip>
        <TooltipTrigger
          type="button"
          className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-sm text-xs transition hover:text-foreground", tone)}
          aria-label={label}
        >
          <Icon className={cn(iconClassName, status === "analyzing_ai" && "animate-pulse")} />
          <span>{label}</span>
        </TooltipTrigger>
        <TooltipContent side="top" align="start">
          {analysisStatusDescription(status, opportunity.analysisError)}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

export function DotMetric({
  label,
  dotClassName,
}: {
  label: ReactNode;
  dotClassName: string;
}) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
      <span className={cn("h-1.5 w-1.5 rounded-full", dotClassName)} />
      <span>{label}</span>
    </span>
  );
}

export function riskLabelDescription(label: Opportunity["riskLabel"]) {
  if (label === "low") {
    return "Low outreach risk. The thread looks relevant and less likely to be seen as promotional, but still review before replying.";
  }
  if (label === "medium") {
    return "Medium outreach risk. Check the community context and wording before replying.";
  }
  return "High outreach risk. More likely to feel promotional, off-topic, stale, or rule-sensitive. Prefer manual review or a no-link reply.";
}

export function RiskDotMetric({ label }: { label: Opportunity["riskLabel"] }) {
  return (
    <TooltipProvider delay={250}>
      <Tooltip>
        <TooltipTrigger
          type="button"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-sm text-xs text-muted-foreground transition hover:text-foreground"
          aria-label={`${label} risk`}
        >
          <span className={cn("h-1.5 w-1.5 rounded-full", riskDotClass(label))} />
          <span>{label}</span>
        </TooltipTrigger>
        <TooltipContent side="top" align="start">
          {riskLabelDescription(label)}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

export function RiskBadge({ label }: { label: Opportunity["riskLabel"] }) {
  return (
    <TooltipProvider delay={250}>
      <Tooltip>
        <TooltipTrigger
          type="button"
          className="inline-flex rounded-md"
          aria-label={`${label} risk`}
        >
          <Badge tone={riskTone(label)}>{label}</Badge>
        </TooltipTrigger>
        <TooltipContent side="bottom" align="end">
          {riskLabelDescription(label)}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

export function riskDotClass(label: Opportunity["riskLabel"]) {
  if (label === "low") return "bg-emerald-500";
  if (label === "medium") return "bg-amber-500";
  return "bg-red-500";
}

export function statusDotClass(status: OpportunityStatus) {
  if (status === "new") return "bg-blue-500";
  if (status === "approved" || status === "manual_posted") return "bg-emerald-500";
  if (status === "copied" || status === "opened" || status === "reviewed") return "bg-blue-500";
  if (status === "drafted") return "bg-violet-500";
  if (status === "skipped") return "bg-amber-500";
  if (status === "archived") return "bg-slate-400";
  return "bg-muted-foreground/50";
}
