import { useEffect, useMemo, useState } from "react";
import { Bot, Check, ChevronRight, Loader2, Pencil, Plus, Search, SendHorizontal, Trash2 } from "lucide-react";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Switch } from "../components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import { Textarea } from "../components/ui/textarea";
import { CampaignIconAvatar, CampaignIconField } from "../components/campaign/campaign-icon";
import { CampaignSourceSelect } from "../components/campaign/campaign-source-select";
import { LocalLeadFilterControls } from "../components/campaign/local-lead-filter-controls";
import { WorkbenchComposer } from "../components/composer/workbench-composer";
import { SectionHeader } from "../components/layout/section-header";
import { SourceIcon } from "../components/opportunities/source-icon";
import { CampaignTypeMenu } from "../components/search/composer-menus";
import { SettingsInput, SettingsPanel, SettingsRow, SettingsSelect } from "../components/settings/settings-form";
import { campaignCreateSteps, campaignFormTabs, campaignFreshnessOptions, facebookCaptureModeOptions, oldThreadBehaviorOptions, sourceTargetFieldMeta } from "../data/appOptions";
import { campaignTypeDescription, campaignTypeLabel, campaignTypeOptions } from "../data/campaignTypes";
import { isLocalBusinessOnlyCampaign } from "../lib/localBusinessCampaign";
import { groupSearchRunsBySavedSearch, searchRunLabel as formatSearchRunLabel } from "../lib/searchRuns";
import { cn, formatLines, parseLines } from "../lib/utils";
import { legacyCommunitiesFromSourceTargets, replaceSourceTargets, sourceLabels, sourceTargetDisplayValue, sourceTargetLabels, sourceTargetsForSource, targetsFromLines } from "../lib/sourceTargets";
import { useWorkbenchStore, useWorkbenchUiField } from "../store/workbenchStore";
import type { Campaign, CampaignCreateStep, CampaignFormTab, CampaignFreshnessWindow, CampaignType, FacebookCaptureMode, OldThreadBehavior, SearchRun, SearchSource } from "../types";

function campaignSectionLabel(label: string, id: CampaignCreateStep | CampaignFormTab, localBusinessOnly: boolean) {
  if (!localBusinessOnly) return label;
  if (id === "search") return "Places";
  if (id === "filters") return "Lead filters";
  if (id === "reply") return "Outreach";
  return label;
}

export function CampaignsScreen({
  searchSourceOptions,
  providerName,
  onFillWithAgent,
  onFillNewCampaignWithAgent,
  onFindSourceTargets,
  onCreate,
  onEdit,
  onSelectCampaign,
  onStartSearch,
  onSelectSearchRun,
  onSubmitCreate,
  onCancelCreate,
  onUpdate,
  onDelete,
}: {
  searchSourceOptions: Array<{ id: SearchSource; label: string }>;
  providerName: string;
  onFillWithAgent: (campaign: Campaign, brief: string) => void;
  onFillNewCampaignWithAgent: (brief: string) => void;
  onFindSourceTargets: (campaign: Campaign, source: SearchSource, extraContext?: string) => void;
  onCreate: () => void;
  onEdit: (campaignId: string) => void;
  onSelectCampaign: (campaignId: string) => void;
  onStartSearch: (campaignId: string) => void;
  onSelectSearchRun: (campaignId: string, runId: string) => void;
  onSubmitCreate: () => void;
  onCancelCreate: () => void;
  onUpdate: (campaign: Campaign) => void;
  onDelete: (id: string) => void;
}) {
  const { campaigns, searchRuns, selectedCampaignId } = useWorkbenchStore((state) => state.appState);
  const [activeSection, onSectionChange] = useWorkbenchUiField("activeCampaignSection");
  const [isCreating] = useWorkbenchUiField("isCreatingCampaign");
  const [isEditing] = useWorkbenchUiField("isEditingCampaign");
  const [newCampaignStep, onNewCampaignStep] = useWorkbenchUiField("newCampaignStep");
  const [newCampaignDraft, setNewCampaignDraft] = useWorkbenchUiField("newCampaignDraft");
  const [newCampaignName, setNewCampaignName] = useWorkbenchUiField("newCampaignName");
  const [newCampaignDescription, setNewCampaignDescription] = useWorkbenchUiField("newCampaignDescription");
  const [newCampaignError] = useWorkbenchUiField("newCampaignError");
  const [assistantBrief, onAssistantBriefChange] = useWorkbenchUiField("campaignAssistantBrief");
  const [assistantStatus] = useWorkbenchUiField("campaignAssistantStatus");
  const [isAssistantRunning] = useWorkbenchUiField("isFillingCampaign");
  const [sourceTargetAssistantSource] = useWorkbenchUiField("sourceTargetAssistantSource");
  const onNewCampaignDraft = (campaign: Campaign) => {
    setNewCampaignDraft(campaign);
    setNewCampaignName(campaign.name);
    setNewCampaignDescription(campaign.description);
  };
  const onNewCampaignName = (name: string) => {
    setNewCampaignName(name);
    setNewCampaignDraft((campaign) => ({ ...campaign, name }));
  };
  const onNewCampaignDescription = (description: string) => {
    setNewCampaignDescription(description);
    setNewCampaignDraft((campaign) => ({ ...campaign, description }));
  };

  const selected = campaigns.find((campaign) => campaign.id === selectedCampaignId) || campaigns[0];
  const headerTitle = selected?.name || "Campaigns";
  const headerDescription = selected?.description || "Create focused outreach searches with campaign-specific signals and limits.";
  const selectedSources = selected?.enabledSearchSources?.length
    ? selected.enabledSearchSources
    : searchSourceOptions.map((source) => source.id);
  const selectedSourceLabels = searchSourceOptions
    .filter((source) => selectedSources.includes(source.id))
    .map((source) => source.label)
    .join(", ");
  const selectedTargetCount = selected ? sourceTargetLabels(selected).length : 0;
  if (isCreating) {
    return (
      <CampaignCreatePanel
        step={newCampaignStep}
        campaign={newCampaignDraft}
        searchSourceOptions={searchSourceOptions}
        name={newCampaignName}
        description={newCampaignDescription}
        error={newCampaignError}
        brief={assistantBrief}
        status={assistantStatus}
        isAssistantRunning={isAssistantRunning}
        onStep={onNewCampaignStep}
        onCampaign={onNewCampaignDraft}
        onName={onNewCampaignName}
        onDescription={onNewCampaignDescription}
        onBrief={onAssistantBriefChange}
        onFillAll={onFillNewCampaignWithAgent}
        onSubmit={onSubmitCreate}
        onCancel={onCancelCreate}
      />
    );
  }

  if (!isEditing) {
    return (
      <CampaignListScreen
        campaigns={campaigns}
        searchRuns={searchRuns}
        searchSourceOptions={searchSourceOptions}
        onCreate={onCreate}
        onEdit={onEdit}
        onSelectCampaign={onSelectCampaign}
        onStartSearch={onStartSearch}
        onSelectSearchRun={onSelectSearchRun}
      />
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <SectionHeader
        title={headerTitle}
        description={headerDescription}
        meta={
          selected ? (
            <>
              <span className="font-medium text-foreground">{selected.enabled ? "Active" : "Disabled"}</span>
              <span aria-hidden="true">·</span>
              <span>{campaignTypeLabel(selected.type)}</span>
              <span aria-hidden="true">·</span>
              <span>
                {selectedSources.length} source{selectedSources.length === 1 ? "" : "s"}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {selectedTargetCount} target{selectedTargetCount === 1 ? "" : "s"}
              </span>
              <span aria-hidden="true">·</span>
              <span className="max-w-96 truncate">{selectedSourceLabels}</span>
              <Switch checked={selected.enabled} onCheckedChange={(enabled) => onUpdate({ ...selected, enabled })} label="Enabled" />
            </>
          ) : null
        }
      />
      <div className="min-h-0 flex-1 overflow-y-auto bg-white">
        <div className="min-h-full w-full">
          {selected ? (
            <CampaignForm
              campaign={selected}
              activeSection={activeSection}
              searchSourceOptions={searchSourceOptions}
              assistantBrief={assistantBrief}
              assistantStatus={assistantStatus}
              isAssistantRunning={isAssistantRunning}
              sourceTargetAssistantSource={sourceTargetAssistantSource}
              providerName={providerName}
              onAssistantBriefChange={onAssistantBriefChange}
              onSectionChange={onSectionChange}
              onFillWithAgent={onFillWithAgent}
              onFindSourceTargets={onFindSourceTargets}
              onUpdate={onUpdate}
              onDelete={onDelete}
            />
          ) : (
            <div className="text-sm text-muted-foreground">Create a campaign to begin.</div>
          )}
        </div>
      </div>
    </div>
  );
}

function CampaignListScreen({
  campaigns,
  searchRuns,
  searchSourceOptions,
  onCreate,
  onEdit,
  onSelectCampaign,
  onStartSearch,
  onSelectSearchRun,
}: {
  campaigns: Campaign[];
  searchRuns: SearchRun[];
  searchSourceOptions: Array<{ id: SearchSource; label: string }>;
  onCreate: () => void;
  onEdit: (campaignId: string) => void;
  onSelectCampaign: (campaignId: string) => void;
  onStartSearch: (campaignId: string) => void;
  onSelectSearchRun: (campaignId: string, runId: string) => void;
}) {
  const activeCount = campaigns.filter((campaign) => campaign.enabled).length;
  const savedSearchesByCampaign = useMemo(() => {
    const grouped = new Map<string, ReturnType<typeof groupSearchRunsBySavedSearch>>();
    for (const campaign of campaigns) {
      grouped.set(
        campaign.id,
        groupSearchRunsBySavedSearch(searchRuns.filter((run) => run.campaignId === campaign.id)),
      );
    }
    return grouped;
  }, [campaigns, searchRuns]);
  const savedSearchCount = Array.from(savedSearchesByCampaign.values()).reduce((total, searches) => total + searches.length, 0);

  return (
    <div className="flex h-full min-h-0 flex-col bg-white">
      <SectionHeader
        title="Campaigns"
        description="Browse and manage campaign setup, sources, filters, and reply style."
        meta={
          <>
            <span>{campaigns.length} campaign{campaigns.length === 1 ? "" : "s"}</span>
            <span aria-hidden="true">·</span>
            <span>{activeCount} active</span>
            <span aria-hidden="true">·</span>
            <span>{savedSearchCount} saved search{savedSearchCount === 1 ? "" : "es"}</span>
          </>
        }
        action={
          <Button onClick={onCreate}>
            <Plus className="h-4 w-4" />
            New campaign
          </Button>
        }
      />
      <main className="scrollbar-soft min-h-0 flex-1 overflow-y-auto px-5 py-8">
        <div className="mx-auto grid w-full min-w-0 max-w-[900px] gap-7">
          <section className="space-y-4">
            <h2 className="text-sm font-semibold">All campaigns</h2>
            <div className="overflow-hidden rounded-md bg-card">
              {campaigns.length ? (
                <div className="grid gap-4 p-4">
                {campaigns.map((campaign) => {
                const enabledSources = campaign.enabledSearchSources?.length
                  ? campaign.enabledSearchSources
                  : searchSourceOptions.map((source) => source.id);
                const sourceLabels = searchSourceOptions
                  .filter((source) => enabledSources.includes(source.id))
                  .map((source) => source.label)
                  .join(", ");
                const targetCount = sourceTargetLabels(campaign).length;
                const campaignSavedSearches = savedSearchesByCampaign.get(campaign.id) || [];
                const runCount = campaignSavedSearches.length;

                return (
                  <div key={campaign.id} className="min-w-0 overflow-hidden rounded-md border bg-card">
                    <div className="grid min-h-16 min-w-0 gap-4 px-4 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-8">
                      <button
                      type="button"
                      className="flex min-w-0 max-w-full items-start gap-3 overflow-hidden rounded-md text-left outline-none transition hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                      onClick={() => onSelectCampaign(campaign.id)}
                    >
                      <CampaignIconAvatar campaign={campaign} size="md" />
                      <span className="grid min-w-0 flex-1 gap-1 overflow-hidden">
                        <span className="flex min-w-0 max-w-full items-center gap-2 overflow-hidden">
                          <span className="min-w-0 truncate text-sm font-semibold">{campaign.name}</span>
                          <Badge tone={campaign.enabled ? "success" : "muted"} className="shrink-0">
                            {campaign.enabled ? "Active" : "Off"}
                          </Badge>
                        </span>
                        <span className="line-clamp-2 max-w-full break-words text-sm leading-5 text-muted-foreground [overflow-wrap:anywhere]">
                          {campaign.description || "No description yet."}
                        </span>
                        <span className="flex min-w-0 max-w-full flex-wrap gap-x-2 gap-y-1 overflow-hidden text-xs text-muted-foreground">
                          <span>{campaignTypeLabel(campaign.type)}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {enabledSources.length} source{enabledSources.length === 1 ? "" : "s"}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {targetCount} target{targetCount === 1 ? "" : "s"}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {runCount} saved search{runCount === 1 ? "" : "es"}
                          </span>
                          {sourceLabels ? (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="min-w-0 max-w-full truncate sm:max-w-80">{sourceLabels}</span>
                            </>
                          ) : null}
                        </span>
                      </span>
                    </button>
                      <div className="flex w-full min-w-0 shrink-0 items-center justify-start gap-2 sm:w-auto sm:justify-end">
                      <Button type="button" variant="outline" size="sm" onClick={() => onStartSearch(campaign.id)}>
                        <Search className="h-4 w-4" />
                        Search
                      </Button>
                      <Button type="button" variant="outline" size="sm" onClick={() => onEdit(campaign.id)}>
                        <Pencil className="h-4 w-4" />
                        Edit
                      </Button>
                      </div>
                    </div>
                    {campaignSavedSearches.length ? (
                      <div className="mx-4 mb-4 min-w-0 overflow-hidden rounded-md border bg-muted/20 sm:ml-16">
                        {campaignSavedSearches.map((savedSearch, index) => (
                          <button
                            key={savedSearch.id}
                            type="button"
                            title={`${formatSearchRunLabel(savedSearch.latestRun)} - ${savedSearch.runs.length} check${savedSearch.runs.length === 1 ? "" : "s"}`}
                            className="grid min-h-10 w-full min-w-0 grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-2 border-b px-4 py-3 text-left text-sm transition last:border-b-0 hover:bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            onClick={() => onSelectSearchRun(campaign.id, savedSearch.id)}
                          >
                            <Search className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                            <span className="min-w-0 flex-1 truncate">
                              <span className="font-medium text-foreground">{index === 0 ? "Latest: " : ""}</span>
                              {savedSearch.originalPrompt || "Campaign search"}
                            </span>
                            <span className="shrink-0 whitespace-nowrap text-xs text-muted-foreground">
                              {savedSearch.resultCount} result{savedSearch.resultCount === 1 ? "" : "s"}
                            </span>
                            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                );
              })}
                </div>
              ) : (
                <SettingsRow title="No campaigns yet" description="Create your first campaign to define sources, filters, and reply style.">
                  <Button onClick={onCreate}>
                    <Plus className="h-4 w-4" />
                    New campaign
                  </Button>
                </SettingsRow>
              )}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}

function CampaignCreatePanel({
  step,
  campaign,
  searchSourceOptions,
  name,
  description,
  error,
  brief,
  status,
  isAssistantRunning,
  onStep,
  onCampaign,
  onName,
  onDescription,
  onBrief,
  onFillAll,
  onSubmit,
  onCancel,
}: {
  step: CampaignCreateStep;
  campaign: Campaign;
  searchSourceOptions: Array<{ id: SearchSource; label: string }>;
  name: string;
  description: string;
  error: string;
  brief: string;
  status: string;
  isAssistantRunning: boolean;
  onStep: (step: CampaignCreateStep) => void;
  onCampaign: (campaign: Campaign) => void;
  onName: (value: string) => void;
  onDescription: (value: string) => void;
  onBrief: (value: string) => void;
  onFillAll: (brief: string) => void;
  onSubmit: () => void;
  onCancel: () => void;
}) {
  const stepIndex = Math.max(campaignCreateSteps.findIndex((item) => item.id === step), 0);
  const patch = (changes: Partial<Campaign>) => onCampaign({ ...campaign, ...changes });
  const primarySource = campaign.enabledSearchSources?.[0] || searchSourceOptions[0]?.id || "reddit";
  const localBusinessOnly = isLocalBusinessOnlyCampaign(campaign);
  const updatePrimarySource = (source: SearchSource) => {
    onCampaign({
      ...campaign,
      type: source === "google_places" ? "lead_research" : campaign.type,
      enabledSearchSources: [source],
    });
  };
  const goNext = () => onStep(campaignCreateSteps[Math.min(stepIndex + 1, campaignCreateSteps.length - 1)].id);
  const goBack = () => onStep(campaignCreateSteps[Math.max(stepIndex - 1, 0)].id);
  const stepDescription =
    step === "brief"
      ? "Start from a short brief or let the assistant fill the setup."
      : step === "basics"
        ? localBusinessOnly
          ? "Name the campaign and define the businesses to find."
          : "Name the campaign and define who it is for."
        : step === "search"
          ? localBusinessOnly
            ? "Confirm the Local Businesses source and result handling."
            : "Choose where this campaign searches and how fresh threads should be."
          : step === "filters"
            ? localBusinessOnly
              ? "Tune lead filters and exclusions."
              : "Tune the fit signals, exclusions, and link rules."
            : localBusinessOnly
              ? "Set the outreach tone and manual contact limits."
              : "Set the reply tone and manual outreach limits.";
  const action = (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <Button type="button" variant="outline" onClick={onCancel}>
        Cancel
      </Button>
      {stepIndex > 0 ? (
        <Button type="button" variant="outline" onClick={goBack}>
          Back
        </Button>
      ) : null}
      {step === "brief" ? null : step !== "reply" ? (
        <Button type="button" onClick={goNext}>
          Next
          <ChevronRight className="h-4 w-4" />
        </Button>
      ) : (
        <Button type="submit">
          <Plus className="h-4 w-4" />
          Create campaign
        </Button>
      )}
    </div>
  );

  return (
    <form
      className="flex h-full min-h-0 flex-col bg-white"
      onSubmit={(event) => {
        event.preventDefault();
        if (step === "reply") onSubmit();
        else goNext();
      }}
    >
      <SectionHeader
        title="New campaign"
        description={stepDescription}
        meta={error ? <span className="font-medium text-destructive">{error}</span> : null}
        action={action}
      />
      <Tabs
        value={step}
        onValueChange={(value) => onStep(value as CampaignCreateStep)}
        className="mx-5 mt-5 w-fit max-w-full overflow-x-auto md:hidden"
      >
        <TabsList aria-label="New campaign steps">
          {campaignCreateSteps.map((item, index) => (
            <TabsTrigger key={item.id} value={item.id}>
              {index + 1}. {campaignSectionLabel(item.label, item.id, localBusinessOnly)}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <main className="scrollbar-soft min-h-0 flex-1 overflow-y-auto px-5 py-8">
        {step === "brief" ? (
          <div className="flex min-h-full w-full items-center justify-center">
            <div className="w-full max-w-[820px]">
              <div className="mb-5 space-y-1 text-center">
                <h2 className="text-xl font-semibold">Start a campaign</h2>
                <p className="text-sm text-muted-foreground">
                  {localBusinessOnly
                    ? "Tell us which businesses to find, where they are, or paste a website URL."
                    : "Tell us about the audience, topic, goal, or paste a website URL."}
                </p>
              </div>
              <WorkbenchComposer
                autoFocus
                value={brief}
                onChange={onBrief}
                placeholder={
                  primarySource === "google_places"
                    ? 'Example: "dental clinics in Amsterdam" or "gyms in Rotterdam"'
                    : 'Tell us about your campaign, or paste a URL. Example: "Find UK nurses asking about Band 5 take-home pay"'
                }
                disabled={isAssistantRunning}
                textareaClassName="max-h-44 min-h-32 resize-none py-4"
                footerClassName="flex-col gap-2 border-t py-2 sm:flex-row sm:items-center"
                leftControls={
                  <>
                    <CampaignTypeMenu campaign={campaign} onUpdateCampaign={onCampaign} />
                    <CampaignSourceSelect
                      value={primarySource}
                      options={searchSourceOptions}
                      disabled={isAssistantRunning}
                      onChange={updatePrimarySource}
                    />
                  </>
                }
                rightControls={
                  <>
                    <Button
                      type="button"
                      className="h-9 rounded-full px-3"
                      disabled={!brief.trim() || isAssistantRunning}
                      title="Create a campaign draft from this brief"
                      onClick={() => onFillAll(brief)}
                    >
                      {isAssistantRunning ? <Loader2 className="h-4 w-4 animate-spin" /> : <SendHorizontal className="h-4 w-4" />}
                      {isAssistantRunning ? "Creating..." : "Create"}
                    </Button>
                  </>
                }
              />
              {status ? <p className="mt-3 text-center text-sm text-muted-foreground">{status}</p> : null}
              <div className="mt-4 text-center">
                <button
                  type="button"
                  className="text-sm font-medium text-primary underline-offset-4 hover:underline"
                  onClick={goNext}
                >
                  Skip and continue
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="mx-auto grid w-full max-w-[900px] gap-7">
            {step === "basics" ? (
              <CampaignBasicsSection
                title="Basics"
                campaign={campaign}
                name={name}
                description={description}
                nameError={Boolean(error)}
                isAssistantRunning={isAssistantRunning}
                onNameChange={onName}
                onDescriptionChange={onDescription}
                onPatch={patch}
              />
            ) : null}

            {step === "search" ? (
              <CampaignSearchSection
                campaign={campaign}
                searchSourceOptions={searchSourceOptions}
                isAssistantRunning={isAssistantRunning}
                onPatch={patch}
              />
            ) : null}

            {step === "filters" ? (
              <CampaignFiltersSection campaign={campaign} onPatch={patch} />
            ) : null}

            {step === "reply" ? (
              <CampaignReplySection campaign={campaign} onPatch={patch} />
            ) : null}
          </div>
        )}
      </main>
    </form>
  );
}

function SourceTargetPromptTextarea({
  source,
  label,
  hint,
  placeholder,
  value,
  enabled,
  targetCount,
  isFinding,
  isAssistantRunning,
  onChange,
  onFindTargets,
  showMeta = true,
}: {
  source: SearchSource;
  label: string;
  hint: string;
  placeholder: string;
  value: string;
  enabled: boolean;
  targetCount: number;
  isFinding: boolean;
  isAssistantRunning: boolean;
  onChange: (value: string) => void;
  onFindTargets?: (extraContext?: string) => void;
  showMeta?: boolean;
}) {
  return (
    <div className="grid gap-1.5">
      <div
        className={cn(
          "relative",
          !enabled && "opacity-60",
        )}
      >
        <Textarea
          aria-label={label}
          className={cn("max-h-44 min-h-28", onFindTargets && "pb-12 pr-14")}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          disabled={!enabled}
        />
        {onFindTargets ? (
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label={`Find ${sourceLabels[source]} targets with AI`}
            title={`Ask AI to find relevant ${sourceLabels[source]} targets for this campaign`}
            className="absolute bottom-2 right-2 h-8 w-8 rounded-full"
            disabled={isAssistantRunning || !enabled}
            onClick={() => onFindTargets(value)}
          >
            {isFinding ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Bot className="h-3.5 w-3.5" />}
          </Button>
        ) : null}
      </div>
      {showMeta ? (
        <div className="flex min-w-0 items-center gap-2 px-1 text-xs text-muted-foreground">
          <span className="text-xs text-muted-foreground">
            {targetCount} target{targetCount === 1 ? "" : "s"}
          </span>
          <span className="h-1 w-1 rounded-full bg-muted-foreground/35" />
          <span className="truncate">{hint}</span>
        </div>
      ) : null}
    </div>
  );
}

function LineListTextarea({
  values,
  onValuesChange,
  className,
  placeholder,
}: {
  values: string[];
  onValuesChange: (values: string[]) => void;
  className?: string;
  placeholder?: string;
}) {
  const formatted = formatLines(values);
  const [draft, setDraft] = useState(formatted);
  const [isFocused, setIsFocused] = useState(false);

  useEffect(() => {
    if (!isFocused) setDraft(formatted);
  }, [formatted, isFocused]);

  return (
    <Textarea
      className={className}
      value={draft}
      placeholder={placeholder}
      onFocus={() => setIsFocused(true)}
      onBlur={() => {
        setIsFocused(false);
        setDraft(formatLines(parseLines(draft)));
      }}
      onChange={(event) => {
        setDraft(event.target.value);
        onValuesChange(parseLines(event.target.value));
      }}
    />
  );
}

function CampaignBasicsSection({
  title,
  campaign,
  name,
  description,
  nameError,
  isAssistantRunning,
  onNameChange,
  onDescriptionChange,
  onPatch,
}: {
  title: string;
  campaign: Campaign;
  name: string;
  description: string;
  nameError?: boolean;
  isAssistantRunning: boolean;
  onNameChange: (value: string) => void;
  onDescriptionChange: (value: string) => void;
  onPatch: (changes: Partial<Campaign>) => void;
}) {
  const localBusinessOnly = isLocalBusinessOnlyCampaign(campaign);
  const targetTitle = localBusinessOnly ? "Target businesses" : "Target audience";
  const targetDescription = localBusinessOnly
    ? "Business categories, niches, or accounts this campaign should find."
    : "Who this campaign is meant to help.";
  const targetPlaceholder = localBusinessOnly ? "Dental clinics in Amsterdam" : undefined;
  const descriptionLabel = localBusinessOnly ? "Lead research summary" : "Description";
  const descriptionHelp = localBusinessOnly
    ? "Short summary of the local business leads to find and why they fit."
    : "Short summary shown in campaign lists and search context.";

  return (
    <SettingsPanel title={title}>
      <SettingsRow title="Campaign icon" description="Upload an icon or pull a favicon from the campaign website.">
        <div className="w-full sm:w-[420px]">
          <CampaignIconField campaign={campaign} isAssistantRunning={isAssistantRunning} onChange={onPatch} />
        </div>
      </SettingsRow>
      <SettingsRow title="Campaign name" description="The name shown in the sidebar and breadcrumb.">
        <SettingsInput value={name} onChange={(event) => onNameChange(event.target.value)} aria-invalid={nameError} />
      </SettingsRow>
      {localBusinessOnly ? (
        <SettingsRow title="Campaign type" description="Local Businesses campaigns are lead research campaigns.">
          <SettingsInput readOnly value="Lead research" />
        </SettingsRow>
      ) : (
        <SettingsRow title="Campaign type" description={campaignTypeDescription(campaign.type)}>
          <SettingsSelect
            value={campaign.type}
            onChange={(event) => onPatch({ type: event.target.value as CampaignType })}
          >
            {campaignTypeOptions.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </SettingsSelect>
        </SettingsRow>
      )}
      <SettingsRow title={targetTitle} description={targetDescription}>
        <SettingsInput
          value={campaign.targetAudience}
          placeholder={targetPlaceholder}
          onChange={(event) => onPatch({ targetAudience: event.target.value })}
        />
      </SettingsRow>
      <SettingsRow title={descriptionLabel} description={descriptionHelp}>
        <Textarea
          value={description}
          onChange={(event) => onDescriptionChange(event.target.value)}
          className="min-h-20 w-full sm:w-[420px]"
        />
      </SettingsRow>
    </SettingsPanel>
  );
}

function sourceTileStatus(source: SearchSource, targetCount: number) {
  if (source === "google_places") return "Live Places";
  if (targetCount > 0) return `${targetCount} target${targetCount === 1 ? "" : "s"}`;
  return "No targets";
}

function SourceCheckboxTile({
  source,
  label,
  checked,
  locked,
  targetCount,
  onToggle,
}: {
  source: SearchSource;
  label: string;
  checked: boolean;
  locked: boolean;
  targetCount: number;
  onToggle: (checked: boolean) => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={checked}
      disabled={locked}
      title={locked ? "At least one source must stay enabled" : undefined}
      className={cn(
        "flex min-h-12 w-full items-center gap-3 px-3 py-2.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed",
        checked ? "bg-card text-foreground" : "bg-card text-muted-foreground hover:bg-muted/30",
        locked && "opacity-80",
      )}
      onClick={() => onToggle(!checked)}
    >
      <span
        className={cn(
          "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border",
          checked ? "border-emerald-400 bg-emerald-500 text-white" : "border-muted-foreground/30 bg-background",
        )}
      >
        {checked ? <Check className="h-3 w-3" /> : null}
      </span>
      <SourceIcon source={source} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{label}</span>
      </span>
      <span className="shrink-0 rounded-sm bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
        {sourceTileStatus(source, targetCount)}
      </span>
    </button>
  );
}

function CampaignSearchSection({
  campaign,
  searchSourceOptions,
  isAssistantRunning,
  sourceTargetAssistantSource,
  onPatch,
  onFindSourceTargets,
}: {
  campaign: Campaign;
  searchSourceOptions: Array<{ id: SearchSource; label: string }>;
  isAssistantRunning: boolean;
  sourceTargetAssistantSource?: SearchSource;
  onPatch: (changes: Partial<Campaign>) => void;
  onFindSourceTargets?: (source: SearchSource, extraContext?: string) => void;
}) {
  const enabledSources = campaign.enabledSearchSources?.length
    ? campaign.enabledSearchSources
    : searchSourceOptions.map((source) => source.id);
  const discussionSourcesEnabled = enabledSources.some((source) => source !== "google_places");
  const facebookCaptureMode = campaign.facebookCaptureMode || "posts";
  const facebookCaptureDescription =
    facebookCaptureModeOptions.find((option) => option.id === facebookCaptureMode)?.description ||
    facebookCaptureModeOptions[0].description;
  const toggleSource = (source: SearchSource, enabled: boolean) => {
    if (!enabled && enabledSources.length === 1 && enabledSources.includes(source)) return;
    const next = enabled
      ? Array.from(new Set([...enabledSources, source]))
      : enabledSources.filter((item) => item !== source);
    onPatch({
      enabledSearchSources: next,
      ...(next.length === 1 && next[0] === "google_places" ? { type: "lead_research" as const } : {}),
    });
  };
  const updateSourceTargets = (source: SearchSource, value: string) => {
    const nextTargets = replaceSourceTargets(campaign.sourceTargets || [], source, targetsFromLines(source, value));
    onPatch({
      sourceTargets: nextTargets,
      targetCommunities: legacyCommunitiesFromSourceTargets(nextTargets),
    });
  };

  return (
    <>
      <SettingsPanel title="Sources">
        <div className="px-3 py-3">
          <div className="grid w-full gap-2">
            {searchSourceOptions.map((source) => {
              const checked = enabledSources.includes(source.id);
              const locked = checked && enabledSources.length === 1;
              const meta = sourceTargetFieldMeta[source.id];
              const targets = sourceTargetsForSource(campaign, source.id);
              return (
                <div
                  key={source.id}
                  className={cn(
                    "overflow-hidden rounded-md border bg-card transition",
                    checked ? "border-emerald-300 shadow-sm" : "border-border",
                  )}
                >
                  <SourceCheckboxTile
                    source={source.id}
                    label={source.label}
                    checked={checked}
                    locked={locked}
                    targetCount={targets.length}
                    onToggle={(nextChecked) => toggleSource(source.id, nextChecked)}
                  />
                  {checked ? (
                    <div className="space-y-3 border-t px-3 pb-3 pt-3">
                      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                        <div className="text-xs font-semibold uppercase text-muted-foreground">Targets</div>
                        <div className="text-xs text-muted-foreground">{meta.hint}</div>
                      </div>
                      <SourceTargetPromptTextarea
                        source={source.id}
                        label={meta.label}
                        hint={meta.hint}
                        placeholder={meta.placeholder}
                        value={sourceTargetDisplayValue(campaign, source.id)}
                        enabled
                        targetCount={targets.length}
                        isFinding={sourceTargetAssistantSource === source.id}
                        isAssistantRunning={isAssistantRunning}
                        onChange={(value) => updateSourceTargets(source.id, value)}
                        onFindTargets={onFindSourceTargets ? (extraContext) => onFindSourceTargets(source.id, extraContext) : undefined}
                        showMeta={false}
                      />
                      {source.id === "facebook_groups" ? (
                        <div className="grid gap-2 border-t pt-3 sm:grid-cols-[1fr_240px] sm:items-center">
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-foreground">Capture mode</div>
                            <div className="mt-1 text-sm leading-5 text-muted-foreground">{facebookCaptureDescription}</div>
                          </div>
                          <SettingsSelect
                            className="max-w-full"
                            value={facebookCaptureMode}
                            onChange={(event) => onPatch({ facebookCaptureMode: event.target.value as FacebookCaptureMode })}
                          >
                            {facebookCaptureModeOptions.map((option) => (
                              <option key={option.id} value={option.id}>
                                {option.label}
                              </option>
                            ))}
                          </SettingsSelect>
                        </div>
                      ) : null}
                      {source.id === "reddit" ? (
                        <div className="flex flex-col gap-3 border-t pt-3 sm:flex-row sm:items-center sm:justify-between">
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-foreground">Broad fallback</div>
                            <div className="mt-1 text-sm leading-5 text-muted-foreground">
                              Allow broader Reddit search only if saved subreddits return no useful results.
                            </div>
                          </div>
                          <Switch
                            checked={campaign.allowRedditBroadFallback === true}
                            onCheckedChange={(checked) => onPatch({ allowRedditBroadFallback: checked })}
                            label="Allow broad fallback"
                          />
                        </div>
                      ) : null}
                      {source.id === "google_places" ? (
                        <div className="grid gap-2 border-t pt-3 sm:grid-cols-[1fr_220px] sm:items-center">
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-foreground">Result handling</div>
                            <div className="mt-1 text-sm leading-5 text-muted-foreground">
                              Uses live Google Places results; thread freshness rules are ignored.
                            </div>
                          </div>
                          <SettingsInput readOnly className="max-w-full" value="Live Places results" />
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      </SettingsPanel>
      {discussionSourcesEnabled ? (
        <SettingsPanel title="Result handling">
          <SettingsRow
            title="Freshness window"
            description={campaignFreshnessOptions.find((option) => option.id === campaign.freshnessWindow)?.description}
          >
            <SettingsSelect
              value={campaign.freshnessWindow}
              onChange={(event) => onPatch({ freshnessWindow: event.target.value as CampaignFreshnessWindow })}
            >
              {campaignFreshnessOptions.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </SettingsSelect>
          </SettingsRow>
          <SettingsRow
            title="Old thread behavior"
            description={oldThreadBehaviorOptions.find((option) => option.id === campaign.oldThreadBehavior)?.description}
          >
            <SettingsSelect
              value={campaign.oldThreadBehavior}
              onChange={(event) => onPatch({ oldThreadBehavior: event.target.value as OldThreadBehavior })}
            >
              {oldThreadBehaviorOptions.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </SettingsSelect>
          </SettingsRow>
        </SettingsPanel>
      ) : null}
    </>
  );
}

function CampaignFiltersSection({
  campaign,
  onPatch,
}: {
  campaign: Campaign;
  onPatch: (changes: Partial<Campaign>) => void;
}) {
  const localBusinessOnly = isLocalBusinessOnlyCampaign(campaign);
  const exclusionTitle = localBusinessOnly ? "Excluded lead patterns" : "Excluded thread patterns";
  const exclusionDescription = localBusinessOnly
    ? 'One per line. Case-insensitive contains match, for example "permanently closed" or "chain headquarters".'
    : 'One per line. Case-insensitive contains match, for example "monthly question thread".';
  const exclusionPlaceholder = localBusinessOnly
    ? "permanently closed\nchain headquarters\nunrelated category"
    : "monthly question thread\nweekly discussion\ndaily thread";
  const allowedLinksTitle = localBusinessOnly ? "Allowed outreach links" : "Allowed links";
  const allowedLinksDescription = localBusinessOnly
    ? "Domains or URLs the outreach draft may mention."
    : "Domains or URLs this campaign may include in replies.";
  const blockedLinksDescription = localBusinessOnly
    ? "Domains or URLs this campaign should avoid in outreach drafts."
    : "Domains or URLs this campaign should avoid.";

  return (
    <SettingsPanel title="Filters">
      {localBusinessOnly ? (
        <SettingsRow title="Lead filters" description="Applied after Google Places details returns phone, status, and address. Website presence is filtered in the inbox.">
          <LocalLeadFilterControls
            value={campaign.localLeadFilters}
            onChange={(localLeadFilters) => onPatch({ localLeadFilters })}
          />
        </SettingsRow>
      ) : null}
      {localBusinessOnly ? null : (
        <>
          <SettingsRow title="Target topics" description="Comma or line separated topics this campaign should look for.">
            <LineListTextarea
              values={campaign.targetTopics}
              onValuesChange={(targetTopics) => onPatch({ targetTopics })}
              className="min-h-24 w-full sm:w-[420px]"
            />
          </SettingsRow>
          <SettingsRow title="Positive signals" description="Words or phrases that make a result a better fit.">
            <LineListTextarea
              values={campaign.positiveSignals}
              onValuesChange={(positiveSignals) => onPatch({ positiveSignals })}
              className="min-h-24 w-full sm:w-[420px]"
            />
          </SettingsRow>
          <SettingsRow title="Negative signals" description="Words or phrases that should lower confidence.">
            <LineListTextarea
              values={campaign.negativeSignals}
              onValuesChange={(negativeSignals) => onPatch({ negativeSignals })}
              className="min-h-24 w-full sm:w-[420px]"
            />
          </SettingsRow>
        </>
      )}
      <SettingsRow
        title={exclusionTitle}
        description={exclusionDescription}
      >
        <LineListTextarea
          className="min-h-28 w-full sm:w-[420px]"
          values={campaign.excludedThreadPatterns}
          onValuesChange={(excludedThreadPatterns) => onPatch({ excludedThreadPatterns })}
          placeholder={exclusionPlaceholder}
        />
      </SettingsRow>
      {localBusinessOnly ? null : (
        <>
          <SettingsRow title={allowedLinksTitle} description={allowedLinksDescription}>
            <LineListTextarea
              values={campaign.allowedLinks}
              onValuesChange={(allowedLinks) => onPatch({ allowedLinks })}
              className="min-h-24 w-full sm:w-[420px]"
            />
          </SettingsRow>
          <SettingsRow title="Blocked links" description={blockedLinksDescription}>
            <LineListTextarea
              values={campaign.blockedLinks}
              onValuesChange={(blockedLinks) => onPatch({ blockedLinks })}
              className="min-h-24 w-full sm:w-[420px]"
            />
          </SettingsRow>
        </>
      )}
    </SettingsPanel>
  );
}

function CampaignReplySection({
  campaign,
  onPatch,
}: {
  campaign: Campaign;
  onPatch: (changes: Partial<Campaign>) => void;
}) {
  const localBusinessOnly = isLocalBusinessOnlyCampaign(campaign);
  const panelTitle = localBusinessOnly ? "Outreach" : "Reply";
  const toneTitle = localBusinessOnly ? "Outreach tone" : "Tone preferences";
  const toneDescription = localBusinessOnly
    ? "How email, contact-form, or call-follow-up drafts should sound."
    : "How replies should sound for this campaign.";
  const fallbackTitle = localBusinessOnly ? "No-link outreach fallback" : "No-link fallback preference";
  const fallbackDescription = localBusinessOnly
    ? "What to do when no campaign link is appropriate for a business lead."
    : "What to do when linking is not appropriate.";
  const limitsTitle = localBusinessOnly ? "Outreach limits" : "Campaign cooldowns";
  const limitsDescription = localBusinessOnly
    ? "Timing, repetition, and manual-contact limits for local business outreach."
    : "Timing and repetition limits for outreach.";

  return (
    <SettingsPanel title={panelTitle}>
      <SettingsRow title={toneTitle} description={toneDescription}>
        <Textarea
          value={campaign.tonePreferences}
          onChange={(event) => onPatch({ tonePreferences: event.target.value })}
          className="min-h-24 w-full sm:w-[420px]"
        />
      </SettingsRow>
      <SettingsRow title={fallbackTitle} description={fallbackDescription}>
        <Textarea
          value={campaign.noLinkFallbackPreference}
          onChange={(event) => onPatch({ noLinkFallbackPreference: event.target.value })}
          className="min-h-24 w-full sm:w-[420px]"
        />
      </SettingsRow>
      <SettingsRow title={limitsTitle} description={limitsDescription}>
        <Textarea
          value={campaign.campaignCooldowns}
          onChange={(event) => onPatch({ campaignCooldowns: event.target.value })}
          className="min-h-24 w-full sm:w-[420px]"
        />
      </SettingsRow>
    </SettingsPanel>
  );
}

function CampaignForm({
  campaign,
  activeSection,
  searchSourceOptions,
  assistantBrief,
  assistantStatus,
  isAssistantRunning,
  sourceTargetAssistantSource,
  providerName,
  onAssistantBriefChange,
  onSectionChange,
  onFillWithAgent,
  onFindSourceTargets,
  onUpdate,
  onDelete,
}: {
  campaign: Campaign;
  activeSection: CampaignFormTab;
  searchSourceOptions: Array<{ id: SearchSource; label: string }>;
  assistantBrief: string;
  assistantStatus: string;
  isAssistantRunning: boolean;
  sourceTargetAssistantSource?: SearchSource;
  providerName: string;
  onAssistantBriefChange: (value: string) => void;
  onSectionChange: (section: CampaignFormTab) => void;
  onFillWithAgent: (campaign: Campaign, brief: string) => void;
  onFindSourceTargets: (campaign: Campaign, source: SearchSource, extraContext?: string) => void;
  onUpdate: (campaign: Campaign) => void;
  onDelete: (id: string) => void;
}) {
  const patch = (changes: Partial<Campaign>) => onUpdate({ ...campaign, ...changes });
  const localBusinessOnly = isLocalBusinessOnlyCampaign(campaign);
  const aiSetupTitle = localBusinessOnly ? "AI lead setup" : "AI setup";
  const providerDescription = localBusinessOnly
    ? "Provider used to fill local business lead details from a brief."
    : "Provider used to fill campaign details from a brief.";
  const assistantBriefTitle = localBusinessOnly ? "Lead brief" : "Brief";
  const assistantPlaceholder = localBusinessOnly
    ? "Describe the business category, location, and fit signals..."
    : "Describe what this campaign should find...";
  const assistantButtonLabel = localBusinessOnly ? "Fill lead setup" : "Fill with AI";
  return (
    <Tabs
      value={activeSection}
      onValueChange={(value) => onSectionChange(value as CampaignFormTab)}
      className="flex h-full min-h-0 w-full flex-col gap-0 bg-white"
    >
      <TabsList aria-label="Campaign settings sections" className="mx-5 mt-5 w-fit max-w-full overflow-x-auto md:hidden">
        {campaignFormTabs.map((tab) => (
          <TabsTrigger key={tab.id} value={tab.id}>
            {campaignSectionLabel(tab.label, tab.id, localBusinessOnly)}
          </TabsTrigger>
        ))}
      </TabsList>

      <main className="scrollbar-soft min-h-0 flex-1 overflow-y-auto px-5 py-8">
        <div className="mx-auto grid w-full max-w-[900px] gap-7">
        <TabsContent value="overview" className="m-0">
          <CampaignBasicsSection
            title="Overview"
            campaign={campaign}
            name={campaign.name}
            description={campaign.description}
            isAssistantRunning={isAssistantRunning}
            onNameChange={(name) => patch({ name })}
            onDescriptionChange={(description) => patch({ description })}
            onPatch={patch}
          />
        </TabsContent>

        <TabsContent value="search" className="m-0">
          <CampaignSearchSection
            campaign={campaign}
            searchSourceOptions={searchSourceOptions}
            isAssistantRunning={isAssistantRunning}
            sourceTargetAssistantSource={sourceTargetAssistantSource}
            onPatch={patch}
            onFindSourceTargets={(source, extraContext) => onFindSourceTargets(campaign, source, extraContext)}
          />
        </TabsContent>

        <TabsContent value="filters" className="m-0">
          <CampaignFiltersSection campaign={campaign} onPatch={patch} />
        </TabsContent>

        <TabsContent value="reply" className="m-0">
          <CampaignReplySection campaign={campaign} onPatch={patch} />
        </TabsContent>

      <SettingsPanel title={aiSetupTitle}>
        <SettingsRow title="Provider" description={providerDescription}>
          <Badge tone="muted">{providerName}</Badge>
        </SettingsRow>
        <SettingsRow title={assistantBriefTitle} description={assistantStatus}>
        <form
          className="grid w-full gap-3 sm:w-[420px]"
          onSubmit={(event) => {
            event.preventDefault();
            onFillWithAgent(campaign, assistantBrief);
          }}
        >
          <WorkbenchComposer
              value={assistantBrief}
            onChange={onAssistantBriefChange}
              placeholder={assistantPlaceholder}
              disabled={isAssistantRunning}
            textareaClassName="min-h-20"
            footerClassName="justify-end"
            rightControls={
              <Button type="submit" disabled={!assistantBrief.trim() || isAssistantRunning}>
                {isAssistantRunning ? <Loader2 className="h-4 w-4 animate-spin" /> : <Bot className="h-4 w-4" />}
                {isAssistantRunning ? "Filling..." : assistantButtonLabel}
              </Button>
            }
          />
        </form>
        </SettingsRow>
      </SettingsPanel>

        <TabsContent value="danger" className="m-0">
          <SettingsPanel title="Danger zone">
            <SettingsRow title="Delete campaign" description="Delete this campaign and remove it from the campaign list.">
              <Button
                type="button"
                variant="outline"
                size="sm"
                title="Delete campaign"
                onClick={() => onDelete(campaign.id)}
                className="text-destructive"
              >
                <Trash2 className="h-4 w-4" />
                Delete campaign
              </Button>
            </SettingsRow>
          </SettingsPanel>
        </TabsContent>
        </div>
      </main>
    </Tabs>
  );
}
