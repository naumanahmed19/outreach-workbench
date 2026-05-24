import { searchRunSavedSearchId } from "../lib/searchRuns";
import type { AppState } from "../types";

export function useDeleteSummaries({
  state,
  pendingSearchRunDelete,
  pendingCampaignDeleteId,
  pendingArchivedCleanupCampaignId,
  selectedCampaignId,
}: {
  state: AppState;
  pendingSearchRunDelete?: { campaignId: string; runId: string };
  pendingCampaignDeleteId?: string;
  pendingArchivedCleanupCampaignId?: string;
  selectedCampaignId?: string;
}) {
  const pendingDeleteRun = pendingSearchRunDelete
    ? state.searchRuns.find(
        (run) =>
          run.campaignId === pendingSearchRunDelete.campaignId &&
          (run.id === pendingSearchRunDelete.runId || searchRunSavedSearchId(run) === pendingSearchRunDelete.runId),
      )
    : undefined;
  const pendingDeleteRunIds = pendingSearchRunDelete
    ? state.searchRuns
        .filter(
          (run) =>
            run.campaignId === pendingSearchRunDelete.campaignId &&
            searchRunSavedSearchId(run) === pendingSearchRunDelete.runId,
        )
        .map((run) => run.id)
    : [];
  const pendingDeleteOpportunityIds = pendingDeleteRun
    ? state.opportunities
        .filter((opportunity) => pendingDeleteRunIds.includes(opportunity.searchRunId))
        .map((opportunity) => opportunity.id)
    : [];
  const pendingDeleteDraftCount = pendingDeleteOpportunityIds.length
    ? state.drafts.filter((draft) => pendingDeleteOpportunityIds.includes(draft.opportunityId)).length
    : 0;
  const pendingDeleteCampaign = pendingCampaignDeleteId
    ? state.campaigns.find((campaign) => campaign.id === pendingCampaignDeleteId)
    : undefined;
  const pendingCampaignDeleteRunCount = pendingCampaignDeleteId
    ? state.searchRuns.filter((run) => run.campaignId === pendingCampaignDeleteId).length
    : 0;
  const pendingCampaignDeleteOpportunityIds = pendingCampaignDeleteId
    ? state.opportunities
        .filter((opportunity) => opportunity.campaignId === pendingCampaignDeleteId)
        .map((opportunity) => opportunity.id)
    : [];
  const pendingCampaignDeleteDraftCount = pendingCampaignDeleteId
    ? state.drafts.filter((draft) => draft.campaignId === pendingCampaignDeleteId).length
    : 0;
  const pendingCampaignDeleteHistoryCount = pendingCampaignDeleteId
    ? state.history.filter((item) => item.campaignId === pendingCampaignDeleteId).length
    : 0;
  const selectedCampaignArchivedOpportunityCount = selectedCampaignId
    ? state.opportunities.filter(
        (opportunity) => opportunity.campaignId === selectedCampaignId && opportunity.status === "archived",
      ).length
    : 0;
  const pendingArchivedCleanupCampaign = pendingArchivedCleanupCampaignId
    ? state.campaigns.find((campaign) => campaign.id === pendingArchivedCleanupCampaignId)
    : undefined;
  const pendingArchivedCleanupOpportunityIds = pendingArchivedCleanupCampaignId
    ? state.opportunities
        .filter(
          (opportunity) =>
            opportunity.campaignId === pendingArchivedCleanupCampaignId && opportunity.status === "archived",
        )
        .map((opportunity) => opportunity.id)
    : [];
  const pendingArchivedCleanupDraftCount = pendingArchivedCleanupOpportunityIds.length
    ? state.drafts.filter((draft) => pendingArchivedCleanupOpportunityIds.includes(draft.opportunityId)).length
    : 0;
  const pendingArchivedCleanupSnapshotCount = pendingArchivedCleanupOpportunityIds.length
    ? state.threadSnapshots.filter((snapshot) => pendingArchivedCleanupOpportunityIds.includes(snapshot.opportunityId)).length
    : 0;
  const pendingArchivedCleanupHistoryCount = pendingArchivedCleanupOpportunityIds.length
    ? state.history.filter(
        (item) => item.opportunityId && pendingArchivedCleanupOpportunityIds.includes(item.opportunityId),
      ).length
    : 0;
  const pendingArchivedCleanupLeadProfileCount = pendingArchivedCleanupOpportunityIds.length
    ? state.localLeadProfiles.filter((profile) => pendingArchivedCleanupOpportunityIds.includes(profile.opportunityId)).length
    : 0;

  return {
    pendingDeleteRun,
    pendingDeleteRunIds,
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
  };
}
