import { useMemo, useState } from "react";
import {
  Bot,
  Check,
  ChevronDown,
  ChevronRight,
  Ellipsis,
  FileText,
  Pencil,
  Plus,
  Search,
  Settings2,
  Trash2,
} from "lucide-react";
import {
  campaignCreateSteps,
  campaignFormTabs,
  settingsSections,
  sidebarSearchRunPageSize,
  views,
} from "../../data/appOptions";
import { groupSearchRunsBySavedSearch, searchRunLabel } from "../../lib/searchRuns";
import { cn } from "../../lib/utils";
import type {
  Campaign,
  CampaignCreateStep,
  CampaignFormTab,
  SearchRun,
  SettingsSectionKey,
  ViewKey,
} from "../../types";
import { CampaignIconAvatar } from "../campaign/campaign-icon";
import { Badge } from "../ui/badge";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuTrigger,
} from "../ui/context-menu";
import { Menu, MenuContent, MenuGroup, MenuItem, MenuLabel, MenuTrigger } from "../ui/menu";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "../ui/sidebar";
import { SectionSidebar } from "./section-sidebar";

function SettingsSidebar({
  activeSection,
  onSectionChange,
  onBack,
  variant,
}: {
  activeSection: SettingsSectionKey;
  onSectionChange: (section: SettingsSectionKey) => void;
  onBack: () => void;
  variant?: "inset";
}) {
  return (
    <SectionSidebar
      title="Settings"
      description="Configure Outreach Workbench"
      items={settingsSections}
      activeKey={activeSection}
      onKeyChange={onSectionChange}
      onBack={onBack}
      variant={variant}
    />
  );
}

function CampaignSettingsSidebar({
  campaign,
  activeSection,
  onSectionChange,
  onBack,
  variant,
}: {
  campaign?: Campaign;
  activeSection: CampaignFormTab;
  onSectionChange: (section: CampaignFormTab) => void;
  onBack: () => void;
  variant?: "inset";
}) {
  return (
    <SectionSidebar
      title="Campaign setup"
      description={campaign?.name || "Configure campaign"}
      items={campaignFormTabs.map((tab) => ({ key: tab.id, label: tab.label, icon: tab.icon }))}
      activeKey={activeSection}
      onKeyChange={onSectionChange}
      onBack={onBack}
      variant={variant}
    />
  );
}

function CampaignCreateSidebar({
  campaign,
  activeStep,
  onStepChange,
  onBack,
  variant,
}: {
  campaign: Campaign;
  activeStep: CampaignCreateStep;
  onStepChange: (step: CampaignCreateStep) => void;
  onBack: () => void;
  variant?: "inset";
}) {
  return (
    <SectionSidebar
      title="New campaign"
      description={campaign.name || "Campaign setup"}
      items={campaignCreateSteps.map((step) => ({ key: step.id, label: step.label, icon: step.icon }))}
      activeKey={activeStep}
      onKeyChange={onStepChange}
      onBack={onBack}
      variant={variant}
    />
  );
}

function CampaignListSidebar({
  onBack,
  variant,
}: {
  onBack: () => void;
  variant?: "inset";
}) {
  return (
    <SectionSidebar
      title="Campaigns"
      description="Campaign library"
      items={[{ key: "all", label: "All campaigns", icon: FileText }]}
      activeKey="all"
      onKeyChange={() => undefined}
      onBack={onBack}
      variant={variant}
    />
  );
}

function SettingsContextMenuItems({
  activeSection,
  onSelectSection,
}: {
  activeSection: SettingsSectionKey;
  onSelectSection: (section: SettingsSectionKey) => void;
}) {
  return (
    <ContextMenuGroup>
      <ContextMenuLabel>Settings</ContextMenuLabel>
      {settingsSections.map((section) => {
        const Icon = section.icon;
        const isActive = activeSection === section.key;
        return (
          <ContextMenuItem key={section.key} onClick={() => onSelectSection(section.key)} label={section.label}>
            <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1 truncate">{section.label}</span>
            {isActive ? <Check className="h-4 w-4 shrink-0" /> : null}
          </ContextMenuItem>
        );
      })}
    </ContextMenuGroup>
  );
}

function SettingsMenuItems({
  activeSection,
  onSelectSection,
}: {
  activeSection: SettingsSectionKey;
  onSelectSection: (section: SettingsSectionKey) => void;
}) {
  return (
    <MenuGroup>
      <MenuLabel>Settings</MenuLabel>
      {settingsSections.map((section) => {
        const Icon = section.icon;
        const isActive = activeSection === section.key;
        return (
          <MenuItem key={section.key} onClick={() => onSelectSection(section.key)} label={section.label}>
            <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1 truncate">{section.label}</span>
            {isActive ? <Check className="h-4 w-4 shrink-0" /> : null}
          </MenuItem>
        );
      })}
    </MenuGroup>
  );
}

export function AppSidebar({
  campaigns,
  searchRuns,
  selectedCampaignId,
  selectedSearchRunId,
  newSearchCampaignId,
  view,
  variant,
  settingsSection,
  campaignSection,
  isCreatingCampaign,
  isEditingCampaign,
  newCampaignStep,
  newCampaignDraft,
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
}: {
  campaigns: Campaign[];
  searchRuns: SearchRun[];
  selectedCampaignId?: string;
  selectedSearchRunId?: string;
  newSearchCampaignId?: string;
  view: ViewKey;
  variant?: "inset";
  settingsSection: SettingsSectionKey;
  campaignSection: CampaignFormTab;
  isCreatingCampaign: boolean;
  isEditingCampaign: boolean;
  newCampaignStep: CampaignCreateStep;
  newCampaignDraft: Campaign;
  onViewChange: (view: ViewKey) => void;
  onSettingsSectionChange: (section: SettingsSectionKey) => void;
  onSettingsBack: () => void;
  onCampaignSectionChange: (section: CampaignFormTab) => void;
  onNewCampaignStep: (step: CampaignCreateStep) => void;
  onCampaignBack: () => void;
  onCreateCampaign: () => void;
  onEditCampaign: (campaignId: string) => void;
  onSelectCampaign: (campaignId: string) => void;
  onStartCampaignSearch: (campaignId: string) => void;
  onSelectSearchRun: (campaignId: string, runId: string) => void;
  onDeleteSearchRun: (campaignId: string, runId: string) => void;
}) {
  const [visibleRunCounts, setVisibleRunCounts] = useState<Record<string, number>>({});
  const openSettingsSection = (section: SettingsSectionKey) => {
    onSettingsSectionChange(section);
    onViewChange("settings");
  };
  const savedSearchesByCampaign = useMemo(() => {
    const grouped = new Map<string, ReturnType<typeof groupSearchRunsBySavedSearch>>();
    for (const run of searchRuns) {
      if (!grouped.has(run.campaignId)) grouped.set(run.campaignId, []);
    }
    for (const campaign of campaigns) {
      grouped.set(
        campaign.id,
        groupSearchRunsBySavedSearch(searchRuns.filter((run) => run.campaignId === campaign.id)),
      );
    }
    return grouped;
  }, [campaigns, searchRuns]);

  if (view === "settings") {
    return (
      <SettingsSidebar
        variant={variant}
        activeSection={settingsSection}
        onSectionChange={onSettingsSectionChange}
        onBack={onSettingsBack}
      />
    );
  }

  if (view === "campaigns" && isCreatingCampaign) {
    return (
      <CampaignCreateSidebar
        variant={variant}
        campaign={newCampaignDraft}
        activeStep={newCampaignStep}
        onStepChange={onNewCampaignStep}
        onBack={onCampaignBack}
      />
    );
  }

  if (view === "campaigns" && isEditingCampaign) {
    return (
      <CampaignSettingsSidebar
        variant={variant}
        campaign={campaigns.find((campaign) => campaign.id === selectedCampaignId) || campaigns[0]}
        activeSection={campaignSection}
        onSectionChange={onCampaignSectionChange}
        onBack={onCampaignBack}
      />
    );
  }

  if (view === "campaigns") {
    return <CampaignListSidebar variant={variant} onBack={onCampaignBack} />;
  }

  return (
    <Sidebar
      data-slot="app-sidebar"
      data-variant={variant}
      className="bg-[#eef3f6]"
      style={{ width: "var(--sidebar-width)" }}
    >
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton className="h-10 px-2">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
                <Bot className="h-4 w-4" />
              </div>
              <div className="grid min-w-0 flex-1 text-left">
                <span className="truncate text-sm font-semibold">Outreach Workbench</span>
                <span className="truncate text-xs text-muted-foreground">Local-first desktop</span>
              </div>
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton onClick={onCreateCampaign}>
              <Plus className="h-4 w-4" />
              <span className="truncate">New campaign</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Platform</SidebarGroupLabel>
          <SidebarMenu>
            {views.map((item) => (
              <SidebarMenuItem key={item.key}>
                <SidebarMenuButton isActive={view === item.key} onClick={() => onViewChange(item.key)}>
                  <item.icon className="h-4 w-4" />
                  <span className="truncate">{item.label}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            ))}
          </SidebarMenu>
        </SidebarGroup>

        <SidebarGroup>
          <div className="flex items-center justify-between">
            <SidebarGroupLabel>Campaigns & searches</SidebarGroupLabel>
            <button
              type="button"
              title="Create campaign"
              className="mr-1 rounded-md p-1 text-muted-foreground hover:bg-white hover:text-foreground"
              onClick={onCreateCampaign}
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
          <SidebarMenu>
            {campaigns.map((campaign) => {
              const campaignSavedSearches = savedSearchesByCampaign.get(campaign.id) || [];
              const isSelectedCampaign = selectedCampaignId === campaign.id;
              const isDraftingNewSearch = newSearchCampaignId === campaign.id;
              const selectedRunIndex = campaignSavedSearches.findIndex((search) => search.id === selectedSearchRunId);
              const visibleRunCount = Math.max(
                visibleRunCounts[campaign.id] || sidebarSearchRunPageSize,
                selectedRunIndex >= 0 ? selectedRunIndex + 1 : 0,
              );
              const visibleCampaignRuns = campaignSavedSearches.slice(0, visibleRunCount);
              const hiddenRunCount = Math.max(0, campaignSavedSearches.length - visibleCampaignRuns.length);
              return (
                <SidebarMenuItem key={campaign.id}>
                  <div
                    className={cn(
                      "group/campaign rounded-md transition-colors",
                      isSelectedCampaign ? "bg-white shadow-sm" : "hover:bg-white/60",
                    )}
                  >
                    <div className="flex min-w-0 items-start gap-1">
                      <button
                        type="button"
                        className="flex min-w-0 flex-1 items-start gap-2 rounded-md px-2 py-2 text-left text-sm outline-none"
                        onClick={() => onSelectCampaign(campaign.id)}
                      >
                        <CampaignIconAvatar campaign={campaign} size="sm" />
                        <span className="grid min-w-0 flex-1">
                          <span className="truncate text-[13px] font-medium">{campaign.name}</span>
                          <span className="truncate text-xs text-muted-foreground">{campaign.description}</span>
                        </span>
                        {!campaign.enabled ? <Badge tone="muted">Off</Badge> : null}
                      </button>
                      <button
                        type="button"
                        title={`Edit ${campaign.name}`}
                        aria-label={`Edit ${campaign.name}`}
                        className="mt-1 rounded-md p-1.5 text-muted-foreground opacity-0 transition hover:bg-muted hover:text-foreground focus:opacity-100 group-hover/campaign:opacity-100"
                        onClick={(event) => {
                          event.stopPropagation();
                          onEditCampaign(campaign.id);
                        }}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        title={`Start new search for ${campaign.name}`}
                        aria-label={`Start new search for ${campaign.name}`}
                        className="mr-1 mt-1 rounded-md p-1.5 text-muted-foreground transition hover:bg-muted hover:text-foreground"
                        onClick={(event) => {
                          event.stopPropagation();
                          onStartCampaignSearch(campaign.id);
                        }}
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    {isDraftingNewSearch || campaignSavedSearches.length ? (
                      <div className="ml-5 grid gap-0.5 border-l border-border/70 pb-2 pl-2">
                        {isDraftingNewSearch ? (
                          <button
                            type="button"
                            className="flex min-w-0 items-center gap-2 rounded-md bg-muted px-2 py-1.5 text-left text-xs font-medium text-foreground"
                            onClick={() => onStartCampaignSearch(campaign.id)}
                          >
                            <Plus className="h-3.5 w-3.5 shrink-0" />
                            <span className="min-w-0 flex-1 truncate">New search draft</span>
                          </button>
                        ) : null}
                        {visibleCampaignRuns.map((savedSearch, index) => (
                          <div
                            key={savedSearch.id}
                            className={cn(
                              "group/run flex min-w-0 items-center rounded-md transition",
                              selectedSearchRunId === savedSearch.id
                                ? "bg-muted text-foreground"
                                : "text-muted-foreground hover:bg-muted/70 hover:text-foreground",
                            )}
                          >
                            <button
                              type="button"
                              title={`${searchRunLabel(savedSearch.latestRun)} - ${savedSearch.runs.length} check${savedSearch.runs.length === 1 ? "" : "s"}`}
                              className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs outline-none"
                              onClick={() => onSelectSearchRun(campaign.id, savedSearch.id)}
                            >
                              <Search className="h-3.5 w-3.5 shrink-0" />
                              <span className="min-w-0 flex-1 truncate">
                                {index === 0 ? "Latest: " : ""}
                                {savedSearch.originalPrompt}
                              </span>
                              <span className="shrink-0 tabular-nums">{savedSearch.resultCount}</span>
                            </button>
                            <button
                              type="button"
                              title="Remove saved search and its saved results"
                              aria-label={`Remove saved search ${savedSearch.originalPrompt}`}
                              className="mr-1 rounded-md p-1 text-muted-foreground opacity-0 transition hover:bg-background hover:text-destructive focus:opacity-100 group-hover/run:opacity-100"
                              onClick={(event) => {
                                event.stopPropagation();
                                onDeleteSearchRun(campaign.id, savedSearch.id);
                              }}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                        {hiddenRunCount ? (
                          <button
                            type="button"
                            className="flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs font-medium text-muted-foreground transition hover:bg-muted/70 hover:text-foreground"
                            onClick={() =>
                              setVisibleRunCounts((current) => ({
                                ...current,
                                [campaign.id]: visibleCampaignRuns.length + sidebarSearchRunPageSize,
                              }))
                            }
                          >
                            <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                            <span className="min-w-0 flex-1 truncate">See more searches</span>
                            <span className="shrink-0 tabular-nums">+{Math.min(hiddenRunCount, sidebarSearchRunPageSize)}</span>
                          </button>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                </SidebarMenuItem>
              );
            })}
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="border-t">
        <SidebarMenu>
          <SidebarMenuItem>
            <ContextMenu>
              <ContextMenuTrigger className="block rounded-md">
                <div className="flex h-8 w-full min-w-0 items-center overflow-hidden rounded-md text-sm text-foreground/80 transition-colors hover:bg-white/70 hover:text-foreground">
                  <button
                    type="button"
                    className="flex h-full min-w-0 flex-1 items-center gap-2 px-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    onClick={() => onViewChange("settings")}
                  >
                    <Settings2 className="h-4 w-4 shrink-0" />
                    <span className="min-w-0 flex-1 truncate">Settings</span>
                  </button>
                  <Menu>
                    <MenuTrigger
                      type="button"
                      aria-label="Open settings menu"
                      title="Open settings menu"
                      className="flex h-full w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition hover:bg-white hover:text-foreground"
                    >
                      <Ellipsis className="h-4 w-4" aria-hidden="true" />
                    </MenuTrigger>
                    <MenuContent side="top" align="end">
                      <SettingsMenuItems activeSection={settingsSection} onSelectSection={openSettingsSection} />
                    </MenuContent>
                  </Menu>
                </div>
              </ContextMenuTrigger>
              <ContextMenuContent>
                <SettingsContextMenuItems activeSection={settingsSection} onSelectSection={openSettingsSection} />
              </ContextMenuContent>
            </ContextMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
