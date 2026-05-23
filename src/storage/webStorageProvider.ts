import type { AppState } from "../types";
import type { StorageProvider } from "../providers/interfaces";
import { defaultAppState, defaultSearchSources } from "../data/defaults";
import { normalizeWebsiteUrl } from "../lib/campaignIcons";
import { normalizeFacebookCaptureMode } from "../lib/facebookCapture";
import { legacyCommunitiesFromSourceTargets, normalizeCampaignSourceTargets } from "../lib/sourceTargets";

const STORAGE_KEY = "outreach-workbench-state";

function cloneDefaultState(): AppState {
  return JSON.parse(JSON.stringify(defaultAppState)) as AppState;
}

function mergeState(value: Partial<AppState>): AppState {
  const fallback = cloneDefaultState();
  const legacySearchSources = value.settings && "enabledSearchSources" in value.settings
    ? (value.settings as { enabledSearchSources?: typeof defaultSearchSources }).enabledSearchSources
    : undefined;
  const campaigns = (value.campaigns?.length ? value.campaigns : fallback.campaigns).map((campaign) => {
    const sourceTargets = normalizeCampaignSourceTargets(
      (campaign as { sourceTargets?: unknown }).sourceTargets,
      campaign.targetCommunities || [],
    );
    return {
      ...campaign,
      websiteUrl: normalizeWebsiteUrl((campaign as { websiteUrl?: string }).websiteUrl || "") || "",
      iconUrl: typeof (campaign as { iconUrl?: unknown }).iconUrl === "string" ? (campaign as { iconUrl: string }).iconUrl : undefined,
      iconSource:
        (campaign as { iconSource?: unknown }).iconSource === "upload" || (campaign as { iconSource?: unknown }).iconSource === "favicon"
          ? ((campaign as { iconSource: "upload" | "favicon" }).iconSource)
          : undefined,
      enabledSearchSources: campaign.enabledSearchSources?.length
        ? campaign.enabledSearchSources
        : legacySearchSources?.length
          ? legacySearchSources
          : defaultSearchSources,
      sourceTargets,
      facebookCaptureMode: normalizeFacebookCaptureMode((campaign as { facebookCaptureMode?: unknown }).facebookCaptureMode),
      allowRedditBroadFallback: (campaign as { allowRedditBroadFallback?: unknown }).allowRedditBroadFallback === true,
      freshnessWindow: campaign.freshnessWindow || "quarter",
      oldThreadBehavior: campaign.oldThreadBehavior || "lower_fit_score",
      excludedThreadPatterns: campaign.excludedThreadPatterns || [],
      targetCommunities: campaign.targetCommunities?.length
        ? campaign.targetCommunities
        : legacyCommunitiesFromSourceTargets(sourceTargets),
    };
  });
  const settings = { ...fallback.settings, ...value.settings };
  delete (settings as { enabledSearchSources?: unknown }).enabledSearchSources;

  return {
    ...fallback,
    ...value,
    campaigns,
    settings,
    selectedCampaignId: value.selectedCampaignId || campaigns[0]?.id || fallback.selectedCampaignId,
  };
}

export class WebStorageProvider implements StorageProvider {
  async loadState(): Promise<AppState> {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return cloneDefaultState();

    try {
      return mergeState(JSON.parse(raw) as Partial<AppState>);
    } catch {
      return cloneDefaultState();
    }
  }

  async saveState(state: AppState): Promise<void> {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  async exportState(state: AppState): Promise<string> {
    return JSON.stringify(state, null, 2);
  }

  async importState(json: string): Promise<AppState> {
    const parsed = JSON.parse(json) as Partial<AppState>;
    return mergeState(parsed);
  }
}
