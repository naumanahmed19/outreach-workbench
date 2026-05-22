import { Popover as BasePopover } from "@base-ui-components/react/popover";
import type { ReactNode } from "react";
import { Bot, CircleGauge, RotateCcw, Settings2, Square } from "lucide-react";
import { useOpportunityAnalysisActivity } from "../../hooks/useOpportunityAnalysisActivity";
import { providerLabel } from "../../lib/providerLabels";
import { cn, nowIso } from "../../lib/utils";
import { useWorkbenchAppState, useWorkbenchUiField } from "../../store/workbenchStore";
import type { Opportunity } from "../../types";
import { Button } from "../ui/button";

function formatActivityLabel(analyzingCount: number, pendingCount: number) {
  if (analyzingCount && pendingCount) return `${analyzingCount} analyzing - ${pendingCount} queued`;
  if (analyzingCount) return `${analyzingCount} analyzing`;
  return `${pendingCount} queued`;
}

function formatIdleLabel(localCount: number, failedCount: number) {
  if (failedCount && localCount) return `${failedCount} failed - ${localCount} local`;
  if (failedCount) return `${failedCount} failed`;
  return `${localCount} local`;
}

export function OpportunityAnalysisActivityIndicator({ opportunities }: { opportunities?: Opportunity[] }) {
  const [state, setState] = useWorkbenchAppState();
  const [view, setView] = useWorkbenchUiField("view");
  const [, setLastAppView] = useWorkbenchUiField("lastAppView");
  const [, setActiveSettingsSection] = useWorkbenchUiField("activeSettingsSection");
  const {
    activeCount,
    analyzingCount,
    pendingCount,
    failedCount,
    localCount,
    completedCount,
    analyzingTitles,
    latestFailureMessage,
    activeIds,
    failedIds,
    localIds,
    startableIds,
  } = useOpportunityAnalysisActivity(opportunities);

  if (!activeCount && !failedCount && !localCount) return null;

  const isAnalyzing = analyzingCount > 0;
  const hasActiveWork = activeCount > 0;
  const label = hasActiveWork ? formatActivityLabel(analyzingCount, pendingCount) : formatIdleLabel(localCount, failedCount);
  const totalCount = activeCount + failedCount + localCount + completedCount;
  const providerName = providerLabel(state.settings.provider);
  const modelName = state.settings.llmModel?.trim() || "default";

  function queueAnalysis(ids: string[]) {
    if (!ids.length) return;
    const idSet = new Set(ids);
    const now = nowIso();
    setState((current) => ({
      ...current,
      opportunities: current.opportunities.map((opportunity) =>
        idSet.has(opportunity.id)
          ? {
              ...opportunity,
              analysisStatus: "pending_ai",
              analysisError: undefined,
              updatedAt: now,
            }
          : opportunity,
      ),
    }));
  }

  function resetToLocal(ids: string[]) {
    if (!ids.length) return;
    const idSet = new Set(ids);
    const now = nowIso();
    setState((current) => ({
      ...current,
      opportunities: current.opportunities.map((opportunity) =>
        idSet.has(opportunity.id)
          ? {
              ...opportunity,
              analysisStatus: "local",
              analysisError: undefined,
              updatedAt: now,
            }
          : opportunity,
      ),
    }));
  }

  function stopAnalysis() {
    resetToLocal(activeIds);
  }

  function openProviderSettings() {
    setActiveSettingsSection("providers");
    if (view !== "settings") setLastAppView(view);
    setView("settings");
  }

  return (
    <BasePopover.Root modal={false}>
      <BasePopover.Trigger
        type="button"
        className={cn(
          "inline-flex h-8 max-w-[280px] items-center gap-2 rounded-md border bg-card px-2.5 text-xs font-medium text-foreground shadow-sm transition hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          hasActiveWork && "border-violet-200",
        )}
        aria-label={`AI analysis activity: ${label}`}
      >
        <Bot className={cn("h-3.5 w-3.5 shrink-0", isAnalyzing && "animate-pulse")} />
        <span className="hidden min-w-0 truncate sm:inline">AI Analysis ({totalCount})</span>
        {failedCount ? <span className="hidden shrink-0 text-red-600 sm:inline">(Error)</span> : null}
        <span className="sm:hidden">{totalCount}</span>
      </BasePopover.Trigger>
      <BasePopover.Portal>
        <BasePopover.Positioner side="bottom" align="end" sideOffset={8} className="z-50">
          <BasePopover.Popup className="w-72 rounded-md border bg-card p-2 text-card-foreground shadow-lg outline-none">
            <div className="grid gap-2">
              <div className="px-1.5 py-1 text-[11px] font-medium uppercase tracking-normal text-muted-foreground">
                AI analysis
              </div>
              <div className="grid gap-2 rounded-sm px-1.5 py-1 text-xs leading-5 text-muted-foreground">
                <div className="flex items-center gap-2 font-medium text-foreground">
                  <Bot className="h-3.5 w-3.5" />
                  Background review
                </div>
                <div className="rounded-sm bg-muted px-2 py-1 text-foreground">
                  Using global settings: {providerName} / {modelName}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 justify-start px-2 text-xs"
                  onClick={openProviderSettings}
                >
                  <Settings2 className="h-3.5 w-3.5" />
                  Provider settings
                </Button>
                <div>
                  {analyzingCount} analyzing - {pendingCount} queued - {completedCount} analyzed
                </div>
                <div>
                  {failedCount} failed - {localCount} local only
                </div>
                {analyzingTitles.length ? (
                  <div className="line-clamp-2">
                    Now reviewing: {analyzingTitles.slice(0, 2).join(", ")}
                  </div>
                ) : null}
                {latestFailureMessage ? (
                  <div className="rounded-sm border border-red-200 bg-red-50 px-2 py-1.5 text-red-700">
                    <div className="font-medium">Latest failure</div>
                    <div className="mt-0.5 line-clamp-3">{latestFailureMessage}</div>
                  </div>
                ) : null}
              </div>
              <div className="-mx-2 h-px bg-border" />
              <div className="grid gap-1">
                <AnalysisActionButton
                  icon={<Square className="h-4 w-4 fill-current" />}
                  label="Stop analysis"
                  count={activeCount}
                  disabled={!activeIds.length}
                  className="text-destructive hover:text-destructive"
                  onClick={stopAnalysis}
                />
                <AnalysisActionButton
                  icon={<RotateCcw className="h-4 w-4" />}
                  label="Retry failed"
                  count={failedCount}
                  disabled={!failedIds.length}
                  onClick={() => queueAnalysis(failedIds)}
                />
                <AnalysisActionButton
                  icon={<CircleGauge className="h-4 w-4" />}
                  label="Use local scores"
                  count={failedCount}
                  disabled={!failedIds.length}
                  onClick={() => resetToLocal(failedIds)}
                />
                <AnalysisActionButton
                  icon={<Bot className="h-4 w-4" />}
                  label="Run AI for local scores"
                  count={localCount}
                  disabled={!localIds.length}
                  onClick={() => queueAnalysis(localIds)}
                />
                <AnalysisActionButton
                  icon={<Bot className="h-4 w-4" />}
                  label="Start all unfinished"
                  count={startableIds.length}
                  disabled={!startableIds.length}
                  onClick={() => queueAnalysis(startableIds)}
                />
              </div>
            </div>
          </BasePopover.Popup>
        </BasePopover.Positioner>
      </BasePopover.Portal>
    </BasePopover.Root>
  );
}

function AnalysisActionButton({
  icon,
  label,
  count,
  disabled,
  className,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  count: number;
  disabled: boolean;
  className?: string;
  onClick: () => void;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      disabled={disabled}
      onClick={onClick}
      className={cn("h-8 justify-between gap-3 px-2 text-sm", className)}
    >
      <span className="inline-flex items-center gap-2">
        {icon}
        {label}
      </span>
      <span className="text-xs text-muted-foreground">{count}</span>
    </Button>
  );
}
