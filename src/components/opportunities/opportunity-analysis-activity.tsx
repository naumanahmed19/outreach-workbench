import type { ReactNode } from "react";
import { Bot, ChevronDown, CircleGauge, RotateCcw, Settings2, Square } from "lucide-react";
import { useOpportunityAnalysisActivity } from "../../hooks/useOpportunityAnalysisActivity";
import { providerLabel } from "../../lib/providerLabels";
import { cn, nowIso } from "../../lib/utils";
import { useWorkbenchAppState, useWorkbenchUiField } from "../../store/workbenchStore";
import type { Opportunity } from "../../types";
import { AssistantTaskIndicator } from "../layout/assistant-task-indicator";
import { Button } from "../ui/button";
import { ButtonGroup } from "../ui/button-group";
import { Menu, MenuContent, MenuGroup, MenuItem, MenuLabel, MenuSeparator, MenuTrigger } from "../ui/menu";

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

  const hasActiveWork = activeCount > 0;
  const indicatorStatus = hasActiveWork ? "running" : failedCount ? "error" : undefined;
  const label = hasActiveWork ? formatActivityLabel(analyzingCount, pendingCount) : formatIdleLabel(localCount, failedCount);
  const totalCount = activeCount + failedCount + localCount + completedCount;
  const providerName = providerLabel(state.settings.provider);
  const modelName = state.settings.llmModel?.trim() || "default";
  const mainActionIds = failedIds.length ? failedIds : localIds;
  const mainActionLabel = failedIds.length
    ? `Retry failed AI analysis (${failedIds.length})`
    : localIds.length
      ? `Run AI analysis for local scores (${localIds.length})`
      : `AI analysis activity: ${label}`;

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
    <ButtonGroup>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className={cn(
          "h-8 max-w-[240px] px-2.5 text-xs",
          hasActiveWork && "border-blue-200 bg-blue-50/80 text-blue-700 hover:bg-blue-50",
          !hasActiveWork && failedCount && "border-red-200 text-red-700 hover:bg-red-50",
        )}
        aria-label={mainActionLabel}
        title={mainActionLabel}
        disabled={!mainActionIds.length}
        onClick={() => queueAnalysis(mainActionIds)}
      >
        {indicatorStatus ? (
          <AssistantTaskIndicator
            status={indicatorStatus}
            className={cn(
              "h-3.5 w-3.5 bg-transparent",
              indicatorStatus === "running" && "text-blue-700",
              indicatorStatus === "error" && "text-red-700",
            )}
          />
        ) : (
          <Bot className="h-3.5 w-3.5 shrink-0" />
        )}
        <span className="hidden min-w-0 truncate sm:inline">AI Analysis ({totalCount})</span>
        {failedCount ? <span className="hidden shrink-0 sm:inline">(Error)</span> : null}
        <span className="sm:hidden">{totalCount}</span>
      </Button>
      <Menu>
        <MenuTrigger
          render={
            <Button
              type="button"
              variant="outline"
              size="icon"
              className={cn(
                "h-8 w-8",
                hasActiveWork && "border-blue-200 bg-blue-50/80 text-blue-700 hover:bg-blue-50",
                !hasActiveWork && failedCount && "border-red-200 text-red-700 hover:bg-red-50",
              )}
              aria-label={`Open AI analysis actions: ${label}`}
              title={`AI analysis activity: ${label}`}
            >
              <ChevronDown className="h-3.5 w-3.5" />
            </Button>
          }
        />
        <MenuContent align="end" className="w-72">
          <MenuGroup>
            <MenuLabel>AI analysis</MenuLabel>
            <div className="grid gap-2 px-2 py-1.5 text-xs leading-5 text-muted-foreground">
              <div className="flex items-center gap-2 font-medium text-foreground">
                <Bot className="h-3.5 w-3.5" />
                Background review
              </div>
              <div className="rounded-sm bg-muted px-2 py-1 text-foreground">
                Using global settings: {providerName} / {modelName}
              </div>
              <div>
                {analyzingCount} analyzing - {pendingCount} queued - {completedCount} analyzed
              </div>
              <div>
                {failedCount} failed - {localCount} local only
              </div>
              {analyzingTitles.length ? (
                <div className="line-clamp-2">Now reviewing: {analyzingTitles.slice(0, 2).join(", ")}</div>
              ) : null}
              {latestFailureMessage ? (
                <div className="rounded-sm border border-red-200 bg-red-50 px-2 py-1.5 text-red-700">
                  <div className="font-medium">Latest failure</div>
                  <div className="mt-0.5 line-clamp-3">{latestFailureMessage}</div>
                </div>
              ) : null}
            </div>
          </MenuGroup>
          <MenuSeparator />
          <MenuGroup>
            <AnalysisMenuItem
              icon={<Settings2 className="h-4 w-4" />}
              label="Provider settings"
              onClick={openProviderSettings}
            />
            <AnalysisMenuItem
              icon={<Square className="h-4 w-4 fill-current" />}
              label="Stop analysis"
              count={activeCount}
              disabled={!activeIds.length}
              className="text-destructive data-[highlighted]:text-destructive"
              onClick={stopAnalysis}
            />
            <AnalysisMenuItem
              icon={<RotateCcw className="h-4 w-4" />}
              label="Retry failed"
              count={failedCount}
              disabled={!failedIds.length}
              onClick={() => queueAnalysis(failedIds)}
            />
            <AnalysisMenuItem
              icon={<CircleGauge className="h-4 w-4" />}
              label="Use local scores"
              count={failedCount}
              disabled={!failedIds.length}
              onClick={() => resetToLocal(failedIds)}
            />
            <AnalysisMenuItem
              icon={<Bot className="h-4 w-4" />}
              label="Run AI for local scores"
              count={localCount}
              disabled={!localIds.length}
              onClick={() => queueAnalysis(localIds)}
            />
            <AnalysisMenuItem
              icon={<Bot className="h-4 w-4" />}
              label="Start all unfinished"
              count={startableIds.length}
              disabled={!startableIds.length}
              onClick={() => queueAnalysis(startableIds)}
            />
          </MenuGroup>
        </MenuContent>
      </Menu>
    </ButtonGroup>
  );
}

function AnalysisMenuItem({
  icon,
  label,
  count,
  disabled,
  className,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  count?: number;
  disabled?: boolean;
  className?: string;
  onClick: () => void;
}) {
  return (
    <MenuItem
      disabled={disabled}
      onClick={onClick}
      label={count === undefined ? label : `${label} (${count})`}
      className={cn("justify-between gap-3 text-sm", className)}
    >
      <span className="inline-flex items-center gap-2">
        {icon}
        {label}
      </span>
      {count === undefined ? null : <span className="text-xs text-muted-foreground">{count}</span>}
    </MenuItem>
  );
}
