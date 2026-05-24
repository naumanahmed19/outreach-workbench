import { useEffect, useMemo, useRef, type CSSProperties } from "react";
import { AppTitleBar } from "./components/layout/app-title-bar";
import { DeleteConfirmationDialogs } from "./components/layout/delete-confirmation-dialogs";
import { StartAiAnalysisDialog } from "./components/opportunities/start-ai-analysis-dialog";
import { WorkbenchSidebar } from "./components/layout/workbench-sidebar";
import {
  SidebarInset,
  SidebarProvider,
} from "./components/ui/sidebar";
import { Toaster } from "./components/ui/sonner";
import {
  searchProviderOptions,
  searchSourceOptions,
} from "./data/appOptions";
import { useAppCommands } from "./hooks/useAppCommands";
import { useCampaignActions } from "./hooks/useCampaignActions";
import { useCampaignInboxState } from "./hooks/useCampaignInboxState";
import { useDebouncedEffect } from "./hooks/useDebouncedEffect";
import { useDeleteSummaries } from "./hooks/useDeleteSummaries";
import { useDraftActions } from "./hooks/useDraftActions";
import { useOpportunityAiAnalysis } from "./hooks/useOpportunityAiAnalysis";
import { useOpportunitySummaryRefresh } from "./hooks/useOpportunitySummary";
import { useProviderModels } from "./hooks/useProviderModels";
import { useSearchActions } from "./hooks/useSearchActions";
import { useSearchProgress } from "./hooks/useSearchProgress";
import { useShellActions } from "./hooks/useShellActions";
import { useThemePreference } from "./hooks/useThemePreference";
import { sanitizeAppState } from "./lib/appState";
import { copyTextWithFallback } from "./lib/clipboard";
import { isNewSearchDraftId } from "./lib/searchDrafts";
import { createLLMProvider, createSearchProvider } from "./providers/providerFactory";
import { createStorageProvider } from "./storage";
import { useWorkbenchAppState, useWorkbenchUiField } from "./store/workbenchStore";
import { CampaignsScreen } from "./screens/campaigns-screen";
import { DraftQueueScreen } from "./screens/draft-queue-screen";
import { GlobalRulesScreen } from "./screens/global-rules-screen";
import { HistoryScreen } from "./screens/history-screen";
import { InboxWorkspace } from "./screens/inbox-workspace";
import { OverviewScreen } from "./screens/overview-screen";
import { SettingsScreen } from "./screens/settings-screen";
import type { AppState } from "./types";

export default function App() {
  const storage = useMemo(() => createStorageProvider(), []);
  const [state, setState] = useWorkbenchAppState();
  const [loaded, setLoaded] = useWorkbenchUiField("loaded");
  const [view, setView] = useWorkbenchUiField("view");
  const [activeSettingsSection, setActiveSettingsSection] = useWorkbenchUiField("activeSettingsSection");
  const [, setActiveCampaignSection] = useWorkbenchUiField("activeCampaignSection");
  const [runningSearchViewIds] = useWorkbenchUiField("runningSearchViewIds");
  const [runStatus] = useWorkbenchUiField("runStatus");
  const [resultSourceFilter] = useWorkbenchUiField("resultSourceFilter");
  const [selectedSearchRunId] = useWorkbenchUiField("selectedSearchRunId");
  const [pendingSearchRunDelete, setPendingSearchRunDelete] = useWorkbenchUiField("pendingSearchRunDelete");
  const [pendingCampaignDeleteId, setPendingCampaignDeleteId] = useWorkbenchUiField("pendingCampaignDeleteId");
  const [pendingArchivedCleanupCampaignId, setPendingArchivedCleanupCampaignId] = useWorkbenchUiField(
    "pendingArchivedCleanupCampaignId",
  );
  const selectedSearchRunIdRef = useRef<string>();
  const [resultRiskFilter] = useWorkbenchUiField("resultRiskFilter");
  const [resultStatusFilter] = useWorkbenchUiField("resultStatusFilter");
  const [resultWebsiteFilter] = useWorkbenchUiField("resultWebsiteFilter");
  const [hideWeakResults] = useWorkbenchUiField("hideWeakResults");
  const [resultSort] = useWorkbenchUiField("resultSort");
  const [providerTestStatus] = useWorkbenchUiField("providerTestStatus");
  const {
    availableCodexModels,
    availableOpenCodeModels,
    openCodeModelStatus,
    availableOllamaModels,
    ollamaModelStatus,
    availableLmStudioModels,
    lmStudioModelStatus,
    refreshProviderModels,
  } = useProviderModels({
    loaded,
    provider: state.settings.provider,
    compatibleBaseUrl: state.settings.openAiCompatibleBaseUrl,
    compatibleApiKey: state.settings.openAiCompatibleApiKey,
  });
  const [draftingOpportunityCounts] = useWorkbenchUiField("draftingOpportunityCounts");
  const [draftErrors] = useWorkbenchUiField("draftErrors");
  const [regeneratingCampaignTextField] = useWorkbenchUiField("regeneratingCampaignTextField");
  const [generatingSuggestionCampaignId] = useWorkbenchUiField("generatingSuggestionCampaignId");
  const [searchSuggestionIssue] = useWorkbenchUiField("searchSuggestionIssue");
  const [composerFocusNonce] = useWorkbenchUiField("composerFocusNonce");
  const [, setNewCampaignStep] = useWorkbenchUiField("newCampaignStep");
  const [selectedOpportunityId, setSelectedOpportunityId] = useWorkbenchUiField("selectedOpportunityId");
  const [ruleTestText, setRuleTestText] = useWorkbenchUiField("ruleTestText");
  const [importText, setImportText] = useWorkbenchUiField("importText");
  const [sidebarCollapsed] = useWorkbenchUiField("sidebarCollapsed");
  const stateRef = useRef<AppState>(state);
  const {
    setSearchIssue,
    setSearchStatus,
    progressByViewId,
    setSearchTraceViewId,
    resetSearchProgress,
    clearSearchProgress,
    markRunningSearchStepsErrored,
    updateSearchProgress,
  } = useSearchProgress();
  const activeLLM = useMemo(() => createLLMProvider(state.settings), [state.settings]);
  const activeSearch = useMemo(() => createSearchProvider(state.settings), [state.settings]);
  useThemePreference(state.settings.theme);
  useOpportunityAiAnalysis({ activeLLM });
  useOpportunitySummaryRefresh({ activeLLM });
  const selectedCampaign =
    state.campaigns.find((campaign) => campaign.id === state.selectedCampaignId) || state.campaigns[0];
  const {
    updateCampaign,
    deleteCampaign,
    confirmDeleteCampaign,
    startCampaignSearch,
    startEditCampaign,
    startCreateCampaign,
    cancelCreateCampaign,
    submitCreateCampaign,
    fillNewCampaignWithAgent,
    regenerateCampaignText,
    openCampaignAssistantTask,
    generateMoreSearchSuggestions,
    findSourceTargetsWithAgent,
  } = useCampaignActions({
    activeLLM,
    selectedSearchRunIdRef,
    resetSearchProgress,
    setSearchTraceViewId,
  });
  const {
    reviewOpportunity,
    makeNoLink,
    createDraftMode,
    createDraftTemplate,
    draftOpportunities,
    skipOpportunity,
    archiveOpportunity,
    deleteArchivedCampaignOpportunities,
    openThread,
    copyDraft,
    copyThreadUrl,
    copyDraftPayload,
    prepareManualReply,
    approveDraft,
    updateDraftText,
    markManualPosted,
  } = useDraftActions({ activeLLM });

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    selectedSearchRunIdRef.current = selectedSearchRunId;
  }, [selectedSearchRunId]);

  useEffect(() => {
    storage.loadState().then((next) => {
      setState(sanitizeAppState(next));
      setLoaded(true);
      setSelectedOpportunityId(undefined);
    });
  }, [storage]);

  useEffect(() => {
    if (!loaded) return;
    setState((current) => {
      if (current.settings.provider !== "codex") return current;
      const nextModel = availableCodexModels.includes(current.settings.llmModel)
        ? current.settings.llmModel
        : availableCodexModels[0];
      if (nextModel === current.settings.llmModel && current.settings.searchProvider === "codex_web_search") {
        return current;
      }
      return {
        ...current,
        settings: { ...current.settings, llmModel: nextModel, searchProvider: "codex_web_search" },
      };
    });
  }, [availableCodexModels, loaded]);

  useEffect(() => {
    if (!loaded || !availableOpenCodeModels.length) return;
    setState((current) => {
      if (current.settings.provider !== "opencode") return current;
      const nextModel = availableOpenCodeModels.includes(current.settings.llmModel)
        ? current.settings.llmModel
        : availableOpenCodeModels[0];
      if (nextModel === current.settings.llmModel) return current;
      return {
        ...current,
        settings: { ...current.settings, llmModel: nextModel },
      };
    });
  }, [availableOpenCodeModels, loaded]);

  useEffect(() => {
    if (!loaded || !availableOllamaModels.length) return;
    setState((current) => {
      if (current.settings.provider !== "ollama") return current;
      const nextModel = availableOllamaModels.includes(current.settings.llmModel)
        ? current.settings.llmModel
        : availableOllamaModels[0];
      if (nextModel === current.settings.llmModel) return current;
      return {
        ...current,
        settings: { ...current.settings, llmModel: nextModel },
      };
    });
  }, [availableOllamaModels, loaded]);

  useEffect(() => {
    if (!loaded || !availableLmStudioModels.length) return;
    setState((current) => {
      if (current.settings.provider !== "lmstudio") return current;
      const nextModel = availableLmStudioModels.includes(current.settings.llmModel)
        ? current.settings.llmModel
        : availableLmStudioModels[0];
      if (nextModel === current.settings.llmModel) return current;
      return {
        ...current,
        settings: { ...current.settings, llmModel: nextModel },
      };
    });
  }, [availableLmStudioModels, loaded]);

  useEffect(() => {
    if (!loaded || window.__TAURI_INTERNALS__) return;
    setState((current) => {
      if (current.settings.provider === "codex" || current.settings.searchProvider !== "codex_web_search") {
        return current;
      }
      return {
        ...current,
        settings: { ...current.settings, searchProvider: "api_search" },
      };
    });
  }, [loaded, state.settings.provider, state.settings.searchProvider]);

  useDebouncedEffect(
    () => {
      storage.saveState(state).catch(() => undefined);
    },
    [state, storage],
    250,
    loaded,
  );

  const {
    campaignSearchRuns,
    campaignSavedSearches,
    latestRun,
    isNewSearchDraft,
    selectedSavedSearch,
    selectedRun,
    activeSearchViewId,
    isCurrentSearchRunning,
    currentRunStatus,
    currentSearchIssue,
    currentSearchTrace,
    opportunityPool,
    resultSourceOptions,
    visibleOpportunities,
    selectedCampaignHistory,
    selectedOpportunity,
    selectedLocalLeadProfile,
    selectedSnapshot,
    selectedDraft,
    selectedUrlSeen,
    selectedDuplicateWording,
    selectedLinkUsedToday,
  } = useCampaignInboxState({
    state,
    selectedCampaign,
    selectedSearchRunId,
    runningSearchViewIds,
    searchProgressByViewId: progressByViewId,
    resultSourceFilter,
    resultRiskFilter,
    resultStatusFilter,
    resultWebsiteFilter,
    hideWeakResults,
    resultSort,
    selectedOpportunityId,
  });

  const {
    pendingDeleteRun,
    pendingDeleteOpportunityIds,
    pendingDeleteDraftCount,
    pendingDeleteCampaign,
    pendingCampaignDeleteRunCount,
    pendingCampaignDeleteOpportunityIds,
    pendingCampaignDeleteDraftCount,
    pendingCampaignDeleteHistoryCount,
    selectedCampaignArchivedOpportunityCount,
    pendingArchivedCleanupCampaign,
    pendingArchivedCleanupOpportunityIds,
    pendingArchivedCleanupDraftCount,
    pendingArchivedCleanupSnapshotCount,
    pendingArchivedCleanupHistoryCount,
    pendingArchivedCleanupLeadProfileCount,
  } = useDeleteSummaries({
    state,
    pendingSearchRunDelete,
    pendingCampaignDeleteId,
    pendingArchivedCleanupCampaignId,
    selectedCampaignId: selectedCampaign?.id,
  });
  const {
    handlePromptSubmit,
    retryLatestSearch,
    syncCampaignSavedSearches,
    syncStartupSavedSearches,
    toggleSavedSearchSyncOnStart,
    deleteSearchRun,
    confirmDeleteSearchRun,
  } = useSearchActions({
    activeLLM,
    selectedCampaign,
    selectedRun,
    latestRun,
    selectedSavedSearch,
    campaignSavedSearches,
    activeSearchViewId,
    selectedOpportunity,
    stateRef,
    selectedSearchRunIdRef,
    resetSearchProgress,
    setSearchIssue,
    setSearchStatus,
    setSearchTraceViewId,
    updateSearchProgress,
    markRunningSearchStepsErrored,
    clearSearchProgress,
  });
  const {
    updateRule,
    createRule,
    deleteRule,
    updateSettings,
    navigateView,
    closeSettings,
    closeCampaignSettings,
    testLLMProvider,
    testSearchProvider,
    selectCampaign,
    selectSearchRun,
    selectSavedSearch,
    selectOpportunity,
    runAppCommand,
    deleteHistory,
    clearSelectedCampaignHistory,
  } = useShellActions({
    activeLLM,
    activeSearch,
    selectedCampaign,
    availableCodexModels,
    selectedSearchRunIdRef,
    startCreateCampaign,
  });

  const appCommands = useAppCommands(state);

  const startupSyncStartedRef = useRef(false);
  useEffect(() => {
    if (!loaded || startupSyncStartedRef.current) return;
    startupSyncStartedRef.current = true;
    void syncStartupSavedSearches();
  }, [loaded, syncStartupSavedSearches]);

  const appBusy = !loaded;

  return (
    <SidebarProvider
      style={
        {
          "--sidebar-width": "288px",
          "--header-height": "3.5rem",
        } as CSSProperties
      }
    >
      <DeleteConfirmationDialogs
        searchRunOpen={Boolean(pendingSearchRunDelete)}
        onSearchRunOpenChange={(open) => {
          if (!open) setPendingSearchRunDelete(undefined);
        }}
        searchPrompt={pendingDeleteRun?.originalPrompt}
        searchResultCount={pendingDeleteOpportunityIds.length}
        searchDraftCount={pendingDeleteDraftCount}
        onConfirmSearchRun={confirmDeleteSearchRun}
        campaignOpen={Boolean(pendingCampaignDeleteId)}
        onCampaignOpenChange={(open) => {
          if (!open) setPendingCampaignDeleteId(undefined);
        }}
        campaignName={pendingDeleteCampaign?.name}
        campaignSearchCount={pendingCampaignDeleteRunCount}
        campaignResultCount={pendingCampaignDeleteOpportunityIds.length}
        campaignDraftCount={pendingCampaignDeleteDraftCount}
        campaignHistoryCount={pendingCampaignDeleteHistoryCount}
        onConfirmCampaign={confirmDeleteCampaign}
        archivedCleanupOpen={Boolean(pendingArchivedCleanupCampaignId)}
        onArchivedCleanupOpenChange={(open) => {
          if (!open) setPendingArchivedCleanupCampaignId(undefined);
        }}
        archivedCleanupCampaignName={pendingArchivedCleanupCampaign?.name}
        archivedCleanupResultCount={pendingArchivedCleanupOpportunityIds.length}
        archivedCleanupDraftCount={pendingArchivedCleanupDraftCount}
        archivedCleanupSnapshotCount={pendingArchivedCleanupSnapshotCount}
        archivedCleanupHistoryCount={pendingArchivedCleanupHistoryCount}
        archivedCleanupLeadProfileCount={pendingArchivedCleanupLeadProfileCount}
        onConfirmArchivedCleanup={() => {
          if (pendingArchivedCleanupCampaignId) {
            deleteArchivedCampaignOpportunities(pendingArchivedCleanupCampaignId);
            setPendingArchivedCleanupCampaignId(undefined);
          }
        }}
      />
      <StartAiAnalysisDialog />
      <AppTitleBar commands={appCommands} onSelectCommand={runAppCommand} />
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {!sidebarCollapsed ? (
          <WorkbenchSidebar
            onViewChange={navigateView}
            onSettingsSectionChange={setActiveSettingsSection}
            onSettingsBack={closeSettings}
            onCampaignSectionChange={setActiveCampaignSection}
            onNewCampaignStep={setNewCampaignStep}
            onCampaignBack={closeCampaignSettings}
            onCreateCampaign={startCreateCampaign}
            onEditCampaign={startEditCampaign}
            onSelectCampaign={selectCampaign}
            onStartCampaignSearch={startCampaignSearch}
            onSelectSearchRun={selectSearchRun}
            onDeleteSearchRun={deleteSearchRun}
            onOpenCampaignAssistantTask={openCampaignAssistantTask}
          />
        ) : null}
        <SidebarInset>
          <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-background">
            {appBusy ? (
              <div className="grid h-full place-items-center text-sm text-muted-foreground">Loading workspace...</div>
            ) : (
              <>
                {view === "search" ? (
                  <InboxWorkspace
                    campaign={selectedCampaign}
                    latestRun={isNewSearchDraft ? undefined : selectedRun || latestRun}
                    opportunityScope={isNewSearchDraft ? "new" : selectedRun ? "run" : "campaign"}
                    searchRunCount={campaignSavedSearches.length}
                    searchCheckCount={selectedSavedSearch ? selectedSavedSearch.runs.length : campaignSearchRuns.length}
                    savedSearches={campaignSavedSearches}
                    selectedSavedSearch={selectedSavedSearch}
                    savedSearchPrompts={campaignSavedSearches.map((search) => search.originalPrompt)}
                    opportunities={visibleOpportunities}
                    analysisOpportunities={opportunityPool}
                    totalOpportunityCount={opportunityPool.length}
                    archivedOpportunityCount={selectedCampaignArchivedOpportunityCount}
                    sourceOptions={resultSourceOptions}
                    selectedOpportunity={selectedOpportunity}
                    selectedLocalLeadProfile={selectedLocalLeadProfile}
                    selectedSnapshot={selectedSnapshot}
                    selectedDraft={selectedDraft}
                    urlSeen={selectedUrlSeen}
                    duplicateWording={selectedDuplicateWording}
                    linkUsedToday={selectedLinkUsedToday}
                    composerFocusNonce={composerFocusNonce}
                    isRunning={isCurrentSearchRunning}
                    runStatus={currentRunStatus || runStatus}
                    searchIssue={currentSearchIssue}
                    searchTrace={currentSearchTrace}
                    draftingOpportunityCounts={draftingOpportunityCounts}
                    draftErrors={draftErrors}
                    onUpdateSettings={updateSettings}
                    onGenerateSearchSuggestions={() => generateMoreSearchSuggestions(selectedCampaign)}
                    isGeneratingSearchSuggestions={generatingSuggestionCampaignId === selectedCampaign?.id}
                    searchSuggestionIssue={searchSuggestionIssue}
                    onSubmit={handlePromptSubmit}
                    onCopyTraceText={copyTextWithFallback}
                    onRetrySearch={retryLatestSearch}
                    onSyncCampaignSearches={syncCampaignSavedSearches}
                    onRequestArchivedCleanup={() => {
                      if (selectedCampaign) setPendingArchivedCleanupCampaignId(selectedCampaign.id);
                    }}
                    onToggleSavedSearchSyncOnStart={toggleSavedSearchSyncOnStart}
                    onEditCampaign={() => selectedCampaign && startEditCampaign(selectedCampaign.id)}
                    onSelectSavedSearch={selectSavedSearch}
                    onReview={reviewOpportunity}
                    onNoLink={makeNoLink}
                    onDraftMode={createDraftMode}
                    onDraftTemplate={createDraftTemplate}
                    onDraftVisible={(options) => {
                      void draftOpportunities(visibleOpportunities, options);
                    }}
                    onSkip={skipOpportunity}
                    onArchive={archiveOpportunity}
                    onOpen={openThread}
                    openLabel="Open thread"
                    onCopyUrl={copyThreadUrl}
                    onCopyDraft={copyDraft}
                    onCopyPayload={copyDraftPayload}
                    onPrepareReply={prepareManualReply}
                    onApproveDraft={approveDraft}
                    onUpdateDraft={updateDraftText}
                    onManualPosted={markManualPosted}
                    onCloseDetail={() => setSelectedOpportunityId(undefined)}
                    onSelect={(opportunity) => {
                      setSelectedOpportunityId(opportunity.id);
                    }}
                  />
                ) : null}
                {view === "overview" ? (
                  <OverviewScreen
                    campaigns={state.campaigns}
                    searchRuns={state.searchRuns}
                    opportunities={state.opportunities}
                    drafts={state.drafts}
                    onSelectCampaign={selectCampaign}
                    onSelectSearchRun={selectSearchRun}
                    onSelectOpportunity={selectOpportunity}
                    onCreateCampaign={startCreateCampaign}
                    onOpenDrafts={() => navigateView("drafts")}
                  />
                ) : null}
                {view === "campaigns" ? (
                  <CampaignsScreen
                    searchSourceOptions={searchSourceOptions}
                    onFillNewCampaignWithAgent={fillNewCampaignWithAgent}
                    onFindSourceTargets={findSourceTargetsWithAgent}
                    onRegenerateText={regenerateCampaignText}
                    regeneratingTextField={regeneratingCampaignTextField}
                    onCreate={startCreateCampaign}
                    onEdit={startEditCampaign}
                    onSelectCampaign={selectCampaign}
                    onStartSearch={startCampaignSearch}
                    onSelectSearchRun={selectSearchRun}
                    onSubmitCreate={submitCreateCampaign}
                    onCancelCreate={cancelCreateCampaign}
                    onUpdate={updateCampaign}
                    onDelete={deleteCampaign}
                  />
                ) : null}
                {view === "drafts" ? (
                  <DraftQueueScreen
                    drafts={state.drafts}
                    opportunities={state.opportunities}
                    campaigns={state.campaigns}
                    onCopy={copyDraft}
                    onApprove={approveDraft}
                    onUpdate={updateDraftText}
                    onManualPosted={markManualPosted}
                    onPrepareReply={async (draft) => {
                      const opportunity = state.opportunities.find((item) => item.id === draft.opportunityId);
                      if (opportunity) await prepareManualReply(opportunity);
                    }}
                    openLabel="Open thread"
                    onOpen={async (draft) => {
                      const opportunity = state.opportunities.find((item) => item.id === draft.opportunityId);
                      if (opportunity) await openThread(opportunity);
                    }}
                  />
                ) : null}
                {view === "settings" && activeSettingsSection === "rules" ? (
                  <GlobalRulesScreen
                    rules={state.globalRules}
                    history={state.history}
                    linkUsage={state.linkUsage}
                    ruleTestText={ruleTestText}
                    onRuleTestText={setRuleTestText}
                    onCreate={createRule}
                    onUpdate={updateRule}
                    onDelete={deleteRule}
                  />
                ) : null}
                {view === "settings" && activeSettingsSection === "history" ? (
                  <HistoryScreen
                    history={selectedCampaignHistory}
                    campaign={selectedCampaign}
                    onDelete={deleteHistory}
                    onClearCampaign={clearSelectedCampaignHistory}
                  />
                ) : null}
                {view === "settings" && activeSettingsSection !== "rules" && activeSettingsSection !== "history" ? (
                  <SettingsScreen
                    settings={state.settings}
                    activeSection={activeSettingsSection}
                    searchProviderOptions={searchProviderOptions}
                    codexModels={availableCodexModels}
                    openCodeModels={availableOpenCodeModels}
                    openCodeStatus={openCodeModelStatus}
                    ollamaModels={availableOllamaModels}
                    ollamaStatus={ollamaModelStatus}
                    lmStudioModels={availableLmStudioModels}
                    lmStudioStatus={lmStudioModelStatus}
                    providerTestStatus={providerTestStatus}
                    onRefreshModels={refreshProviderModels}
                    onUpdate={updateSettings}
                    onTestLLM={testLLMProvider}
                    onTestSearch={testSearchProvider}
                    exportJson={JSON.stringify(state, null, 2)}
                    importText={importText}
                    onImportText={setImportText}
                    onImport={async () => {
                      const imported = await storage.importState(importText);
                      setState(sanitizeAppState(imported, availableCodexModels));
                      setImportText("");
                    }}
                  />
                ) : null}
              </>
            )}
          </main>
        </SidebarInset>
      </div>
      <Toaster />
    </SidebarProvider>
  );
}
