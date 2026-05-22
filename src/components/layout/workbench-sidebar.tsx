import { AppSidebar } from "./app-sidebar";
import { isNewSearchDraftId } from "../../lib/searchDrafts";
import { useWorkbenchStore } from "../../store/workbenchStore";
import type { CampaignFormTab, SearchRun, ViewKey } from "../../types";

export function WorkbenchSidebar({
  onViewChange,
  onSettingsSectionChange,
  onSettingsBack,
  onCampaignSectionChange,
  onNewCampaignStep,
  onCampaignBack,
  onCreateCampaign,
  onEditCampaign,
  onSelectCampaign,
  onStartCampaignSearch,
  onSelectSearchRun,
  onDeleteSearchRun,
  onOpenCampaignAssistantTask,
}: {
  onViewChange: (view: ViewKey) => void;
  onSettingsSectionChange: (section: Parameters<typeof AppSidebar>[0]["settingsSection"]) => void;
  onSettingsBack: () => void;
  onCampaignSectionChange: (section: CampaignFormTab) => void;
  onNewCampaignStep: Parameters<typeof AppSidebar>[0]["onNewCampaignStep"];
  onCampaignBack: () => void;
  onCreateCampaign: () => void;
  onEditCampaign: (campaignId: string) => void;
  onSelectCampaign: (campaignId: string) => void;
  onStartCampaignSearch: (campaignId: string) => void;
  onSelectSearchRun: (campaignId: string, runId: string) => void;
  onDeleteSearchRun: (campaignId: string, runId: string) => void;
  onOpenCampaignAssistantTask: () => void;
}) {
  const { campaigns, searchRuns, selectedCampaignId } = useWorkbenchStore((state) => state.appState);
  const {
    selectedSearchRunId,
    view,
    activeSettingsSection,
    activeCampaignSection,
    isCreatingCampaign,
    isEditingCampaign,
    isRunning,
    runningSearchViewIds,
    newCampaignStep,
    newCampaignDraft,
    campaignAssistantTask,
  } = useWorkbenchStore((state) => state.ui);
  const isNewSearchDraft = isNewSearchDraftId(selectedSearchRunId);

  return (
    <AppSidebar
      variant="inset"
      campaigns={campaigns}
      searchRuns={searchRuns as SearchRun[]}
      selectedCampaignId={selectedCampaignId}
      selectedSearchRunId={isNewSearchDraft ? undefined : selectedSearchRunId}
      isRunning={isRunning}
      runningSearchViewIds={runningSearchViewIds}
      newSearchCampaignId={isNewSearchDraft ? selectedCampaignId : undefined}
      view={view}
      settingsSection={activeSettingsSection}
      campaignSection={activeCampaignSection}
      isCreatingCampaign={isCreatingCampaign}
      isEditingCampaign={isEditingCampaign}
      newCampaignStep={newCampaignStep}
      newCampaignDraft={newCampaignDraft}
      onViewChange={onViewChange}
      onSettingsSectionChange={onSettingsSectionChange}
      onSettingsBack={onSettingsBack}
      onCampaignSectionChange={onCampaignSectionChange}
      onNewCampaignStep={onNewCampaignStep}
      onCampaignBack={onCampaignBack}
      onCreateCampaign={onCreateCampaign}
      onEditCampaign={onEditCampaign}
      onSelectCampaign={onSelectCampaign}
      onStartCampaignSearch={onStartCampaignSearch}
      onSelectSearchRun={onSelectSearchRun}
      onDeleteSearchRun={onDeleteSearchRun}
      campaignAssistantTask={campaignAssistantTask}
      onOpenCampaignAssistantTask={onOpenCampaignAssistantTask}
    />
  );
}
