import { type FormEvent, type MutableRefObject } from "react";
import { toast } from "sonner";
import { runAgentPipeline } from "../lib/agentPipeline";
import { waitForBrowserPaint } from "../lib/browserPaint";
import { campaignDefaultSearchPrompt } from "../prompts";
import { isLocalBusinessOnlyCampaign } from "../lib/localBusinessCampaign";
import { opportunityKey } from "../lib/opportunityUtils";
import { errorMessage } from "../lib/providerErrors";
import { groupSearchRunsBySavedSearch, searchRunSavedSearchId, type SavedSearchGroup } from "../lib/searchRuns";
import { createId, nowIso } from "../lib/utils";
import { createSearchProvider } from "../providers/providerFactory";
import type { LLMProvider } from "../providers/interfaces";
import { useWorkbenchAppState, useWorkbenchUiField, workbenchStore } from "../store/workbenchStore";
import type {
  AppState,
  Campaign,
  Opportunity,
  PipelineProgressEvent,
  SearchRun,
  SearchSource,
} from "../types";

function countLabel(count: number, singular: string, plural = `${singular}s`) {
  return `${count} ${count === 1 ? singular : plural}`;
}

function compactPrompt(value: string) {
  const compact = value.replace(/\s+/g, " ").trim();
  return compact.length > 90 ? `${compact.slice(0, 87)}...` : compact;
}

function validSourceScopeForCampaign(sources: SearchSource[] | undefined, campaign: Campaign) {
  if (!sources?.length) return undefined;
  const enabledSources = new Set(campaign.enabledSearchSources);
  const sourceScope = sources.filter((source) => enabledSources.has(source));
  return sourceScope.length ? sourceScope : undefined;
}

function searchProviderIssue(snapshot: unknown) {
  const text = JSON.stringify(snapshot || {}).toLowerCase();
  const hasTimeout = text.includes("timed out") || text.includes("timeout");
  const hasForbidden = text.includes("403 forbidden") || text.includes("\"403");
  const hasManualOnly = hasNonEmptyManualOnlySources(snapshot) || text.includes("manual/custom sources skipped");
  const hasMissingPlacesKey = text.includes("google places api key missing");
  const hasPlacesFilterRemoval = hasAllPlacesCandidatesRemovedByFilters(snapshot);
  const hasPlacesInvalidRequest = text.includes("google places search failed with invalid_request");

  if (hasMissingPlacesKey) {
    return "Local Businesses search needs a Google Places API key. Add it in Settings > Search, then run the search again.";
  }
  if (hasPlacesFilterRemoval) {
    return "Local Businesses found Places candidates, but the lead filters removed all of them. Try a broader prompt or relax no-website/category/location filters.";
  }
  if (hasPlacesInvalidRequest) {
    return 'Google Places rejected the local business query. Try a simple category plus location, for example "dentists in Lahore".';
  }
  if (hasTimeout && hasForbidden) {
    return "Search providers failed before ranking: agent web search timed out and Reddit API fallback was blocked with 403. Try again, switch to Codex web search/desktop search, broaden enabled sources, or paste public thread URLs.";
  }
  if (hasTimeout) {
    return "Search provider timed out before ranking. Try a narrower search angle, fewer enabled sources, or run it again.";
  }
  if (hasForbidden) {
    return "Reddit API fallback was blocked with 403 before ranking. Try agent web search, paste thread URLs, or use another source/provider.";
  }
  if (hasManualOnly) {
    return "Only manual/custom sources were available to fallback search. Use agent web search for those sources or paste public thread URLs.";
  }
  return "No raw source results came back, so there was nothing to rank. Try a broader search angle or switch search provider.";
}

function hasAllPlacesCandidatesRemovedByFilters(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  if (Array.isArray(value)) return value.some(hasAllPlacesCandidatesRemovedByFilters);
  const input = value as Record<string, unknown>;
  const removed = input.removedByFilters;
  if (removed && typeof removed === "object") {
    const preFilterCount = typeof input.preFilterCount === "number" ? input.preFilterCount : 0;
    const resultCount = typeof input.resultCount === "number" ? input.resultCount : undefined;
    let removedCount = 0;
    for (const count of Object.values(removed as Record<string, unknown>)) {
      if (typeof count === "number") removedCount += count;
    }
    if (preFilterCount > 0 && resultCount === 0 && removedCount > 0) return true;
  }
  return Object.values(input).some(hasAllPlacesCandidatesRemovedByFilters);
}

function hasNonEmptyManualOnlySources(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  if (Array.isArray(value)) return value.some(hasNonEmptyManualOnlySources);
  const input = value as Record<string, unknown>;
  if (Array.isArray(input.manualOnlySources) && input.manualOnlySources.length > 0) return true;
  return Object.values(input).some(hasNonEmptyManualOnlySources);
}

export function useSearchActions({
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
}: {
  activeLLM: LLMProvider;
  selectedCampaign?: Campaign;
  selectedRun?: SearchRun;
  latestRun?: SearchRun;
  selectedSavedSearch?: SavedSearchGroup;
  campaignSavedSearches: SavedSearchGroup[];
  activeSearchViewId?: string;
  selectedOpportunity?: Opportunity;
  stateRef: MutableRefObject<AppState>;
  selectedSearchRunIdRef: MutableRefObject<string | undefined>;
  resetSearchProgress: (viewId?: string, status?: string) => void;
  setSearchIssue: (viewId: string | undefined, message: string) => void;
  setSearchStatus: (viewId: string | undefined, status: string) => void;
  setSearchTraceViewId: (id: string | undefined) => void;
  updateSearchProgress: (viewId: string | undefined, event: PipelineProgressEvent) => void;
  markRunningSearchStepsErrored: (viewId: string | undefined, message: string) => void;
  clearSearchProgress: (viewId?: string) => void;
}) {
  const [state, setState] = useWorkbenchAppState();
  const [prompt, setPrompt] = useWorkbenchUiField("prompt");
  const [submittedPrompt, setSubmittedPrompt] = useWorkbenchUiField("submittedPrompt");
  const [, setRunStatus] = useWorkbenchUiField("runStatus");
  const [selectedSearchRunId, setSelectedSearchRunId] = useWorkbenchUiField("selectedSearchRunId");
  const [pendingSearchRunDelete, setPendingSearchRunDelete] = useWorkbenchUiField("pendingSearchRunDelete");
  const [, setPendingAiAnalysisPrompt] = useWorkbenchUiField("pendingAiAnalysisPrompt");
  const [searchSourceOverride] = useWorkbenchUiField("searchSourceOverride");
  const [, setSelectedOpportunityId] = useWorkbenchUiField("selectedOpportunityId");

  function commit(updater: (current: AppState) => AppState) {
    setState((current) => updater(current));
  }

  function currentRunningSearchViewIds() {
    return workbenchStore.getSnapshot().ui.runningSearchViewIds;
  }

  function isSearchViewRunning(viewId?: string) {
    return Boolean(viewId && currentRunningSearchViewIds().includes(viewId));
  }

  function setSearchViewRunning(viewId: string, running: boolean) {
    const current = currentRunningSearchViewIds();
    const next = running
      ? current.includes(viewId)
        ? current
        : [...current, viewId]
      : current.filter((id) => id !== viewId);
    const lastRunningViewId = next.length ? next[next.length - 1] : undefined;
    workbenchStore.patchUi({
      runningSearchViewIds: next,
      runningSearchViewId: lastRunningViewId,
      isRunning: next.length > 0,
    });
  }

  async function runSearch(
    searchPrompt: string,
    campaignOverride?: Campaign,
    options?: {
      preferLatest?: boolean;
      targetSavedSearchId?: string;
      preserveSelection?: boolean;
      searchSources?: SearchSource[];
      useComposerSourceOverride?: boolean;
    },
  ) {
    const trimmedPrompt = searchPrompt.trim();
    const campaignForRun = campaignOverride || selectedCampaign;
    if (!campaignForRun) return;
    const isLatestCheck = options?.preferLatest || !trimmedPrompt;
    const currentState = stateRef.current;
    const selectedViewId = selectedSearchRunIdRef.current;
    const campaignRunsForRun = currentState.searchRuns.filter((run) => run.campaignId === campaignForRun.id);
    const campaignSavedSearchesForRun = groupSearchRunsBySavedSearch(campaignRunsForRun);
    const selectedSavedSearchForCampaign = campaignSavedSearchesForRun.find((search) => search.id === selectedViewId);
    const latestSavedSearchForCampaign = campaignSavedSearchesForRun[0];
    const requestedSavedSearchForCampaign = options?.targetSavedSearchId
      ? campaignSavedSearchesForRun.find((search) => search.id === options.targetSavedSearchId)
      : undefined;
    const savedSearchForRun = requestedSavedSearchForCampaign || (isLatestCheck
      ? selectedSavedSearchForCampaign || latestSavedSearchForCampaign
      : undefined);
    const targetSavedSearchId = savedSearchForRun?.id;
    const sourceScope = validSourceScopeForCampaign(
      options?.searchSources ||
        (isLatestCheck ? savedSearchForRun?.searchSources : undefined) ||
        (options?.useComposerSourceOverride && searchSourceOverride ? [searchSourceOverride] : undefined),
      campaignForRun,
    );
    const campaignForSearch = sourceScope
      ? { ...campaignForRun, enabledSearchSources: sourceScope }
      : campaignForRun;
    const effectivePrompt = trimmedPrompt || campaignDefaultSearchPrompt(campaignForSearch);
    if (!effectivePrompt.trim()) {
      setSearchIssue(activeSearchViewId, "Add a little campaign setup first, then search can run without a separate angle.");
      return;
    }
    const stateForRun = isLatestCheck
      ? { ...currentState, settings: { ...currentState.settings, searchSort: "latest" as const } }
      : currentState;
    const searchForRun = createSearchProvider(stateForRun.settings, campaignForSearch);
    const pendingRunId = createId("run");
    const savedSearchId = targetSavedSearchId || pendingRunId;
    const runViewId = savedSearchId;
    if (isSearchViewRunning(runViewId)) {
      setSearchIssue(runViewId, "This search is already running.");
      return;
    }
    const pendingRun: SearchRun = {
      id: pendingRunId,
      savedSearchId,
      campaignId: campaignForRun.id,
      searchSources: sourceScope,
      originalPrompt: effectivePrompt,
      enhancedPrompt: "",
      generatedQueries: [],
      resultCount: 0,
      createdAt: nowIso(),
    };

    if (campaignForRun.id !== currentState.selectedCampaignId) {
      commit((current) => ({ ...current, selectedCampaignId: campaignForRun.id }));
    }
    setState((current) => {
      const next = {
        ...current,
        searchRuns: [pendingRun, ...current.searchRuns.filter((run) => run.id !== pendingRun.id)],
      };
      stateRef.current = next;
      return next;
    });
    if (!options?.preserveSelection) {
      setSelectedSearchRunId(runViewId);
      selectedSearchRunIdRef.current = runViewId;
    }
    setSearchViewRunning(runViewId, true);
    if (!options?.preserveSelection) setSearchTraceViewId(runViewId);
    setSelectedOpportunityId(undefined);
    setSearchIssue(runViewId, "");
    setSubmittedPrompt(effectivePrompt);
    resetSearchProgress(runViewId, "Preparing search...");
    setRunStatus("Preparing search...");
    setSearchStatus(runViewId, "Preparing search...");
    if (!options?.preserveSelection) {
      toast.info("Search started", {
        description: compactPrompt(effectivePrompt),
        duration: 3500,
      });
    }
    await waitForBrowserPaint();
    try {
      const result = await runAgentPipeline({
        prompt: effectivePrompt,
        campaign: campaignForSearch,
        state: stateForRun,
        llm: activeLLM,
        search: searchForRun,
        searchRunId: pendingRunId,
        onProgress: (event) => updateSearchProgress(runViewId, event),
      });
      updateSearchProgress(runViewId, {
        stage: "store_results",
        label: "Save",
        status: "running",
        detail: "Writing local history",
        traceTitle: "Saving run locally",
        traceInput: {
          searchRunId: result.searchRun.id,
          opportunities: result.opportunities.length,
          snapshots: result.snapshots.length,
        },
      });
      const existingCampaignUrls = new Set(
        stateRef.current.opportunities
          .filter((opportunity) => opportunity.campaignId === campaignForRun.id)
          .map((opportunity) => opportunityKey(opportunity)),
      );
      const matchedOpportunityKeys = Array.from(new Set(result.opportunities.map((opportunity) => opportunityKey(opportunity))));
      const newOpportunities = result.opportunities.filter(
        (opportunity) => !existingCampaignUrls.has(opportunityKey(opportunity)),
      );
      const aiAnalysisOpportunityIds = newOpportunities
        .filter((opportunity) => (opportunity.analysisStatus || "local") === "local")
        .map((opportunity) => opportunity.id);
      const newOpportunityIds = new Set(newOpportunities.map((opportunity) => opportunity.id));
      const newSnapshots = result.snapshots.filter((snapshot) => newOpportunityIds.has(snapshot.opportunityId));
      const newLocalLeadProfiles = result.localLeadProfiles.filter((profile) =>
        newOpportunityIds.has(profile.opportunityId),
      );
      const duplicateOpportunityCount = Math.max(0, result.opportunities.length - newOpportunities.length);
      const localBusinessOnly = isLocalBusinessOnlyCampaign(campaignForSearch);
      const duplicateStatusMessage = localBusinessOnly
        ? `Search ready. ${countLabel(duplicateOpportunityCount, "saved lead")} already matched this search; no new leads were added.`
        : `Search ready. ${countLabel(duplicateOpportunityCount, "saved opportunity", "saved opportunities")} already matched this search; no new opportunities were added.`;
      const isNewSavedSearch = !targetSavedSearchId;
      const savedSearchRun = {
        ...result.searchRun,
        savedSearchId,
        searchSources: sourceScope,
        matchedOpportunityKeys,
        resultCount: newOpportunities.length,
      };
      const providerIssue = searchProviderIssue(searchForRun.getDebugSnapshot?.());
      const readyStatus = !result.opportunities.length
        ? providerIssue
        : newOpportunities.length
        ? `Search ready. ${newOpportunities.length} new unique opportunit${
            newOpportunities.length === 1 ? "y" : "ies"
          } saved${targetSavedSearchId ? " to this saved search" : ""}.`
        : duplicateStatusMessage;
      setRunStatus(readyStatus);
      setSearchStatus(runViewId, readyStatus);
      const stillViewingRun = !options?.preserveSelection && selectedSearchRunIdRef.current === runViewId;
      if (stillViewingRun) {
        setSelectedSearchRunId(savedSearchId);
        selectedSearchRunIdRef.current = savedSearchId;
        setSearchTraceViewId(savedSearchId);
      }
      setState((current) => {
        const next = {
          ...current,
          searchRuns: [savedSearchRun, ...current.searchRuns.filter((run) => run.id !== savedSearchRun.id)],
          opportunities: [...newOpportunities, ...current.opportunities],
          localLeadProfiles: [...newLocalLeadProfiles, ...current.localLeadProfiles],
          threadSnapshots: [...newSnapshots, ...current.threadSnapshots],
          llmRuns: [...result.llmRuns, ...current.llmRuns],
        };
        stateRef.current = next;
        return next;
      });
      updateSearchProgress(runViewId, {
        stage: "store_results",
        label: "Save",
        status: "complete",
        detail: newOpportunities.length
          ? `${newOpportunities.length} new saved locally`
          : result.opportunities.length
            ? `${duplicateOpportunityCount} already saved locally`
            : "0 saved locally",
        traceTitle: "Saved run locally",
        traceOutput: {
          searchRunId: savedSearchRun.id,
          savedSearchId,
          foundOpportunities: result.opportunities.length,
          savedOpportunities: newOpportunities.length,
          duplicatesAlreadyInCampaign: duplicateOpportunityCount,
          matchedSavedResults: matchedOpportunityKeys.length,
        },
      });
      if (!result.opportunities.length) {
        setSearchIssue(runViewId, providerIssue);
      }
      if (!options?.preserveSelection) {
        if (newOpportunities.length) {
          toast.success(isNewSavedSearch ? "Saved search added" : "Search updated", {
            description: `${countLabel(newOpportunities.length, "new result")} saved for ${campaignForRun.name}.`,
          });
          if (aiAnalysisOpportunityIds.length) {
            setPendingAiAnalysisPrompt({
              campaignId: campaignForRun.id,
              searchRunId: savedSearchId,
              opportunityIds: aiAnalysisOpportunityIds,
            });
          }
        } else {
          const notifySearchFinished = result.opportunities.length ? toast.info : toast.warning;
          notifySearchFinished("Search finished", {
            description: result.opportunities.length
              ? localBusinessOnly
                ? "Matching businesses were already saved and are shown in this search."
                : "Matching thread URLs were already saved and are shown in this search."
              : providerIssue,
          });
        }
      }
      if (stillViewingRun) setSelectedOpportunityId(undefined);
    } catch (error) {
      const message = errorMessage(error, "Unknown provider error");
      const stillViewingRun = selectedSearchRunIdRef.current === runViewId;
      setSearchIssue(runViewId, message);
      setSearchStatus(runViewId, `Provider failed: ${message}`);
      if (stillViewingRun) {
        setRunStatus(`Provider failed: ${message}`);
      }
      updateSearchProgress(runViewId, {
        stage: "store_results",
        label: "Run failed",
        status: "error",
        detail: message,
        traceTitle: "Run failed",
        traceOutput: message,
      });
      markRunningSearchStepsErrored(runViewId, message);
      toast.error("Search failed", {
        description: message,
      });
    } finally {
      setSearchViewRunning(runViewId, false);
    }
  }

  async function handlePromptSubmit(event: FormEvent) {
    event.preventDefault();
    const searchPrompt = prompt.trim();
    if (!selectedCampaign || isSearchViewRunning(activeSearchViewId)) return;
    setPrompt("");
    await runSearch(searchPrompt, undefined, { useComposerSourceOverride: true });
  }

  async function retryLatestSearch() {
    await runSearch(selectedRun?.originalPrompt || latestRun?.originalPrompt || submittedPrompt || prompt, undefined, {
      preferLatest: true,
      targetSavedSearchId: selectedSavedSearch?.id,
    });
  }

  async function syncCampaignSavedSearches() {
    if (!selectedCampaign || !campaignSavedSearches.length) return;
    const runningSearchIds = new Set(currentRunningSearchViewIds());
    const searchesToSync = campaignSavedSearches.filter((savedSearch) => !runningSearchIds.has(savedSearch.id));
    if (!searchesToSync.length) {
      toast.info("Sync already running", {
        description: `${selectedCampaign.name} has no idle saved searches to queue right now.`,
      });
      return;
    }
    setRunStatus(`Syncing ${searchesToSync.length} saved search${searchesToSync.length === 1 ? "" : "es"}...`);
    toast.info("Sync started", {
      description: `${countLabel(searchesToSync.length, "saved search", "saved searches")} queued for ${selectedCampaign.name}.`,
    });
    await Promise.all(
      searchesToSync.map((savedSearch) => runSearch(savedSearch.originalPrompt, selectedCampaign, {
        preferLatest: true,
        targetSavedSearchId: savedSearch.id,
        preserveSelection: true,
      })),
    );
    setRunStatus(`Synced ${searchesToSync.length} saved search${searchesToSync.length === 1 ? "" : "es"}.`);
    toast.success("Sync complete", {
      description: `${countLabel(searchesToSync.length, "saved search", "saved searches")} checked.`,
    });
  }

  function deleteSearchRun(campaignId: string, runId: string) {
    const run = state.searchRuns.find(
      (item) => item.campaignId === campaignId && (item.id === runId || searchRunSavedSearchId(item) === runId),
    );
    if (!run) return;
    setPendingSearchRunDelete({ campaignId, runId: searchRunSavedSearchId(run) });
  }

  function confirmDeleteSearchRun() {
    if (!pendingSearchRunDelete) return;
    const { runId } = pendingSearchRunDelete;
    const deletedPrompt = state.searchRuns.find(
      (run) => run.campaignId === pendingSearchRunDelete.campaignId && searchRunSavedSearchId(run) === runId,
    )?.originalPrompt;
    const deletedRunIds = new Set(
      state.searchRuns
        .filter((run) => run.campaignId === pendingSearchRunDelete.campaignId && searchRunSavedSearchId(run) === runId)
        .map((run) => run.id),
    );
    const deletedOpportunityIds = new Set(
      state.opportunities
        .filter((opportunity) => deletedRunIds.has(opportunity.searchRunId))
        .map((opportunity) => opportunity.id),
    );

    commit((current) => ({
      ...current,
      searchRuns: current.searchRuns.filter((item) => !deletedRunIds.has(item.id)),
      opportunities: current.opportunities.filter((opportunity) => !deletedRunIds.has(opportunity.searchRunId)),
      localLeadProfiles: current.localLeadProfiles.filter((profile) => !deletedOpportunityIds.has(profile.opportunityId)),
      threadSnapshots: current.threadSnapshots.filter((snapshot) => !deletedOpportunityIds.has(snapshot.opportunityId)),
      drafts: current.drafts.filter((draft) => !deletedOpportunityIds.has(draft.opportunityId)),
    }));

    if (selectedSearchRunId === runId) {
      setSelectedSearchRunId(undefined);
      selectedSearchRunIdRef.current = undefined;
    }
    if (selectedOpportunity && deletedOpportunityIds.has(selectedOpportunity.id)) {
      setSelectedOpportunityId(undefined);
    }
    clearSearchProgress(runId);
    setPendingSearchRunDelete(undefined);
    toast.success("Saved search deleted", {
      description: deletedPrompt ? compactPrompt(deletedPrompt) : "Search results and drafts were removed.",
    });
  }

  return {
    runSearch,
    handlePromptSubmit,
    retryLatestSearch,
    syncCampaignSavedSearches,
    deleteSearchRun,
    confirmDeleteSearchRun,
  };
}
