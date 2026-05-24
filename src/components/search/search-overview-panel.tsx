import type { SavedSearchGroup } from "../../lib/searchRuns";
import type { Campaign, SearchRun } from "../../types";
import { CampaignInboxOverview } from "./campaign-inbox-overview";
import { SavedSearchOverview } from "./saved-search-overview";

type SearchOverviewScope = "campaign" | "saved-search";

export function SearchOverviewPanel({
  campaign,
  latestRun,
  savedSearch,
  scope,
  visibleCount,
  totalCount,
  savedSearches,
  checkCount,
  isSyncing,
  syncDisabled,
  syncOnStart,
  onSyncSearch,
  onToggleSyncOnStart,
  onSyncCampaign,
  onEditCampaign,
  onSelectSavedSearch,
}: {
  campaign?: Campaign;
  latestRun?: SearchRun;
  savedSearch?: SavedSearchGroup;
  scope: SearchOverviewScope;
  visibleCount: number;
  totalCount: number;
  savedSearches: SavedSearchGroup[];
  checkCount: number;
  isSyncing?: boolean;
  syncDisabled?: boolean;
  syncOnStart?: boolean;
  onSyncSearch: () => void;
  onToggleSyncOnStart: (enabled: boolean) => void;
  onSyncCampaign: () => void;
  onEditCampaign: () => void;
  onSelectSavedSearch: (searchId: string) => void;
}) {
  if (scope === "saved-search") {
    return (
      <SavedSearchOverview
        campaign={campaign}
        latestRun={latestRun}
        savedSearch={savedSearch}
        visibleCount={visibleCount}
        totalCount={totalCount}
        isSyncing={isSyncing}
        syncDisabled={syncDisabled}
        syncOnStart={syncOnStart}
        onSyncSearch={onSyncSearch}
        onToggleSyncOnStart={onToggleSyncOnStart}
      />
    );
  }

  return (
    <CampaignInboxOverview
      campaign={campaign}
      visibleCount={visibleCount}
      totalCount={totalCount}
      savedSearches={savedSearches}
      checkCount={checkCount}
      isSyncing={isSyncing}
      syncDisabled={syncDisabled}
      onSyncAll={onSyncCampaign}
      onEditCampaign={onEditCampaign}
      onSelectSavedSearch={onSelectSavedSearch}
    />
  );
}
