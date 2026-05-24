import type { KeyboardEvent, MouseEvent } from "react";
import { Archive, Bot, Clipboard, ExternalLink, Link2Off, Loader2, MessageSquareText, SkipForward } from "lucide-react";
import { statusLabel } from "../../lib/statusLabel";
import { cn } from "../../lib/utils";
import type { Opportunity } from "../../types";
import { Button } from "../ui/button";
import { opportunityNeedsAiAnalysis } from "./opportunity-ai-analysis-notice";
import {
  DotMetric,
  DraftErrorBadge,
  DraftingBadge,
  OpportunityAnalysisBadge,
  RiskDotMetric,
  statusDotClass,
} from "./opportunity-badges";
import { OpportunityContentKindIcon } from "./opportunity-content-kind-icon";
import { OpportunityMetricCard } from "./opportunity-metric-card";
import { SourceIcon } from "./source-icon";

function shouldIgnoreOpportunityRowClick(event: MouseEvent<HTMLElement>) {
  const target = event.target;
  if (!(target instanceof Element)) return false;
  return Boolean(target.closest("button, a, input, select, textarea, summary, details"));
}

function selectOpportunityFromRow(
  event: MouseEvent<HTMLElement>,
  opportunity: Opportunity,
  onSelect?: (opportunity: Opportunity) => void,
) {
  if (!onSelect || shouldIgnoreOpportunityRowClick(event)) return;
  onSelect(opportunity);
}

function selectOpportunityFromKeyboard(
  event: KeyboardEvent<HTMLElement>,
  opportunity: Opportunity,
  onSelect?: (opportunity: Opportunity) => void,
) {
  if (!onSelect || event.target !== event.currentTarget) return;
  if (event.key !== "Enter" && event.key !== " ") return;
  event.preventDefault();
  onSelect(opportunity);
}

export function OpportunityListItem({
  opportunity,
  selected,
  isDrafting,
  draftError,
  metadataPrefix,
  className,
  actionMode = "full",
  onSelect,
  onReview,
  onNoLink,
  onOpen,
  onArchive,
  onCopyUrl,
  onSkip,
  onStartAiAnalysis,
}: {
  opportunity: Opportunity;
  selected?: boolean;
  isDrafting?: boolean;
  draftError?: string;
  metadataPrefix?: string;
  className?: string;
  actionMode?: "full" | "review";
  onSelect?: (opportunity: Opportunity) => void;
  onReview?: (opportunity: Opportunity) => void;
  onNoLink?: (opportunity: Opportunity) => void;
  onOpen?: (opportunity: Opportunity) => void;
  onArchive?: (opportunity: Opportunity) => void;
  onCopyUrl?: (opportunity: Opportunity) => void;
  onSkip?: (opportunity: Opportunity) => void;
  onStartAiAnalysis?: (opportunity: Opportunity) => void;
}) {
  const isReviewMode = actionMode === "review";
  const isUnread = opportunity.status === "new";
  const showAiAnalysisButton = Boolean(selected && onStartAiAnalysis && opportunityNeedsAiAnalysis(opportunity));

  return (
    <div
      role={onSelect ? "button" : "article"}
      tabIndex={onSelect ? 0 : undefined}
      onClick={(event) => selectOpportunityFromRow(event, opportunity, onSelect)}
      onKeyDown={(event) => selectOpportunityFromKeyboard(event, opportunity, onSelect)}
      className={cn(
        "grid w-full grid-cols-[minmax(0,1fr)_auto] gap-4 border-l-2 border-l-transparent px-4 py-3 text-left text-sm transition",
        onSelect && "cursor-pointer",
        onSelect && !selected && !isUnread && "hover:bg-muted/45",
        isUnread &&
          !selected &&
          "border-l-blue-500 bg-blue-50/70 hover:bg-blue-50/90 dark:border-l-blue-400 dark:bg-blue-950/25 dark:hover:bg-blue-950/35",
        selected && "bg-accent/50",
        isUnread && selected && "border-l-blue-500 dark:border-l-blue-400",
        className,
      )}
    >
      <div className="min-w-0">
        <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <SourceIcon source={opportunity.source} />
          <OpportunityContentKindIcon contentKind={opportunity.contentKind} />
          <span className={cn("min-w-0 truncate", isUnread ? "font-semibold" : "font-medium")}>{opportunity.title}</span>
          {isUnread ? <DotMetric label="unread" dotClassName={statusDotClass(opportunity.status)} /> : null}
          <OpportunityAnalysisBadge opportunity={opportunity} />
          <RiskDotMetric label={opportunity.riskLabel} />
          {opportunity.status !== "new" ? (
            <DotMetric label={statusLabel(opportunity.status)} dotClassName={statusDotClass(opportunity.status)} />
          ) : null}
          {isDrafting ? <DraftingBadge /> : null}
          {draftError ? <DraftErrorBadge message={draftError} /> : null}
        </span>
        <span className="mt-1 block line-clamp-2 text-xs leading-5 text-muted-foreground">
          {opportunity.summary}
        </span>
        {draftError ? (
          <span className="mt-2 block line-clamp-2 text-xs leading-5 text-red-700">
            {draftError}
          </span>
        ) : null}
        <span className="mt-2 flex min-w-0 flex-wrap items-center gap-2 text-xs text-muted-foreground">
          {metadataPrefix ? (
            <>
              <span className="truncate">{metadataPrefix}</span>
              <span className="h-1 w-1 rounded-full bg-muted-foreground/40" />
            </>
          ) : null}
          <span className="truncate">{opportunity.community}</span>
          <span className="h-1 w-1 rounded-full bg-muted-foreground/40" />
          <span>{opportunity.ageLabel}</span>
          <span className="h-1 w-1 rounded-full bg-muted-foreground/40" />
          <span>{opportunity.activityLabel}</span>
          <span className="h-1 w-1 rounded-full bg-muted-foreground/40" />
          <span className="truncate">{opportunity.matchReason}</span>
        </span>
        <span className="mt-3 flex flex-wrap items-center gap-1.5">
          {onReview ? (
            <Button
              size={isReviewMode ? "sm" : "icon"}
              variant={isReviewMode ? "outline" : "ghost"}
              title={isDrafting ? "Drafting reply" : "Review"}
              aria-label={isDrafting ? "Drafting reply" : "Review"}
              disabled={isDrafting}
              onClick={() => onReview(opportunity)}
            >
              {isDrafting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : isReviewMode ? (
                <>
                  Review
                  <ExternalLink className="h-3.5 w-3.5" />
                </>
              ) : (
                <MessageSquareText className="h-4 w-4" />
              )}
            </Button>
          ) : null}
          {onNoLink ? (
            <Button
              size="icon"
              variant="ghost"
              title={isDrafting ? "Drafting reply" : "No-link reply"}
              aria-label={isDrafting ? "Drafting reply" : "No-link reply"}
              disabled={isDrafting}
              onClick={() => onNoLink(opportunity)}
            >
              {isDrafting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2Off className="h-4 w-4" />}
            </Button>
          ) : null}
          {onOpen ? (
            <Button size="icon" variant="ghost" title="Open URL" aria-label="Open URL" onClick={() => onOpen(opportunity)}>
              <ExternalLink className="h-4 w-4" />
            </Button>
          ) : null}
          {onArchive ? (
            <Button size="icon" variant="ghost" title="Archive" aria-label="Archive" onClick={() => onArchive(opportunity)}>
              <Archive className="h-4 w-4" />
            </Button>
          ) : null}
          {onCopyUrl ? (
            <Button size="icon" variant="ghost" title="Copy URL" aria-label="Copy URL" onClick={() => onCopyUrl(opportunity)}>
              <Clipboard className="h-4 w-4" />
            </Button>
          ) : null}
        </span>
      </div>
      <span className="flex shrink-0 flex-col items-end gap-2 text-right">
        <OpportunityMetricCard ageLabel={opportunity.ageLabel} fitScore={opportunity.fitScore} />
        {showAiAnalysisButton ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            title="Run AI analysis"
            aria-label="Run AI analysis"
            className="h-7 w-[70px] gap-1 px-1 text-[11px]"
            onClick={() => onStartAiAnalysis?.(opportunity)}
          >
            <Bot className="h-3.5 w-3.5" />
            Run AI
          </Button>
        ) : null}
        {onSkip ? (
          <Button
            size="icon"
            variant="ghost"
            title="Skip"
            aria-label="Skip"
            className="mt-auto"
            onClick={() => onSkip(opportunity)}
          >
            <SkipForward className="h-4 w-4" />
          </Button>
        ) : null}
      </span>
    </div>
  );
}
