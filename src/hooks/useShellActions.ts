import { createBlankRule } from "../data/defaults";
import { normalizeSettingsUpdate } from "../lib/appState";
import { providerActionErrorMessage } from "../lib/providerErrors";
import { searchRunSavedSearchId } from "../lib/searchRuns";
import { nowIso } from "../lib/utils";
import type { LLMProvider, SearchProvider } from "../providers/interfaces";
import { useWorkbenchAppState, useWorkbenchUiField } from "../store/workbenchStore";
import type { AppCommand, AppSettings, AppState, Campaign, GlobalRule, ViewKey } from "../types";

function upsertById<T extends { id: string }>(items: T[], next: T) {
  return items.map((item) => (item.id === next.id ? next : item));
}

export function useShellActions({
  activeLLM,
  activeSearch,
  selectedCampaign,
  availableCodexModels,
  selectedSearchRunIdRef,
  startCreateCampaign,
}: {
  activeLLM: LLMProvider;
  activeSearch: SearchProvider;
  selectedCampaign?: Campaign;
  availableCodexModels: string[];
  selectedSearchRunIdRef: { current: string | undefined };
  startCreateCampaign: () => void;
}) {
  const [state, setState] = useWorkbenchAppState();
  const [view, setView] = useWorkbenchUiField("view");
  const [lastAppView, setLastAppView] = useWorkbenchUiField("lastAppView");
  const [, setActiveCampaignSection] = useWorkbenchUiField("activeCampaignSection");
  const [, setIsCreatingCampaign] = useWorkbenchUiField("isCreatingCampaign");
  const [, setIsEditingCampaign] = useWorkbenchUiField("isEditingCampaign");
  const [, setSelectedSearchRunId] = useWorkbenchUiField("selectedSearchRunId");
  const [, setSelectedOpportunityId] = useWorkbenchUiField("selectedOpportunityId");
  const [, setSearchSourceOverride] = useWorkbenchUiField("searchSourceOverride");
  const [, setProviderTestStatus] = useWorkbenchUiField("providerTestStatus");

  function commit(updater: (current: AppState) => AppState) {
    setState((current) => updater(current));
  }

  function createRule() {
    commit((current) => ({
      ...current,
      globalRules: [...current.globalRules, createBlankRule(current.globalRules.length + 1)],
    }));
  }

  function updateRule(next: GlobalRule) {
    commit((current) => ({
      ...current,
      globalRules: upsertById(current.globalRules, { ...next, updatedAt: nowIso() }).sort(
        (a, b) => a.priority - b.priority,
      ),
    }));
  }

  function deleteRule(id: string) {
    commit((current) => ({
      ...current,
      globalRules: current.globalRules.filter((rule) => rule.id !== id),
    }));
  }

  function updateSettings(next: Partial<AppSettings>) {
    commit((current) => ({
      ...current,
      settings: { ...current.settings, ...normalizeSettingsUpdate(current.settings, next, availableCodexModels) },
    }));
  }

  function navigateView(next: ViewKey) {
    if (next === "settings") {
      if (view !== "settings") setLastAppView(view);
      setView("settings");
      return;
    }
    if (next === "campaigns") {
      if (view !== "campaigns") setLastAppView(view);
      setIsCreatingCampaign(false);
      setIsEditingCampaign(false);
      setActiveCampaignSection("overview");
      setView("campaigns");
      return;
    }
    setView(next);
  }

  function closeSettings() {
    setView(lastAppView === "settings" ? "search" : lastAppView);
  }

  function closeCampaignSettings() {
    setIsCreatingCampaign(false);
    setIsEditingCampaign(false);
    setView(lastAppView === "settings" || lastAppView === "campaigns" ? "search" : lastAppView);
  }

  async function testLLMProvider() {
    setProviderTestStatus("Testing LLM provider...");
    try {
      const response = await activeLLM.rewriteDraft(
        "Provider check: the configured LLM should respond with one short confirmation sentence.",
        "Rewrite as one concise sentence confirming the provider is working.",
      );
      setProviderTestStatus(`LLM OK: ${response.slice(0, 140)}`);
    } catch (error) {
      setProviderTestStatus(providerActionErrorMessage(error, state.settings, "testing the LLM"));
    }
  }

  async function testSearchProvider() {
    setProviderTestStatus("Testing search provider...");
    try {
      const results = await activeSearch.search("people looking for salary in uk", selectedCampaign);
      setProviderTestStatus(`Search OK: ${results.length} results from ${activeSearch.id}`);
    } catch (error) {
      setProviderTestStatus(`Search failed: ${error instanceof Error ? error.message : "Unknown error"}`);
    }
  }

  function selectCampaign(campaignId: string) {
    commit((current) => ({ ...current, selectedCampaignId: campaignId }));
    setSelectedSearchRunId(undefined);
    setSelectedOpportunityId(undefined);
    setSearchSourceOverride(undefined);
    setIsCreatingCampaign(false);
    setIsEditingCampaign(false);
    setView("search");
  }

  function selectSearchRun(campaignId: string, runId: string) {
    commit((current) => ({ ...current, selectedCampaignId: campaignId }));
    setSelectedSearchRunId(runId);
    selectedSearchRunIdRef.current = runId;
    setSelectedOpportunityId(undefined);
    setSearchSourceOverride(undefined);
    setIsCreatingCampaign(false);
    setIsEditingCampaign(false);
    setView("search");
  }

  function selectSavedSearch(searchId: string) {
    setSelectedSearchRunId(searchId);
    selectedSearchRunIdRef.current = searchId;
    setSelectedOpportunityId(undefined);
    setSearchSourceOverride(undefined);
  }

  function selectOpportunity(campaignId: string, searchRunId: string, opportunityId: string) {
    const run = state.searchRuns.find((item) => item.id === searchRunId);
    const savedSearchId = run ? searchRunSavedSearchId(run) : searchRunId;
    commit((current) => ({ ...current, selectedCampaignId: campaignId }));
    setSelectedSearchRunId(savedSearchId);
    selectedSearchRunIdRef.current = savedSearchId;
    setSelectedOpportunityId(opportunityId);
    setSearchSourceOverride(undefined);
    setIsCreatingCampaign(false);
    setIsEditingCampaign(false);
    setView("search");
  }

  function runAppCommand(command: AppCommand) {
    if (command.type === "new-campaign") {
      startCreateCampaign();
      return;
    }

    if (command.type === "view") {
      navigateView(command.view);
      return;
    }

    commit((current) => ({ ...current, selectedCampaignId: command.campaignId }));
    setSelectedOpportunityId(undefined);
    setSearchSourceOverride(undefined);
    setIsCreatingCampaign(false);
    setIsEditingCampaign(false);
    setView("search");

    if (command.type === "search") {
      setSelectedSearchRunId(command.runId);
      selectedSearchRunIdRef.current = command.runId;
      return;
    }

    setSelectedSearchRunId(undefined);
    selectedSearchRunIdRef.current = undefined;
  }

  function deleteHistory(id: string) {
    commit((current) => ({
      ...current,
      history: current.history.filter((item) => item.id !== id),
    }));
  }

  function clearSelectedCampaignHistory() {
    if (!selectedCampaign) return;
    commit((current) => ({
      ...current,
      history: current.history.filter((item) => item.campaignId !== selectedCampaign.id),
    }));
  }

  return {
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
  };
}
