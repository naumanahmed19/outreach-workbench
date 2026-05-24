import { useState } from "react";
import { Popover as BasePopover } from "@base-ui-components/react/popover";
import { ArrowUpDown, Check, ChevronDown, SlidersHorizontal } from "lucide-react";
import { createTooltipHandle, Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "../ui/tooltip";
import { riskLabelDescription } from "../opportunities/opportunity-badges";
import { cn } from "../../lib/utils";
import type { ResultRiskFilter, ResultSort, ResultStatusFilter, ResultWebsiteFilter } from "../../types";

function resultRiskFilterLabel(value: ResultRiskFilter) {
  if (value === "all") return "All risk";
  return `${value[0].toUpperCase()}${value.slice(1)} risk`;
}

function resultStatusFilterLabel(value: ResultStatusFilter) {
  if (value === "all") return "All status";
  return value
    .split("_")
    .map((part) => `${part[0]?.toUpperCase() || ""}${part.slice(1)}`)
    .join(" ");
}

function resultWebsiteFilterLabel(value: ResultWebsiteFilter) {
  if (value === "with_website") return "With website";
  if (value === "no_website") return "No website";
  return "All websites";
}

function resultSortLabel(value: ResultSort) {
  const labels: Record<ResultSort, string> = {
    best_fit: "Best fit",
    newest: "Newest",
    lowest_risk: "Lowest risk",
    most_active: "Most active",
  };
  return labels[value];
}

function resultFilterSummary({
  sourceFilter,
  riskFilter,
  statusFilter,
  websiteFilter,
  showWebsiteFilter,
  hideWeakResults,
}: {
  sourceFilter: string;
  riskFilter: ResultRiskFilter;
  statusFilter: ResultStatusFilter;
  websiteFilter: ResultWebsiteFilter;
  showWebsiteFilter: boolean;
  hideWeakResults: boolean;
}) {
  const count = [
    sourceFilter !== "all",
    riskFilter !== "all",
    statusFilter !== "all",
    showWebsiteFilter && websiteFilter !== "all",
    hideWeakResults,
  ].filter(Boolean).length;
  return count ? `${count} filter${count === 1 ? "" : "s"}` : "All filters";
}

export function ResultsFilterMenu({
  sourceOptions,
  sourceFilter,
  riskFilter,
  statusFilter,
  websiteFilter,
  showWebsiteFilter,
  hideWeakResults,
  onSourceFilter,
  onRiskFilter,
  onStatusFilter,
  onWebsiteFilter,
  onHideWeakResults,
}: {
  sourceOptions: string[];
  sourceFilter: string;
  riskFilter: ResultRiskFilter;
  statusFilter: ResultStatusFilter;
  websiteFilter: ResultWebsiteFilter;
  showWebsiteFilter: boolean;
  hideWeakResults: boolean;
  onSourceFilter: (value: string) => void;
  onRiskFilter: (value: ResultRiskFilter) => void;
  onStatusFilter: (value: ResultStatusFilter) => void;
  onWebsiteFilter: (value: ResultWebsiteFilter) => void;
  onHideWeakResults: (value: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const riskOptions: ResultRiskFilter[] = ["all", "low", "medium", "high"];
  const websiteOptions: ResultWebsiteFilter[] = ["all", "with_website", "no_website"];
  const statusOptions: ResultStatusFilter[] = [
    "all",
    "new",
    "reviewed",
    "drafted",
    "approved",
    "copied",
    "opened",
    "skipped",
    "manual_posted",
    "archived",
  ];

  return (
    <BasePopover.Root open={open} onOpenChange={setOpen} modal={false}>
      <BasePopover.Trigger
        type="button"
        aria-label="Result filters"
        className="inline-flex h-8 items-center gap-1.5 rounded-md border bg-card px-2 text-xs shadow-sm transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
        <span>{resultFilterSummary({ sourceFilter, riskFilter, statusFilter, websiteFilter, showWebsiteFilter, hideWeakResults })}</span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
      </BasePopover.Trigger>
      <BasePopover.Portal>
        <BasePopover.Positioner sideOffset={8} align="start" className="z-50">
          <BasePopover.Popup className="w-72 rounded-md border bg-popover p-2 text-popover-foreground shadow-lg outline-none">
            <div className="grid gap-3">
              <div>
                <div className="px-2 pb-1 text-[11px] font-medium uppercase tracking-normal text-muted-foreground">
                  Source
                </div>
                <div className="grid gap-1">
                  {["all", ...sourceOptions].map((source) => (
                    <button
                      key={source}
                      type="button"
                      onClick={() => onSourceFilter(source)}
                      className={cn(
                        "flex h-8 items-center justify-between rounded-sm px-2 text-left text-xs transition hover:bg-muted",
                        sourceFilter === source && "bg-muted text-foreground",
                      )}
                    >
                      <span>{source === "all" ? "All sources" : source}</span>
                      {sourceFilter === source ? <Check className="h-3.5 w-3.5" /> : null}
                    </button>
                  ))}
                </div>
              </div>

              {showWebsiteFilter ? (
                <div className="border-t pt-3">
                  <div className="px-2 pb-1 text-[11px] font-medium uppercase tracking-normal text-muted-foreground">
                    Website
                  </div>
                  <div className="grid gap-1">
                    {websiteOptions.map((option) => (
                      <button
                        key={option}
                        type="button"
                        onClick={() => onWebsiteFilter(option)}
                        className={cn(
                          "flex h-8 items-center justify-between rounded-sm px-2 text-left text-xs transition hover:bg-muted",
                          websiteFilter === option && "bg-muted text-foreground",
                        )}
                      >
                        <span>{resultWebsiteFilterLabel(option)}</span>
                        {websiteFilter === option ? <Check className="h-3.5 w-3.5" /> : null}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              <div className="border-t pt-3">
                <div className="px-2 pb-1 text-[11px] font-medium uppercase tracking-normal text-muted-foreground">
                  Risk
                </div>
                <div className="grid grid-cols-2 gap-1">
                  {riskOptions.map((risk) =>
                    risk === "all" ? (
                      <button
                        key={risk}
                        type="button"
                        onClick={() => onRiskFilter(risk)}
                        className={cn(
                          "flex h-8 items-center justify-between rounded-sm px-2 text-left text-xs transition hover:bg-muted",
                          riskFilter === risk && "bg-muted text-foreground",
                        )}
                      >
                        <span>{resultRiskFilterLabel(risk)}</span>
                        {riskFilter === risk ? <Check className="h-3.5 w-3.5" /> : null}
                      </button>
                    ) : (
                      <TooltipProvider key={risk} delay={250}>
                        <Tooltip>
                          <TooltipTrigger
                            type="button"
                            onClick={() => onRiskFilter(risk)}
                            className={cn(
                              "flex h-8 items-center justify-between rounded-sm px-2 text-left text-xs transition hover:bg-muted",
                              riskFilter === risk && "bg-muted text-foreground",
                            )}
                          >
                            <span>{resultRiskFilterLabel(risk)}</span>
                            {riskFilter === risk ? <Check className="h-3.5 w-3.5" /> : null}
                          </TooltipTrigger>
                          <TooltipContent side="right" align="center">
                            {riskLabelDescription(risk)}
                          </TooltipContent>
                        </Tooltip>
                      </TooltipProvider>
                    ),
                  )}
                </div>
              </div>

              <div className="border-t pt-3">
                <div className="px-2 pb-1 text-[11px] font-medium uppercase tracking-normal text-muted-foreground">
                  Status
                </div>
                <div className="grid grid-cols-2 gap-1">
                  {statusOptions.map((status) => (
                    <button
                      key={status}
                      type="button"
                      onClick={() => onStatusFilter(status)}
                      className={cn(
                        "flex h-8 items-center justify-between rounded-sm px-2 text-left text-xs transition hover:bg-muted",
                        statusFilter === status && "bg-muted text-foreground",
                      )}
                    >
                      <span>{resultStatusFilterLabel(status)}</span>
                      {statusFilter === status ? <Check className="h-3.5 w-3.5" /> : null}
                    </button>
                  ))}
                </div>
              </div>

              <div className="border-t pt-3">
                <button
                  type="button"
                  onClick={() => onHideWeakResults(!hideWeakResults)}
                  className={cn(
                    "flex w-full items-center justify-between rounded-sm px-2 py-2 text-left text-xs transition hover:bg-muted",
                    hideWeakResults && "bg-muted text-foreground",
                  )}
                >
                  <span>
                    <span className="block font-medium">Hide weak matches</span>
                    <span className="mt-0.5 block text-muted-foreground">Hide opportunities below 35 fit score.</span>
                  </span>
                  {hideWeakResults ? <Check className="h-3.5 w-3.5" /> : null}
                </button>
              </div>
            </div>
          </BasePopover.Popup>
        </BasePopover.Positioner>
      </BasePopover.Portal>
    </BasePopover.Root>
  );
}

export function ResultsSortMenu({
  resultSort,
  onResultSort,
}: {
  resultSort: ResultSort;
  onResultSort: (value: ResultSort) => void;
}) {
  const [open, setOpen] = useState(false);
  const options: ResultSort[] = ["best_fit", "newest", "lowest_risk", "most_active"];

  return (
    <BasePopover.Root open={open} onOpenChange={setOpen} modal={false}>
      <BasePopover.Trigger
        type="button"
        aria-label="Sort results"
        className="inline-flex h-8 items-center gap-1.5 rounded-md border bg-card px-2 text-xs shadow-sm transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ArrowUpDown className="h-3.5 w-3.5 shrink-0" />
        <span>{resultSortLabel(resultSort)}</span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
      </BasePopover.Trigger>
      <BasePopover.Portal>
        <BasePopover.Positioner sideOffset={8} align="end" className="z-50">
          <BasePopover.Popup className="w-44 rounded-md border bg-popover p-1 text-popover-foreground shadow-lg outline-none">
            {options.map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => {
                  onResultSort(option);
                  setOpen(false);
                }}
                className={cn(
                  "flex h-8 w-full items-center justify-between rounded-sm px-2 text-left text-xs transition hover:bg-muted",
                  resultSort === option && "bg-muted text-foreground",
                )}
              >
                <span>{resultSortLabel(option)}</span>
                {resultSort === option ? <Check className="h-3.5 w-3.5" /> : null}
              </button>
            ))}
          </BasePopover.Popup>
        </BasePopover.Positioner>
      </BasePopover.Portal>
    </BasePopover.Root>
  );
}
