import { useMemo } from "react";
import { groupSearchRunsBySavedSearch } from "../lib/searchRuns";
import type { AppCommand, AppState } from "../types";

export function useAppCommands(state: Pick<AppState, "campaigns" | "searchRuns">) {
  return useMemo<AppCommand[]>(() => {
    const campaignById = new Map(state.campaigns.map((campaign) => [campaign.id, campaign]));
    const campaignCommands: AppCommand[] = state.campaigns.map((campaign) => ({
      id: `campaign:${campaign.id}`,
      type: "campaign",
      label: campaign.name,
      description: campaign.description || campaign.targetAudience || "Open campaign inbox",
      campaignId: campaign.id,
    }));
    const searchCommands: AppCommand[] = groupSearchRunsBySavedSearch(state.searchRuns)
      .slice(0, 12)
      .map((search) => {
        const campaign = campaignById.get(search.campaignId);
        const date = new Date(search.lastCheckedAt);
        const dateLabel = Number.isNaN(date.getTime())
          ? "Saved search"
          : date.toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
        return {
          id: `search:${search.id}`,
          type: "search",
          label: search.originalPrompt,
          description: `${campaign?.name || "Campaign"} - ${search.resultCount} saved - checked ${dateLabel}`,
          campaignId: search.campaignId,
          runId: search.id,
        };
      });

    return [
      { id: "new-campaign", type: "new-campaign", label: "New campaign", description: "Create a campaign setup" },
      { id: "view:overview", type: "view", label: "Overview", description: "Review work across campaigns", view: "overview" },
      { id: "view:campaigns", type: "view", label: "Campaigns", description: "Browse all campaign setup", view: "campaigns" },
      {
        id: "view:settings",
        type: "view",
        label: "Settings",
        description: "Open provider, search, rules, and history settings",
        view: "settings",
      },
      ...campaignCommands,
      ...searchCommands,
    ];
  }, [state.campaigns, state.searchRuns]);
}
