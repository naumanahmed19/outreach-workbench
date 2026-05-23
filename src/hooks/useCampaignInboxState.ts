import { useMemo } from "react";
import {
  isLikelyDuplicateWording,
  opportunityActivityValue,
  opportunityKey,
  opportunityMatchesCampaignExclusion,
  uniqueCampaignOpportunities,
} from "../lib/opportunityUtils";
import { isNewSearchDraftId } from "../lib/searchDrafts";
import { groupSearchRunsBySavedSearch } from "../lib/searchRuns";
import { nowIso } from "../lib/utils";
import type { SearchProgressByViewId } from "./useSearchProgress";
import type {
  AppState,
  Campaign,
  ResultRiskFilter,
  ResultSort,
  ResultStatusFilter,
  ResultWebsiteFilter,
} from "../types";

interface UseCampaignInboxStateOptions {
  state: AppState;
  selectedCampaign?: Campaign;
  selectedSearchRunId?: string;
  runningSearchViewIds: string[];
  searchProgressByViewId: SearchProgressByViewId;
  resultSourceFilter: string;
  resultRiskFilter: ResultRiskFilter;
  resultStatusFilter: ResultStatusFilter;
  resultWebsiteFilter: ResultWebsiteFilter;
  hideWeakResults: boolean;
  resultSort: ResultSort;
  selectedOpportunityId?: string;
}

export function useCampaignInboxState({
  state,
  selectedCampaign,
  selectedSearchRunId,
  runningSearchViewIds,
  searchProgressByViewId,
  resultSourceFilter,
  resultRiskFilter,
  resultStatusFilter,
  resultWebsiteFilter,
  hideWeakResults,
  resultSort,
  selectedOpportunityId,
}: UseCampaignInboxStateOptions) {
  const campaignSearchRuns = useMemo(() => {
    if (!selectedCampaign) return [];
    return [...state.searchRuns]
      .filter((run) => run.campaignId === selectedCampaign.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [selectedCampaign, state.searchRuns]);

  const campaignSavedSearches = useMemo(() => groupSearchRunsBySavedSearch(campaignSearchRuns), [campaignSearchRuns]);
  const latestSavedSearch = campaignSavedSearches[0];
  const latestRun = latestSavedSearch?.latestRun;
  const isNewSearchDraft = isNewSearchDraftId(selectedSearchRunId);
  const selectedSavedSearch = isNewSearchDraft
    ? undefined
    : campaignSavedSearches.find((search) => search.id === selectedSearchRunId);
  const selectedRun = selectedSavedSearch?.latestRun;
  const activeSearchViewId = isNewSearchDraft ? selectedSearchRunId : selectedSavedSearch?.id || latestSavedSearch?.id;
  const runningSearchViewIdSet = useMemo(() => new Set(runningSearchViewIds), [runningSearchViewIds]);
  const isCurrentSearchRunning = Boolean(activeSearchViewId && runningSearchViewIdSet.has(activeSearchViewId));
  const currentSearchProgress = activeSearchViewId ? searchProgressByViewId[activeSearchViewId] : undefined;
  const currentSearchTrace = currentSearchProgress?.trace || [];
  const currentSearchIssue = currentSearchProgress?.issue || "";
  const currentRunStatus = currentSearchProgress?.status || "";

  const opportunityPool = useMemo(() => {
    if (!selectedCampaign || isNewSearchDraft) return [];
    const campaignOpportunities = state.opportunities
      .filter((opportunity) => opportunity.campaignId === selectedCampaign.id)
      .filter((opportunity) => !opportunityMatchesCampaignExclusion(opportunity, selectedCampaign));
    const selectedSavedSearchRunIds = new Set(selectedSavedSearch?.runs.map((run) => run.id) || []);
    const selectedSavedSearchMatchedKeys = new Set(selectedSavedSearch?.runs.flatMap((run) => run.matchedOpportunityKeys || []) || []);
    const baseOpportunities = selectedSavedSearch
      ? campaignOpportunities.filter((opportunity) =>
          selectedSavedSearchRunIds.has(opportunity.searchRunId) ||
          selectedSavedSearchMatchedKeys.has(opportunityKey(opportunity)),
        )
      : uniqueCampaignOpportunities(campaignOpportunities);
    return baseOpportunities.sort((a, b) => b.fitScore - a.fitScore || a.riskScore - b.riskScore);
  }, [isNewSearchDraft, selectedCampaign, selectedSavedSearch, state.opportunities]);

  const resultSourceOptions = useMemo(
    () => Array.from(new Set(opportunityPool.map((opportunity) => opportunity.source))).sort(),
    [opportunityPool],
  );
  const localLeadByOpportunityId = useMemo(
    () => new Map(state.localLeadProfiles.map((profile) => [profile.opportunityId, profile])),
    [state.localLeadProfiles],
  );

  const visibleOpportunities = useMemo(() => {
    const filtered = opportunityPool.filter((opportunity) => {
      if (resultSourceFilter !== "all" && opportunity.source !== resultSourceFilter) return false;
      if (resultRiskFilter !== "all" && opportunity.riskLabel !== resultRiskFilter) return false;
      if (resultStatusFilter === "all" && opportunity.status === "archived") return false;
      if (resultStatusFilter !== "all" && opportunity.status !== resultStatusFilter) return false;
      if (resultWebsiteFilter !== "all") {
        const lead = localLeadByOpportunityId.get(opportunity.id);
        if (!lead) return false;
        const hasWebsite = Boolean(lead.website);
        if (resultWebsiteFilter === "with_website" && !hasWebsite) return false;
        if (resultWebsiteFilter === "no_website" && hasWebsite) return false;
      }
      if (hideWeakResults && opportunity.fitScore < 35) return false;
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (resultSort === "newest") return b.createdAt.localeCompare(a.createdAt);
      if (resultSort === "lowest_risk") return a.riskScore - b.riskScore || b.fitScore - a.fitScore;
      if (resultSort === "most_active") {
        return opportunityActivityValue(b.activityLabel) - opportunityActivityValue(a.activityLabel);
      }
      return b.fitScore - a.fitScore || a.riskScore - b.riskScore;
    });
  }, [
    hideWeakResults,
    resultRiskFilter,
    resultSort,
    resultSourceFilter,
    resultStatusFilter,
    resultWebsiteFilter,
    localLeadByOpportunityId,
    opportunityPool,
  ]);

  const selectedCampaignHistory = useMemo(() => {
    if (!selectedCampaign) return [];
    return state.history.filter((item) => item.campaignId === selectedCampaign.id);
  }, [selectedCampaign, state.history]);

  const selectedOpportunity = opportunityPool.find((opportunity) => opportunity.id === selectedOpportunityId);
  const selectedSnapshot = state.threadSnapshots.find(
    (snapshot) => snapshot.opportunityId === selectedOpportunity?.id,
  );
  const selectedLocalLeadProfile = selectedOpportunity
    ? localLeadByOpportunityId.get(selectedOpportunity.id)
    : undefined;
  const selectedDraft = state.drafts.find((draft) => draft.opportunityId === selectedOpportunity?.id);
  const selectedUrlSeen = Boolean(
    selectedOpportunity &&
      state.history.some(
        (item) => item.url === selectedOpportunity.url && item.opportunityId !== selectedOpportunity.id,
      ),
  );
  const selectedDuplicateWording = Boolean(
    selectedDraft?.draftText && isLikelyDuplicateWording(selectedDraft.draftText, state.history),
  );
  const selectedLinkUsedToday = Boolean(
    selectedCampaign &&
      state.linkUsage.some(
        (item) => item.campaignId === selectedCampaign.id && item.usedAt.startsWith(nowIso().slice(0, 10)),
      ),
  );

  return {
    campaignSearchRuns,
    campaignSavedSearches,
    latestSavedSearch,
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
    selectedSnapshot,
    selectedLocalLeadProfile,
    selectedDraft,
    selectedUrlSeen,
    selectedDuplicateWording,
    selectedLinkUsedToday,
  };
}
