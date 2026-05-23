import { FormEvent, type KeyboardEvent, type MouseEvent, type PointerEvent, useEffect, useMemo, useRef, useState } from "react";
import { Archive, Bug, Clipboard, ExternalLink, Link2Off, Loader2, MessageSquareText, RefreshCcw, SkipForward } from "lucide-react";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { createTooltipHandle, Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "../components/ui/tooltip";
import { CampaignIconAvatar } from "../components/campaign/campaign-icon";
import {
  DotMetric,
  DraftErrorBadge,
  DraftingBadge,
  OpportunityAnalysisBadge,
  RiskDotMetric,
  statusDotClass,
} from "../components/opportunities/opportunity-badges";
import { OpportunityAnalysisActivityIndicator } from "../components/opportunities/opportunity-analysis-activity";
import { OpportunityContentKindIcon } from "../components/opportunities/opportunity-content-kind-icon";
import { OpportunityMetricCard } from "../components/opportunities/opportunity-metric-card";
import { SourceIcon } from "../components/opportunities/source-icon";
import { ThreadDetail } from "../components/opportunities/thread-detail";
import { BreadcrumbHeader } from "../components/layout/breadcrumb-header";
import { CampaignSearchComposer } from "../components/search/campaign-search-composer";
import { ComposerSearchOptionsMenu, ComposerSourceMenu } from "../components/search/composer-menus";
import { ResultsFilterMenu, ResultsSortMenu } from "../components/search/results-menus";
import { SearchRunDebugDialog } from "../components/search/search-run-debug-dialog";
import { SearchOverviewPanel } from "../components/search/search-overview-panel";
import { statusLabel } from "../lib/statusLabel";
import { cn } from "../lib/utils";
import type { SavedSearchGroup } from "../lib/searchRuns";
import { useWorkbenchStore, useWorkbenchUiField } from "../store/workbenchStore";
import type { AppSettings, Campaign, Draft, DraftMode, LocalLeadProfile, Opportunity, SearchRun, SearchTraceItem } from "../types";

export type InboxWorkspaceProps = {
  campaign?: Campaign;
  latestRun?: SearchRun;
  opportunityScope: "campaign" | "run" | "new";
  searchRunCount: number;
  searchCheckCount: number;
  savedSearches: SavedSearchGroup[];
  selectedSavedSearch?: SavedSearchGroup;
  savedSearchPrompts: string[];
  opportunities: Opportunity[];
  analysisOpportunities?: Opportunity[];
  totalOpportunityCount: number;
  sourceOptions: string[];
  selectedOpportunity?: Opportunity;
  selectedLocalLeadProfile?: LocalLeadProfile;
  selectedSnapshot?: { content: string };
  selectedDraft?: Draft;
  urlSeen: boolean;
  duplicateWording: boolean;
  linkUsedToday: boolean;
  composerFocusNonce: number;
  isRunning: boolean;
  runStatus: string;
  searchIssue: string;
  searchTrace: SearchTraceItem[];
  draftingOpportunityCounts: Record<string, number>;
  draftErrors: Record<string, string>;
  onUpdateSettings: (settings: Partial<AppSettings>) => void;
  onGenerateSearchSuggestions: () => void;
  isGeneratingSearchSuggestions: boolean;
  searchSuggestionIssue: string;
  onSubmit: (event: FormEvent) => void;
  onCopyTraceText: (text: string) => Promise<void>;
  onRetrySearch: () => void;
  onSyncCampaignSearches: () => void;
  onEditCampaign: () => void;
  onSelectSavedSearch: (searchId: string) => void;
  onReview: (opportunity: Opportunity) => void;
  onNoLink: (opportunity: Opportunity) => void;
  onDraftMode: (opportunity: Opportunity, mode: DraftMode) => void;
  onSkip: (opportunity: Opportunity) => void;
  onArchive: (opportunity: Opportunity) => void;
  onOpen: (opportunity: Opportunity) => void;
  openLabel: string;
  onCopyUrl: (opportunity: Opportunity) => void;
  onCopyDraft: (draft: Draft) => void;
  onCopyPayload: (opportunity: Opportunity, mode: DraftMode) => void | Promise<void>;
  onPrepareReply: (opportunity: Opportunity) => void;
  onApproveDraft: (draft: Draft) => void;
  onUpdateDraft: (draft: Draft, draftText: string) => void;
  onManualPosted: (draft: Draft) => void;
  onCloseDetail: () => void;
  onSelect: (opportunity: Opportunity) => void;
};

function shouldIgnoreOpportunityRowClick(event: MouseEvent<HTMLElement>) {
  const target = event.target;
  if (!(target instanceof Element)) return false;
  return Boolean(target.closest("button, a, input, select, textarea, summary, details"));
}

function selectOpportunityFromRow(
  event: MouseEvent<HTMLElement>,
  opportunity: Opportunity,
  onSelect: (opportunity: Opportunity) => void,
) {
  if (shouldIgnoreOpportunityRowClick(event)) return;
  onSelect(opportunity);
}

function selectOpportunityFromKeyboard(
  event: KeyboardEvent<HTMLElement>,
  opportunity: Opportunity,
  onSelect: (opportunity: Opportunity) => void,
) {
  if (event.target !== event.currentTarget) return;
  if (event.key !== "Enter" && event.key !== " ") return;
  event.preventDefault();
  onSelect(opportunity);
}

export function InboxWorkspace({
  campaign,
  latestRun,
  opportunityScope,
  searchRunCount,
  searchCheckCount,
  savedSearches,
  selectedSavedSearch,
  savedSearchPrompts,
  opportunities,
  analysisOpportunities,
  totalOpportunityCount,
  sourceOptions,
  selectedOpportunity,
  selectedLocalLeadProfile,
  selectedSnapshot,
  selectedDraft,
  urlSeen,
  duplicateWording,
  linkUsedToday,
  composerFocusNonce,
  isRunning,
  runStatus,
  searchIssue,
  searchTrace,
  draftingOpportunityCounts,
  draftErrors,
  onUpdateSettings,
  onGenerateSearchSuggestions,
  isGeneratingSearchSuggestions,
  searchSuggestionIssue,
  onSubmit,
  onCopyTraceText,
  onRetrySearch,
  onSyncCampaignSearches,
  onEditCampaign,
  onSelectSavedSearch,
  onReview,
  onNoLink,
  onDraftMode,
  onSkip,
  onArchive,
  onOpen,
  openLabel,
  onCopyUrl,
  onCopyDraft,
  onCopyPayload,
  onPrepareReply,
  onApproveDraft,
  onUpdateDraft,
  onManualPosted,
  onCloseDetail,
  onSelect,
}: InboxWorkspaceProps) {
  const settings = useWorkbenchStore((state) => state.appState.settings);
  const [sourceFilter, onSourceFilter] = useWorkbenchUiField("resultSourceFilter");
  const [riskFilter, onRiskFilter] = useWorkbenchUiField("resultRiskFilter");
  const [statusFilter, onStatusFilter] = useWorkbenchUiField("resultStatusFilter");
  const [websiteFilter, onWebsiteFilter] = useWorkbenchUiField("resultWebsiteFilter");
  const [hideWeakResults, onHideWeakResults] = useWorkbenchUiField("hideWeakResults");
  const [resultSort, onResultSort] = useWorkbenchUiField("resultSort");
  const [prompt, setPrompt] = useWorkbenchUiField("prompt");
  const [searchSourceOverride, setSearchSourceOverride] = useWorkbenchUiField("searchSourceOverride");
  const [sidebarCollapsed, setSidebarCollapsed] = useWorkbenchUiField("sidebarCollapsed");
  const onToggleSidebar = () => setSidebarCollapsed((collapsed) => !collapsed);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const inboxGridRef = useRef<HTMLDivElement>(null);
  const [rightPaneWidth, setRightPaneWidth] = useState(640);
  const [debugRun, setDebugRun] = useState<SearchRun>();
  const countsTooltipHandle = useMemo(() => createTooltipHandle(), []);
  const countsTooltipTriggerId = "opportunity-counts-tooltip-trigger";
  const breadcrumbItems =
    opportunityScope === "run"
      ? ["Inbox", latestRun?.originalPrompt || "Saved search"]
      : opportunityScope === "new"
        ? ["New search"]
        : ["Inbox"];
  const scopeDescription =
    opportunityScope === "new"
      ? "No previous results are shown here. Run this search to fill this view."
      : opportunityScope === "campaign"
      ? `${totalOpportunityCount} unique saved opportunit${totalOpportunityCount === 1 ? "y" : "ies"} across ${searchRunCount} saved search${
          searchRunCount === 1 ? "" : "es"
        }`
      : latestRun?.originalPrompt || "Selected saved search";
  const activeStatus = isRunning
    ? runStatus
    : searchIssue || scopeDescription;
  const isNewSearchView = opportunityScope === "new";
  const shouldShowRunProgress =
    opportunityScope === "run" && totalOpportunityCount === 0 && (isRunning || Boolean(searchIssue) || searchTrace.length > 0);
  const shouldShowSearchComposer =
    isNewSearchView || shouldShowRunProgress || (opportunityScope === "campaign" && totalOpportunityCount === 0);
  const composerStatus =
    isRunning || shouldShowRunProgress
      ? activeStatus
      : !isNewSearchView && totalOpportunityCount === 0
        ? savedSearches.length
          ? "No saved opportunities yet. Run another search angle or sync a saved search to fill this inbox."
          : "Start with a search angle for this campaign. Describe the discussions to find or use a suggested angle."
        : activeStatus;
  const selectedComposerSource =
    searchSourceOverride && campaign?.enabledSearchSources.includes(searchSourceOverride)
      ? searchSourceOverride
      : undefined;
  function beginInboxResize(event: PointerEvent<HTMLDivElement>) {
    event.preventDefault();
    const grid = inboxGridRef.current;
    if (!grid) return;

    const move = (moveEvent: globalThis.PointerEvent) => {
      const rect = grid.getBoundingClientRect();
      const nextWidth = rect.right - moveEvent.clientX;
      const maxWidth = Math.max(420, rect.width - 320);
      setRightPaneWidth(Math.min(Math.max(nextWidth, 420), maxWidth));
    };

    const stop = () => {
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
    };

    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
  }

  useEffect(() => {
    if (!composerFocusNonce) return;
    composerRef.current?.focus();
  }, [composerFocusNonce]);

  function openCountsTooltip() {
    countsTooltipHandle.open(countsTooltipTriggerId);
  }

  function openCountsTooltipAfterPress() {
    window.setTimeout(openCountsTooltip, 0);
  }

  function closeCountsTooltip() {
    countsTooltipHandle.close();
  }

  function useSearchRecommendation(query: string) {
    setPrompt(query);
    window.requestAnimationFrame(() => composerRef.current?.focus());
  }

  function renderSearchComposer() {
    return (
      <CampaignSearchComposer
        campaign={campaign}
        textareaRef={composerRef}
        value={prompt}
        onChange={setPrompt}
        onSubmit={onSubmit}
        status={composerStatus}
        searchIssue={searchIssue}
        searchTrace={searchTrace}
        isRunning={isRunning}
        savedSearchPrompts={savedSearchPrompts}
        isGeneratingSuggestions={isGeneratingSearchSuggestions}
        suggestionError={searchSuggestionIssue}
        onCopyTraceText={onCopyTraceText}
        onSelectSuggestion={useSearchRecommendation}
        onGenerateSuggestions={onGenerateSearchSuggestions}
        leftControls={
          <>
            <ComposerSourceMenu
              campaign={campaign}
              selectedSource={selectedComposerSource}
              onSelectedSourceChange={setSearchSourceOverride}
            />
            <ComposerSearchOptionsMenu settings={settings} onUpdateSettings={onUpdateSettings} />
          </>
        }
      />
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-white">
      <BreadcrumbHeader
        title={campaign ? campaign.name : "Outreach Workbench"}
        breadcrumbs={breadcrumbItems}
        icon={
          campaign ? (
            <CampaignIconAvatar campaign={campaign} size="sm" className="h-5 w-5 rounded-sm" />
          ) : undefined
        }
        action={
          <div className="flex items-center gap-2">
            <OpportunityAnalysisActivityIndicator opportunities={analysisOpportunities || opportunities} />
            {latestRun?.debugTrace?.length ? (
              <Button
                type="button"
                size="icon"
                variant="outline"
                title="Open search debug log"
                aria-label="Open search debug log"
                onClick={() => setDebugRun(latestRun)}
              >
                <Bug className="h-4 w-4" />
              </Button>
            ) : null}
            {campaign && !campaign.enabled ? <Badge tone="warning">Disabled</Badge> : null}
          </div>
        }
        sidebarCollapsed={sidebarCollapsed}
        onToggleSidebar={onToggleSidebar}
      />

      <div
        ref={inboxGridRef}
        className="grid min-h-0 flex-1 overflow-hidden"
        style={{
          gridTemplateColumns: isNewSearchView
            ? "minmax(0, 1fr)"
            : `minmax(320px, 1fr) 1px minmax(420px, ${rightPaneWidth}px)`,
        }}
      >
        <section className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-bl-xl bg-white">
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            {!shouldShowSearchComposer ? (
            <div className="shrink-0 border-b bg-white px-4 py-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-3">
                  <ResultsFilterMenu
                    sourceOptions={sourceOptions}
                    sourceFilter={sourceFilter}
                    riskFilter={riskFilter}
                    statusFilter={statusFilter}
                    websiteFilter={websiteFilter}
                    showWebsiteFilter={sourceOptions.includes("Local Businesses") || websiteFilter !== "all"}
                    hideWeakResults={hideWeakResults}
                    onSourceFilter={onSourceFilter}
                    onRiskFilter={onRiskFilter}
                    onStatusFilter={onStatusFilter}
                    onWebsiteFilter={onWebsiteFilter}
                    onHideWeakResults={onHideWeakResults}
                  />
                  <span
                    className="inline-flex min-w-0"
                    onFocusCapture={openCountsTooltip}
                    onBlurCapture={closeCountsTooltip}
                    onClick={openCountsTooltipAfterPress}
                    onPointerDownCapture={openCountsTooltipAfterPress}
                    onMouseEnter={openCountsTooltip}
                    onMouseLeave={closeCountsTooltip}
                  >
                    <TooltipProvider delay={250}>
                      <Tooltip handle={countsTooltipHandle}>
                        <TooltipTrigger
                          handle={countsTooltipHandle}
                          id={countsTooltipTriggerId}
                          type="button"
                          className="flex h-auto min-w-0 items-center gap-2 truncate rounded-sm border-0 bg-transparent p-0 text-left text-xs text-muted-foreground shadow-none hover:text-foreground"
                        >
                          <span className="truncate">{opportunities.length} visible</span>
                          <span className="h-1 w-1 shrink-0 rounded-full bg-muted-foreground/40" />
                          <span className="truncate">{totalOpportunityCount} total</span>
                        </TooltipTrigger>
                        <TooltipContent side="bottom" align="start">
                          Visible opportunities after filters. Total is the saved pool for this view.
                        </TooltipContent>
                      </Tooltip>
                    </TooltipProvider>
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <ResultsSortMenu resultSort={resultSort} onResultSort={onResultSort} />
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    aria-label={isRunning ? "Checking latest opportunities" : "Check latest opportunities"}
                    title={
                      isRunning
                        ? "Checking latest opportunities..."
                        : "Check latest using the saved search angle. Adds only new unseen thread URLs."
                    }
                    disabled={isRunning || !latestRun?.originalPrompt}
                    onClick={onRetrySearch}
                  >
                    {isRunning ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCcw className="h-4 w-4" />}
                  </Button>
                </div>
              </div>
            </div>
            ) : null}

            <div className="scrollbar-soft min-h-0 flex-1 overflow-y-auto">
              {shouldShowSearchComposer ? (
                renderSearchComposer()
              ) : opportunities.length === 0 ? (
                <div className="grid h-full place-items-center px-6 text-center">
                  <div className="max-w-sm">
                    <div className="text-sm font-medium">No opportunities in this view</div>
                    <p className="mt-2 text-sm leading-6 text-muted-foreground">
                      Run the campaign or adjust filters to show saved discussions.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="divide-y">
                  {opportunities.map((opportunity) => {
                    const isOpportunityDrafting = Boolean(draftingOpportunityCounts[opportunity.id]);
                    const draftError = draftErrors[opportunity.id];

                    return (
                    <div
                      key={opportunity.id}
                      role="button"
                      tabIndex={0}
                      onClick={(event) => selectOpportunityFromRow(event, opportunity, onSelect)}
                      onKeyDown={(event) => selectOpportunityFromKeyboard(event, opportunity, onSelect)}
                      className={cn(
                        "grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto] gap-4 px-4 py-3 text-left text-sm transition hover:bg-muted/45",
                        selectedOpportunity?.id === opportunity.id && "bg-accent/50",
                      )}
                    >
                      <span className="min-w-0">
                        <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                          <SourceIcon source={opportunity.source} />
                          <OpportunityContentKindIcon contentKind={opportunity.contentKind} />
                          <span className="min-w-0 truncate font-medium">{opportunity.title}</span>
                          <OpportunityAnalysisBadge opportunity={opportunity} />
                          <RiskDotMetric label={opportunity.riskLabel} />
                          {opportunity.status !== "new" ? (
                            <DotMetric label={statusLabel(opportunity.status)} dotClassName={statusDotClass(opportunity.status)} />
                          ) : null}
                          {isOpportunityDrafting ? <DraftingBadge /> : null}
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
                          <span className="truncate">{opportunity.community}</span>
                          <span className="h-1 w-1 rounded-full bg-muted-foreground/40" />
                          <span>{opportunity.ageLabel}</span>
                          <span className="h-1 w-1 rounded-full bg-muted-foreground/40" />
                          <span>{opportunity.activityLabel}</span>
                          <span className="h-1 w-1 rounded-full bg-muted-foreground/40" />
                          <span className="truncate">{opportunity.matchReason}</span>
                        </span>
                        <span className="mt-3 flex flex-wrap items-center gap-1.5">
                          <Button
                            size="icon"
                            variant="ghost"
                            title={isOpportunityDrafting ? "Drafting reply" : "Review"}
                            aria-label={isOpportunityDrafting ? "Drafting reply" : "Review"}
                            disabled={isOpportunityDrafting}
                            onClick={() => onReview(opportunity)}
                          >
                            {isOpportunityDrafting ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <MessageSquareText className="h-4 w-4" />
                            )}
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            title={isOpportunityDrafting ? "Drafting reply" : "No-link reply"}
                            aria-label={isOpportunityDrafting ? "Drafting reply" : "No-link reply"}
                            disabled={isOpportunityDrafting}
                            onClick={() => onNoLink(opportunity)}
                          >
                            {isOpportunityDrafting ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Link2Off className="h-4 w-4" />
                            )}
                          </Button>
                          <Button size="icon" variant="ghost" title="Open URL" aria-label="Open URL" onClick={() => onOpen(opportunity)}>
                            <ExternalLink className="h-4 w-4" />
                          </Button>
                          <Button size="icon" variant="ghost" title="Archive" aria-label="Archive" onClick={() => onArchive(opportunity)}>
                            <Archive className="h-4 w-4" />
                          </Button>
                          <Button size="icon" variant="ghost" title="Copy URL" aria-label="Copy URL" onClick={() => onCopyUrl(opportunity)}>
                            <Clipboard className="h-4 w-4" />
                          </Button>
                        </span>
                      </span>
                      <span className="flex shrink-0 flex-col items-end gap-2 text-right">
                        <OpportunityMetricCard ageLabel={opportunity.ageLabel} fitScore={opportunity.fitScore} />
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
                      </span>
                    </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

        </section>

        {!isNewSearchView ? (
          <>
            <div
              role="separator"
              aria-orientation="vertical"
              title="Resize columns"
              className="relative z-10 cursor-col-resize bg-border/80 transition-colors hover:bg-ring"
              onPointerDown={beginInboxResize}
            />

            <aside className="scrollbar-soft min-h-0 overflow-y-auto bg-white/65">
              {selectedOpportunity ? (
                <ThreadDetail
                  opportunity={selectedOpportunity}
                  localLeadProfile={selectedLocalLeadProfile}
                  content={selectedSnapshot?.content}
                  draft={selectedDraft}
                  isDrafting={Boolean(draftingOpportunityCounts[selectedOpportunity.id])}
                  draftError={draftErrors[selectedOpportunity.id]}
                  urlSeen={urlSeen}
                  duplicateWording={duplicateWording}
                  linkUsedToday={linkUsedToday}
                  onDraftMode={(mode) => onDraftMode(selectedOpportunity, mode)}
                  onApprove={() => selectedDraft && onApproveDraft(selectedDraft)}
                  onUpdateDraft={(draftText) => selectedDraft && onUpdateDraft(selectedDraft, draftText)}
                  onManualPosted={() => selectedDraft && onManualPosted(selectedDraft)}
                  onCopyUrl={() => onCopyUrl(selectedOpportunity)}
                  onCopy={() => selectedDraft && onCopyDraft(selectedDraft)}
                  onCopyPayload={(mode) => onCopyPayload(selectedOpportunity, mode)}
                  onPrepareReply={() => onPrepareReply(selectedOpportunity)}
                  onOpen={() => onOpen(selectedOpportunity)}
                  onClose={onCloseDetail}
                  openLabel={openLabel === "Copy URL" ? "Copy thread URL" : "Open in browser"}
                />
              ) : (
                <SearchOverviewPanel
                  campaign={campaign}
                  latestRun={latestRun}
                  savedSearch={selectedSavedSearch}
                  scope={opportunityScope === "run" ? "saved-search" : "campaign"}
                  visibleCount={opportunities.length}
                  totalCount={totalOpportunityCount}
                  savedSearches={savedSearches}
                  checkCount={searchCheckCount}
                  isSyncing={isRunning}
                  syncDisabled={isRunning || !latestRun?.originalPrompt}
                  onSyncSearch={onRetrySearch}
                  onSyncCampaign={onSyncCampaignSearches}
                  onEditCampaign={onEditCampaign}
                  onSelectSavedSearch={onSelectSavedSearch}
                />
              )}
            </aside>
          </>
        ) : null}
      </div>
      <SearchRunDebugDialog run={debugRun} open={Boolean(debugRun)} onOpenChange={(open) => !open && setDebugRun(undefined)} />
    </div>
  );
}
