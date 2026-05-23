import type {
  Campaign,
  CampaignCreateStep,
  CampaignFormTab,
  SettingsSectionKey,
  ViewKey,
} from "../types";

const campaignSectionLabels: Record<CampaignFormTab, string> = {
  overview: "Overview",
  search: "Search",
  filters: "Filters",
  reply: "Reply",
  danger: "Danger",
};

const campaignCreateStepLabels: Record<CampaignCreateStep, string> = {
  brief: "Brief",
  basics: "Basics",
  search: "Search",
  filters: "Filters",
  reply: "Reply",
};

const settingsSectionLabels: Record<SettingsSectionKey, string> = {
  general: "General",
  providers: "Providers",
  search: "Search",
  appearance: "Appearance",
  rules: "Rules",
  history: "History",
  data: "Data",
  about: "About",
};

export function pageBreadcrumbs({
  view,
  selectedCampaign,
  selectedSavedSearchPrompt,
  isNewSearchDraft,
  isCreatingCampaign,
  isEditingCampaign,
  activeCampaignSection,
  newCampaignStep,
  activeSettingsSection,
}: {
  view: ViewKey;
  selectedCampaign?: Campaign;
  selectedSavedSearchPrompt?: string;
  isNewSearchDraft: boolean;
  isCreatingCampaign: boolean;
  isEditingCampaign: boolean;
  activeCampaignSection: CampaignFormTab;
  newCampaignStep: CampaignCreateStep;
  activeSettingsSection: SettingsSectionKey;
}) {
  if (view === "search") {
    return [
      "Inbox",
      selectedCampaign?.name || "No campaign",
      isNewSearchDraft ? "New search" : selectedSavedSearchPrompt || "Campaign inbox",
    ];
  }

  if (view === "campaigns") {
    if (isCreatingCampaign) return ["Campaigns", "New campaign", campaignCreateStepLabels[newCampaignStep]];
    if (isEditingCampaign && selectedCampaign) {
      return ["Campaigns", selectedCampaign.name, campaignSectionLabels[activeCampaignSection]];
    }
    return ["Campaigns"];
  }

  if (view === "settings") {
    return ["Settings", settingsSectionLabels[activeSettingsSection]];
  }

  if (view === "drafts") return ["Drafts"];

  return ["Outreach Workbench"];
}
