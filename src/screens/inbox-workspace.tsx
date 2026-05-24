import { FormEvent, type PointerEvent, useEffect, useMemo, useRef, useState } from "react";
import { Bug, ChevronDown, Ellipsis, Loader2, MessageSquareText, RefreshCcw, Trash2 } from "lucide-react";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { ButtonGroup } from "../components/ui/button-group";
import { Menu, MenuContent, MenuGroup, MenuItem, MenuLabel, MenuTrigger } from "../components/ui/menu";
import { createTooltipHandle, Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "../components/ui/tooltip";
import { CampaignIconAvatar } from "../components/campaign/campaign-icon";
import { OpportunityAnalysisActivityIndicator } from "../components/opportunities/opportunity-analysis-activity";
import { OpportunityAiAnalysisBanner } from "../components/opportunities/opportunity-ai-analysis-banner";
import { OpportunityListItem } from "../components/opportunities/opportunity-list-item";
import { ThreadDetail } from "../components/opportunities/thread-detail";
import { BreadcrumbHeader } from "../components/layout/breadcrumb-header";
import { CampaignSearchComposer } from "../components/search/campaign-search-composer";
import { ComposerSearchOptionsMenu, ComposerSourceMenu } from "../components/search/composer-menus";
import { ResultsFilterMenu, ResultsSortMenu } from "../components/search/results-menus";
import { SearchRunDebugDialog } from "../components/search/search-run-debug-dialog";
import { SearchOverviewPanel } from "../components/search/search-overview-panel";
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
  archivedOpportunityCount: number;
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
  onRequestArchivedCleanup: () => void;
  onToggleSavedSearchSyncOnStart: (searchId: string, enabled: boolean) => void;
  onEditCampaign: () => void;
  onSelectSavedSearch: (searchId: string) => void;
  onReview: (opportunity: Opportunity) => void;
  onNoLink: (opportunity: Opportunity) => void;
  onDraftMode: (opportunity: Opportunity, mode: DraftMode, instruction?: string) => void;
  onDraftTemplate: (opportunity: Opportunity, templateId: string, instruction?: string) => void;
  onDraftVisible: (options?: { minFitScore?: number }) => void;
  onSkip: (opportunity: Opportunity) => void;
  onArchive: (opportunity: Opportunity) => void;
  onOpen: (opportunity: Opportunity) => void;
  openLabel: string;
  onCopyUrl: (opportunity: Opportunity) => void;
  onCopyDraft: (draft: Draft) => void;
  onCopyPayload: (opportunity: Opportunity, mode: DraftMode, templateId?: string) => void | Promise<void>;
  onPrepareReply: (opportunity: Opportunity) => void;
  onApproveDraft: (draft: Draft) => void;
  onUpdateDraft: (draft: Draft, draftText: string) => void;
  onManualPosted: (draft: Draft) => void;
  onCloseDetail: () => void;
  onSelect: (opportunity: Opportunity) => void;
};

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
  archivedOpportunityCount,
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
  onRequestArchivedCleanup,
  onToggleSavedSearchSyncOnStart,
  onEditCampaign,
  onSelectSavedSearch,
  onReview,
  onNoLink,
  onDraftMode,
  onDraftTemplate,
  onDraftVisible,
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
  const [, setPendingAiAnalysisPrompt] = useWorkbenchUiField("pendingAiAnalysisPrompt");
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
  const draftThresholds = [80, 70, 60];
  const visibleDraftCount = opportunities.filter((opportunity) => opportunity.status !== "archived").length;
  function visibleDraftCountAbove(minFitScore: number) {
    return opportunities.filter((opportunity) => opportunity.status !== "archived" && opportunity.fitScore > minFitScore).length;
  }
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

  function startOpportunityAiAnalysis(opportunity: Opportunity) {
    setPendingAiAnalysisPrompt({
      campaignId: opportunity.campaignId,
      searchRunId: opportunity.searchRunId,
      opportunityIds: [opportunity.id],
    });
  }

  function startInboxAiAnalysis(opportunityIds: string[]) {
    if (!campaign || !opportunityIds.length) return;
    const firstOpportunity = (analysisOpportunities || opportunities).find((opportunity) =>
      opportunityIds.includes(opportunity.id),
    );
    setPendingAiAnalysisPrompt({
      campaignId: campaign.id,
      searchRunId: firstOpportunity?.searchRunId || latestRun?.id || "",
      opportunityIds,
    });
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
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-background">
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
        <section className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-bl-lg bg-background">
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            {!shouldShowSearchComposer ? (
              <>
                <div className="shrink-0 border-b bg-background/95 px-4 py-3">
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
                      <ButtonGroup>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          aria-label="Draft all visible replies"
                          title={`Draft all visible (${visibleDraftCount})`}
                          className="h-8 px-2.5 text-xs"
                          disabled={isRunning || visibleDraftCount === 0}
                          onClick={() => onDraftVisible()}
                        >
                          <MessageSquareText className="h-4 w-4" aria-hidden="true" />
                          Draft
                        </Button>
                        <Menu>
                          <MenuTrigger
                            render={
                              <Button
                                type="button"
                                variant="outline"
                                size="icon"
                                aria-label="Draft reply options"
                                title="Draft reply options"
                                className="h-8 w-8"
                                disabled={isRunning || visibleDraftCount === 0}
                              >
                                <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                              </Button>
                            }
                          />
                          <MenuContent align="end" className="w-52">
                            <MenuGroup>
                              <MenuLabel>Draft replies</MenuLabel>
                              <MenuItem onClick={() => onDraftVisible()} label={`Draft all visible (${visibleDraftCount})`}>
                                <MessageSquareText className="h-4 w-4" />
                                <span>All visible ({visibleDraftCount})</span>
                              </MenuItem>
                              {draftThresholds.map((threshold) => {
                                const count = visibleDraftCountAbove(threshold);
                                return (
                                  <MenuItem
                                    key={threshold}
                                    disabled={count === 0}
                                    onClick={() => onDraftVisible({ minFitScore: threshold })}
                                    label={`Draft score greater than ${threshold} (${count})`}
                                  >
                                    <MessageSquareText className="h-4 w-4" />
                                    <span>Score &gt; {threshold} ({count})</span>
                                  </MenuItem>
                                );
                              })}
                            </MenuGroup>
                          </MenuContent>
                        </Menu>
                      </ButtonGroup>
                      {archivedOpportunityCount ? (
                        <Menu>
                          <MenuTrigger
                            type="button"
                            aria-label="More inbox actions"
                            title="More inbox actions"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md border bg-background text-muted-foreground transition hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50"
                            disabled={isRunning}
                          >
                            <Ellipsis className="h-4 w-4" aria-hidden="true" />
                          </MenuTrigger>
                          <MenuContent align="end">
                            <MenuGroup>
                              <MenuItem
                                onClick={onRequestArchivedCleanup}
                                label={`Remove archived (${archivedOpportunityCount})`}
                                className="text-destructive data-[highlighted]:bg-destructive/10"
                              >
                                <Trash2 className="h-4 w-4" />
                                <span>Remove archived ({archivedOpportunityCount})</span>
                              </MenuItem>
                            </MenuGroup>
                          </MenuContent>
                        </Menu>
                      ) : null}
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
                <OpportunityAiAnalysisBanner
                  opportunities={analysisOpportunities || opportunities}
                  onStartAnalysis={startInboxAiAnalysis}
                />
              </>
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
                    <OpportunityListItem
                      key={opportunity.id}
                      opportunity={opportunity}
                      selected={selectedOpportunity?.id === opportunity.id}
                      isDrafting={isOpportunityDrafting}
                      draftError={draftError}
                      onSelect={onSelect}
                      onReview={onReview}
                      onNoLink={onNoLink}
                      onOpen={onOpen}
                      onArchive={onArchive}
                      onCopyUrl={onCopyUrl}
                      onSkip={onSkip}
                      onStartAiAnalysis={startOpportunityAiAnalysis}
                    />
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

            <aside className="scrollbar-soft min-h-0 overflow-y-auto bg-muted/20">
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
                  replyTemplates={(campaign?.replyTemplates || []).filter((template) => template.enabled)}
                  onDraftMode={(mode, instruction) => onDraftMode(selectedOpportunity, mode, instruction)}
                  onDraftTemplate={(templateId, instruction) =>
                    onDraftTemplate(selectedOpportunity, templateId, instruction)
                  }
                  onApprove={() => selectedDraft && onApproveDraft(selectedDraft)}
                  onUpdateDraft={(draftText) => selectedDraft && onUpdateDraft(selectedDraft, draftText)}
                  onManualPosted={() => selectedDraft && onManualPosted(selectedDraft)}
                  onCopyUrl={() => onCopyUrl(selectedOpportunity)}
                  onCopy={() => selectedDraft && onCopyDraft(selectedDraft)}
                  onCopyPayload={(mode, templateId) => onCopyPayload(selectedOpportunity, mode, templateId)}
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
                  syncOnStart={selectedSavedSearch?.syncOnStart}
                  onSyncSearch={onRetrySearch}
                  onToggleSyncOnStart={(enabled) => {
                    if (selectedSavedSearch) onToggleSavedSearchSyncOnStart(selectedSavedSearch.id, enabled);
                  }}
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
