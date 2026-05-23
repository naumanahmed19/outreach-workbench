import type { AppState } from "../types";
import type { StorageProvider } from "../providers/interfaces";
import { defaultAppState, defaultSearchSources } from "../data/defaults";
import { normalizeWebsiteUrl } from "../lib/campaignIcons";
import { normalizeFacebookCaptureMode } from "../lib/facebookCapture";
import { legacyCommunitiesFromSourceTargets, normalizeCampaignSourceTargets } from "../lib/sourceTargets";

function mergeState(value: Partial<AppState>): AppState {
  const legacySearchSources = value.settings && "enabledSearchSources" in value.settings
    ? (value.settings as { enabledSearchSources?: typeof defaultSearchSources }).enabledSearchSources
    : undefined;
  const campaigns = (value.campaigns?.length ? value.campaigns : defaultAppState.campaigns).map((campaign) => {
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
  const settings = { ...defaultAppState.settings, ...value.settings };
  delete (settings as { enabledSearchSources?: unknown }).enabledSearchSources;

  return {
    ...defaultAppState,
    ...value,
    campaigns,
    settings,
    selectedCampaignId:
      value.selectedCampaignId || campaigns[0]?.id || defaultAppState.selectedCampaignId,
  };
}

export class TauriStorageProvider implements StorageProvider {
  private async invoke<T>(command: string, args?: Record<string, unknown>): Promise<T> {
    const { invoke } = await import("@tauri-apps/api/core");
    return invoke<T>(command, args);
  }

  async loadState(): Promise<AppState> {
    try {
      const state = await this.invoke<Partial<AppState>>("load_app_state");
      return mergeState(state);
    } catch {
      return mergeState(defaultAppState);
    }
  }

  async saveState(state: AppState): Promise<void> {
    await this.invoke("save_app_state", { state });
  }

  async exportState(state: AppState): Promise<string> {
    return JSON.stringify(state, null, 2);
  }

  async importState(json: string): Promise<AppState> {
    const parsed = JSON.parse(json) as Partial<AppState>;
    return mergeState(parsed);
  }
}
