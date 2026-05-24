import { type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import { toast } from "sonner";
import { createEmptyCampaign } from "../data/defaults";
import { waitForBrowserPaint } from "../lib/browserPaint";
import {
  applyWebsiteContextToCampaign,
  mergeSourceTargets,
  websiteContextStatusSuffix,
} from "../lib/campaignHelpers";
import { mergeCampaignSuggestion, sanitizeCampaignSuggestion } from "../lib/campaignSuggestions";
import {
  campaignTextFieldLabel,
  campaignTextRegenerationKey,
  campaignTextRegenerationPromptWithInstruction,
  campaignTextSuggestionPatch,
  type CampaignTextRegenerationTarget,
} from "../lib/campaignTextRegeneration";
import { applyLocalBusinessCampaignDefaults } from "../lib/localBusinessCampaign";
import { providerActionErrorMessage } from "../lib/providerErrors";
import { providerLabel } from "../lib/providerLabels";
import { createNewSearchDraftId } from "../lib/searchDrafts";
import { groupSearchRunsBySavedSearch } from "../lib/searchRuns";
import { mergeSearchSuggestions, sanitizeSearchSuggestions } from "../lib/searchSuggestions";
import {
  legacyCommunitiesFromSourceTargets,
  sourceLabels,
} from "../lib/sourceTargets";
import { createId, nowIso } from "../lib/utils";
import { campaignBriefWithWebsiteContext, readWebsiteContextFromBrief } from "../lib/websiteContext";
import type { LLMProvider } from "../providers/interfaces";
import { sourceTargetSuggestionPrompt } from "../prompts";
import {
  useWorkbenchAppState,
  useWorkbenchUiField,
} from "../store/workbenchStore";
import type { AppState, Campaign, CampaignAssistantTask, CampaignSuggestion, SearchSource } from "../types";

function upsertById<T extends { id: string }>(items: T[], next: T) {
  return items.map((item) => (item.id === next.id ? next : item));
}

function countLabel(count: number, singular: string, plural = `${singular}s`) {
  return `${count} ${count === 1 ? singular : plural}`;
}

function primarySourceForCampaign(campaign: Campaign): SearchSource {
  return campaign.enabledSearchSources[0] || "reddit";
}

function filterCampaignToSources(campaign: Campaign, sources: SearchSource[]): Campaign {
  const allowed = new Set(sources);
  return {
    ...campaign,
    enabledSearchSources: sources,
    sourceTargets: campaign.sourceTargets.filter((target) => allowed.has(target.source)),
    searchSuggestions: campaign.searchSuggestions.filter((suggestion) => !suggestion.source || allowed.has(suggestion.source)),
  };
}

function filterCampaignSuggestionToSources(
  suggestion: CampaignSuggestion,
  sources: SearchSource[],
): CampaignSuggestion {
  const allowed = new Set(sources);
  return {
    ...suggestion,
    enabledSearchSources: sources,
    sourceTargets: suggestion.sourceTargets?.filter((target) => allowed.has(target.source)),
    searchSuggestions: suggestion.searchSuggestions?.filter(
      (suggestion) => !suggestion.source || allowed.has(suggestion.source),
    ),
    targetCommunities: undefined,
  };
}

export function useCampaignActions({
  activeLLM,
  selectedSearchRunIdRef,
  resetSearchProgress,
  setSearchTraceViewId,
}: {
  activeLLM: LLMProvider;
  selectedSearchRunIdRef: MutableRefObject<string | undefined>;
  resetSearchProgress: (viewId?: string, status?: string) => void;
  setSearchTraceViewId: Dispatch<SetStateAction<string | undefined>>;
}) {
  const [state, setState] = useWorkbenchAppState();
  const [view, setView] = useWorkbenchUiField("view");
  const [, setLastAppView] = useWorkbenchUiField("lastAppView");
  const [, setActiveCampaignSection] = useWorkbenchUiField("activeCampaignSection");
  const [, setPrompt] = useWorkbenchUiField("prompt");
  const [, setSubmittedPrompt] = useWorkbenchUiField("submittedPrompt");
  const [, setSearchSourceOverride] = useWorkbenchUiField("searchSourceOverride");
  const [, setRunStatus] = useWorkbenchUiField("runStatus");
  const [, setSelectedSearchRunId] = useWorkbenchUiField("selectedSearchRunId");
  const [pendingCampaignDeleteId, setPendingCampaignDeleteId] = useWorkbenchUiField("pendingCampaignDeleteId");
  const [, setIsCreatingCampaign] = useWorkbenchUiField("isCreatingCampaign");
  const [, setIsEditingCampaign] = useWorkbenchUiField("isEditingCampaign");
  const [, setComposerFocusNonce] = useWorkbenchUiField("composerFocusNonce");
  const [newCampaignDraft, setNewCampaignDraft] = useWorkbenchUiField("newCampaignDraft");
  const [newCampaignName, setNewCampaignName] = useWorkbenchUiField("newCampaignName");
  const [newCampaignDescription, setNewCampaignDescription] = useWorkbenchUiField("newCampaignDescription");
  const [, setNewCampaignError] = useWorkbenchUiField("newCampaignError");
  const [, setNewCampaignStep] = useWorkbenchUiField("newCampaignStep");
  const [, setCampaignAssistantBrief] = useWorkbenchUiField("campaignAssistantBrief");
  const [, setCampaignAssistantStatus] = useWorkbenchUiField("campaignAssistantStatus");
  const [isFillingCampaign, setIsFillingCampaign] = useWorkbenchUiField("isFillingCampaign");
  const [campaignAssistantTask, setCampaignAssistantTask] = useWorkbenchUiField("campaignAssistantTask");
  const [, setRegeneratingCampaignTextField] = useWorkbenchUiField("regeneratingCampaignTextField");
  const [generatingSuggestionCampaignId, setGeneratingSuggestionCampaignId] =
    useWorkbenchUiField("generatingSuggestionCampaignId");
  const [, setSearchSuggestionIssue] = useWorkbenchUiField("searchSuggestionIssue");
  const [, setSourceTargetAssistantSource] = useWorkbenchUiField("sourceTargetAssistantSource");
  const [, setSelectedOpportunityId] = useWorkbenchUiField("selectedOpportunityId");
  const selectedCampaign =
    state.campaigns.find((campaign) => campaign.id === state.selectedCampaignId) || state.campaigns[0];

  function commit(updater: (current: AppState) => AppState) {
    setState((current) => updater(current));
  }

  function updateCampaign(next: Campaign) {
    commit((current) => ({
      ...current,
      campaigns: upsertById(current.campaigns, { ...next, updatedAt: nowIso() }),
    }));
  }

  function startAssistantTask(task: Omit<CampaignAssistantTask, "id" | "startedAt" | "updatedAt">) {
    const now = nowIso();
    const next = {
      ...task,
      id: createId("campaign_ai"),
      startedAt: now,
      updatedAt: now,
    };
    setCampaignAssistantTask(next);
    return next.id;
  }

  function updateAssistantTask(taskId: string, patch: Partial<Pick<CampaignAssistantTask, "detail" | "status" | "title" | "campaignName">>) {
    setCampaignAssistantTask((current) =>
      current?.id === taskId ? { ...current, ...patch, updatedAt: nowIso() } : current,
    );
    if (patch.detail) setCampaignAssistantStatus(patch.detail);
  }

  function openCampaignAssistantTask() {
    if (!campaignAssistantTask) return;
    const task = campaignAssistantTask;
    const shouldDismissTask = task.status !== "running";

    setSelectedOpportunityId(undefined);
    setSelectedSearchRunId(undefined);
    selectedSearchRunIdRef.current = undefined;
    setSearchSourceOverride(undefined);

    if (task.kind === "new_campaign") {
      if (view !== "campaigns") setLastAppView(view);
      setIsCreatingCampaign(true);
      setIsEditingCampaign(false);
      setNewCampaignStep(task.status === "running" ? "brief" : "basics");
      setActiveCampaignSection("overview");
      setView("campaigns");
      if (shouldDismissTask) setCampaignAssistantTask(undefined);
      return;
    }

    if (task.campaignId) {
      startEditCampaign(task.campaignId);
      setActiveCampaignSection(task.kind === "source_targets" ? "search" : "overview");
      if (shouldDismissTask) setCampaignAssistantTask(undefined);
    }
  }

  function deleteCampaign(campaignId: string) {
    if (!state.campaigns.some((campaign) => campaign.id === campaignId)) return;
    setPendingCampaignDeleteId(campaignId);
  }

  function confirmDeleteCampaign() {
    if (!pendingCampaignDeleteId) return;
    const campaignId = pendingCampaignDeleteId;
    const campaign = state.campaigns.find((item) => item.id === campaignId);
    const searchCount = state.searchRuns.filter((run) => run.campaignId === campaignId).length;
    const opportunityCount = state.opportunities.filter((opportunity) => opportunity.campaignId === campaignId).length;

    commit((current) => {
      const nextCampaigns = current.campaigns.filter((campaign) => campaign.id !== campaignId);
      const deletedOpportunityIds = new Set(
        current.opportunities
          .filter((opportunity) => opportunity.campaignId === campaignId)
          .map((opportunity) => opportunity.id),
      );
      return {
        ...current,
        campaigns: nextCampaigns,
        selectedCampaignId:
          current.selectedCampaignId === campaignId ? nextCampaigns[0]?.id : current.selectedCampaignId,
        searchRuns: current.searchRuns.filter((run) => run.campaignId !== campaignId),
        opportunities: current.opportunities.filter((opportunity) => opportunity.campaignId !== campaignId),
        localLeadProfiles: current.localLeadProfiles.filter((profile) => profile.campaignId !== campaignId),
        threadSnapshots: current.threadSnapshots.filter((snapshot) => !deletedOpportunityIds.has(snapshot.opportunityId)),
        drafts: current.drafts.filter((draft) => draft.campaignId !== campaignId),
        history: current.history.filter((item) => item.campaignId !== campaignId),
        linkUsage: current.linkUsage.filter((item) => item.campaignId !== campaignId),
      };
    });

    setPendingCampaignDeleteId(undefined);
    setIsCreatingCampaign(false);
    setIsEditingCampaign(false);
    setActiveCampaignSection("overview");
    setSelectedSearchRunId(undefined);
    selectedSearchRunIdRef.current = undefined;
    setSelectedOpportunityId(undefined);
    setView("campaigns");
    toast.success("Campaign deleted", {
      description: `${campaign?.name || "Campaign"} removed with ${countLabel(searchCount, "search", "searches")} and ${countLabel(opportunityCount, "saved result")}.`,
    });
  }

  function startCampaignSearch(campaignId: string) {
    const draftId = createNewSearchDraftId(campaignId);
    setPrompt("");
    setSubmittedPrompt("");
    setSearchSourceOverride(undefined);
    setRunStatus("Ready for a new search. Add an optional angle or run the campaign.");
    resetSearchProgress(draftId, "Ready for a new search. Add an optional angle or run the campaign.");
    setSearchTraceViewId(undefined);
    setSelectedSearchRunId(draftId);
    selectedSearchRunIdRef.current = draftId;
    setSelectedOpportunityId(undefined);
    commit((current) => ({ ...current, selectedCampaignId: campaignId }));
    setIsCreatingCampaign(false);
    setIsEditingCampaign(false);
    setView("search");
    setComposerFocusNonce((value) => value + 1);
  }

  function startEditCampaign(campaignId: string) {
    if (view !== "campaigns") setLastAppView(view);
    commit((current) => ({ ...current, selectedCampaignId: campaignId }));
    setActiveCampaignSection("overview");
    setSearchSourceOverride(undefined);
    setIsCreatingCampaign(false);
    setIsEditingCampaign(true);
    setSelectedSearchRunId(undefined);
    selectedSearchRunIdRef.current = undefined;
    setSelectedOpportunityId(undefined);
    setView("campaigns");
  }

  function startCreateCampaign() {
    const draft = createEmptyCampaign("");
    const sourceLockedDraft = filterCampaignToSources(draft, [primarySourceForCampaign(draft)]);
    setNewCampaignDraft(sourceLockedDraft);
    setNewCampaignStep("brief");
    setActiveCampaignSection("overview");
    setNewCampaignName("");
    setNewCampaignDescription("");
    setCampaignAssistantBrief("");
    setCampaignAssistantStatus("Tell us what this campaign should find, or paste a URL.");
    if (!isFillingCampaign) setCampaignAssistantTask(undefined);
    setNewCampaignError("");
    setSearchSourceOverride(undefined);
    setIsCreatingCampaign(true);
    setIsEditingCampaign(false);
    if (view !== "campaigns") setLastAppView(view);
    setView("campaigns");
  }

  function cancelCreateCampaign() {
    setIsCreatingCampaign(false);
    setIsEditingCampaign(false);
    setNewCampaignError("");
  }

  function submitCreateCampaign() {
    const name = (newCampaignDraft.name || newCampaignName).trim();
    const description = (newCampaignDraft.description || newCampaignDescription).trim();
    if (!name) {
      setNewCampaignError("Campaign name is required.");
      setNewCampaignStep("brief");
      toast.warning("Campaign name required", { description: "Add a name before creating the campaign." });
      return;
    }
    if (state.campaigns.some((campaign) => campaign.name.trim().toLowerCase() === name.toLowerCase())) {
      setNewCampaignError("A campaign with this name already exists.");
      toast.warning("Duplicate campaign", { description: `"${name}" already exists.` });
      return;
    }

    const campaign = applyLocalBusinessCampaignDefaults(
      { ...newCampaignDraft, name, description, updatedAt: nowIso() },
      `${name} ${description}`,
    );
    commit((current) => ({
      ...current,
      campaigns: [campaign, ...current.campaigns],
      selectedCampaignId: campaign.id,
    }));
    setSelectedSearchRunId(undefined);
    selectedSearchRunIdRef.current = undefined;
    setSelectedOpportunityId(undefined);
    setSearchSourceOverride(undefined);
    setActiveCampaignSection("overview");
    setIsCreatingCampaign(false);
    setIsEditingCampaign(false);
    setLastAppView("search");
    setView("search");
    setNewCampaignName("");
    setNewCampaignDescription("");
    setNewCampaignDraft(createEmptyCampaign(""));
    setNewCampaignStep("brief");
    setNewCampaignError("");
    toast.success("Campaign created", {
      description: `${campaign.name} is ready in the inbox.`,
    });
  }

  async function fillNewCampaignWithAgent(brief: string) {
    const trimmed = brief.trim();
    if (!trimmed || isFillingCampaign) {
      setCampaignAssistantStatus("Tell us what this campaign should find first.");
      return;
    }
    const taskId = startAssistantTask({
      kind: "new_campaign",
      campaignName: newCampaignDraft.name || newCampaignName || "New campaign",
      title: "Filling new campaign",
      detail: "Reading website context if a URL was provided...",
      status: "running",
    });
    setIsFillingCampaign(true);
    updateAssistantTask(taskId, { detail: "Reading website context if a URL was provided..." });
    await waitForBrowserPaint();
    try {
      const websiteContext = await readWebsiteContextFromBrief(trimmed, newCampaignDraft.websiteUrl);
      const lockedSources = [primarySourceForCampaign(newCampaignDraft)];
      const baseCampaign = applyWebsiteContextToCampaign({
        ...newCampaignDraft,
        enabledSearchSources: lockedSources,
        name: newCampaignDraft.name || newCampaignName || trimmed.split(/\s+/).slice(0, 5).join(" "),
        description: newCampaignDraft.description || newCampaignDescription || trimmed,
      }, websiteContext);
      const enrichedBrief = campaignBriefWithWebsiteContext(trimmed, websiteContext);
      updateAssistantTask(taskId, {
        title: `Filling ${baseCampaign.name || "new campaign"}`,
        campaignName: baseCampaign.name || "New campaign",
        detail: `Asking ${providerLabel(state.settings.provider)} to prepare the campaign...`,
      });
      await waitForBrowserPaint();
      const suggestion = filterCampaignSuggestionToSources(
        sanitizeCampaignSuggestion(await activeLLM.suggestCampaign(enrichedBrief, baseCampaign)),
        lockedSources,
      );
      const next = filterCampaignToSources(
        applyLocalBusinessCampaignDefaults(mergeCampaignSuggestion(baseCampaign, suggestion), trimmed),
        lockedSources,
      );
      setNewCampaignDraft(next);
      setNewCampaignName(next.name);
      setNewCampaignDescription(next.description);
      updateAssistantTask(taskId, {
        title: `Filled ${next.name || "new campaign"}`,
        campaignName: next.name || "New campaign",
        detail: `Campaign draft filled${websiteContextStatusSuffix(websiteContext)}. Click to review it.`,
        status: "complete",
      });
      setNewCampaignStep("basics");
      setNewCampaignError("");
      toast.success("Campaign draft filled", {
        description: `${next.name || "New campaign"} was prepared${websiteContextStatusSuffix(websiteContext)}.`,
      });
    } catch (error) {
      const message = providerActionErrorMessage(error, state.settings, "filling the campaign");
      updateAssistantTask(taskId, {
        detail: `Could not fill campaign: ${message}`,
        status: "error",
      });
      toast.error("Campaign fill failed", { description: message });
    } finally {
      setIsFillingCampaign(false);
    }
  }

  async function fillCampaignWithAgent(campaign: Campaign, brief: string) {
    const trimmed = brief.trim();
    if (!trimmed || isFillingCampaign) {
      setCampaignAssistantStatus("Describe what the campaign should find first.");
      return;
    }
    const taskId = startAssistantTask({
      kind: "campaign_fill",
      campaignId: campaign.id,
      campaignName: campaign.name,
      title: `Filling ${campaign.name}`,
      detail: "Reading website context if a URL was provided...",
      status: "running",
    });
    setIsFillingCampaign(true);
    updateAssistantTask(taskId, { detail: "Reading website context if a URL was provided..." });
    await waitForBrowserPaint();
    try {
      const websiteContext = await readWebsiteContextFromBrief(trimmed, campaign.websiteUrl);
      const campaignWithWebsite = applyWebsiteContextToCampaign(campaign, websiteContext);
      const enrichedBrief = campaignBriefWithWebsiteContext(trimmed, websiteContext);
      updateAssistantTask(taskId, { detail: `Asking ${providerLabel(state.settings.provider)} to fill the campaign form...` });
      await waitForBrowserPaint();
      const suggestion = sanitizeCampaignSuggestion(await activeLLM.suggestCampaign(enrichedBrief, campaignWithWebsite));
      const nextCampaign = applyLocalBusinessCampaignDefaults(
        mergeCampaignSuggestion(campaignWithWebsite, suggestion),
        trimmed,
      );
      updateCampaign(nextCampaign);
      updateAssistantTask(taskId, {
        title: `Filled ${nextCampaign.name}`,
        campaignName: nextCampaign.name,
        detail: `Form filled${websiteContextStatusSuffix(websiteContext)}. Click to review it.`,
        status: "complete",
      });
      toast.success("Campaign updated", {
        description: `${campaign.name} was filled${websiteContextStatusSuffix(websiteContext)}.`,
      });
    } catch (error) {
      const message = providerActionErrorMessage(error, state.settings, "filling the campaign");
      updateAssistantTask(taskId, {
        detail: `Could not fill campaign: ${message}`,
        status: "error",
      });
      toast.error("Campaign fill failed", { description: message });
    } finally {
      setIsFillingCampaign(false);
    }
  }

  async function generateMoreSearchSuggestions(campaign?: Campaign) {
    const campaignForSuggestions = campaign || selectedCampaign;
    if (!campaignForSuggestions || generatingSuggestionCampaignId) return;

    const savedSearchPrompts = groupSearchRunsBySavedSearch(
      state.searchRuns.filter((run) => run.campaignId === campaignForSuggestions.id),
    ).map((search) => search.originalPrompt);
    const existingPrompts = [
      ...savedSearchPrompts,
      ...(campaignForSuggestions.searchSuggestions || []).map((suggestion) => suggestion.query),
    ];

    setGeneratingSuggestionCampaignId(campaignForSuggestions.id);
    setSearchSuggestionIssue("");
    await waitForBrowserPaint();
    try {
      const suggestions = sanitizeSearchSuggestions(
        await activeLLM.suggestSearches(campaignForSuggestions, existingPrompts, 8),
        existingPrompts,
      );
      if (!suggestions.length) {
        setSearchSuggestionIssue("No new suggestions came back. Try adding more campaign topics or source targets.");
        toast.warning("No new suggestions", {
          description: "Try adding more campaign topics or source targets.",
        });
        return;
      }
      updateCampaign({
        ...campaignForSuggestions,
        searchSuggestions: mergeSearchSuggestions(campaignForSuggestions.searchSuggestions, suggestions),
        updatedAt: nowIso(),
      });
      toast.success("Search suggestions added", {
        description: `${suggestions.length} suggestion${suggestions.length === 1 ? "" : "s"} added to ${campaignForSuggestions.name}.`,
      });
    } catch (error) {
      const message = providerActionErrorMessage(error, state.settings, "generating suggestions");
      setSearchSuggestionIssue(`Could not generate suggestions: ${message}`);
      toast.error("Suggestions failed", { description: message });
    } finally {
      setGeneratingSuggestionCampaignId(undefined);
    }
  }

  async function findSourceTargetsWithAgent(campaign: Campaign, source: SearchSource, extraContext?: string) {
    if (isFillingCampaign) return;
    const taskId = startAssistantTask({
      kind: "source_targets",
      campaignId: campaign.id,
      campaignName: campaign.name,
      title: `Finding ${sourceLabels[source]} targets`,
      detail: `Finding ${sourceLabels[source]} targets with ${providerLabel(state.settings.provider)}...`,
      status: "running",
    });
    setIsFillingCampaign(true);
    setSourceTargetAssistantSource(source);
    updateAssistantTask(taskId, { detail: `Finding ${sourceLabels[source]} targets with ${providerLabel(state.settings.provider)}...` });
    await waitForBrowserPaint();
    try {
      const brief = sourceTargetSuggestionPrompt(campaign, source, extraContext);
      const suggestion = sanitizeCampaignSuggestion(await activeLLM.suggestCampaign(brief, campaign));
      const suggestedTargets = (suggestion.sourceTargets || []).filter((target) => target.source === source);
      if (!suggestedTargets.length) {
        updateAssistantTask(taskId, {
          detail: `No ${sourceLabels[source]} targets came back. Add a bit more context and try again.`,
          status: "error",
        });
        toast.warning("No targets found", {
          description: `Add more context and try ${sourceLabels[source]} again.`,
        });
        return;
      }
      const nextTargets = mergeSourceTargets(campaign.sourceTargets || [], source, suggestedTargets);
      updateCampaign({
        ...campaign,
        sourceTargets: nextTargets,
        targetCommunities: legacyCommunitiesFromSourceTargets(nextTargets),
      });
      updateAssistantTask(taskId, {
        detail: `Added ${suggestedTargets.length} ${sourceLabels[source]} target${suggestedTargets.length === 1 ? "" : "s"}. Click to review.`,
        status: "complete",
      });
      toast.success("Source targets added", {
        description: `${suggestedTargets.length} ${sourceLabels[source]} target${suggestedTargets.length === 1 ? "" : "s"} added.`,
      });
    } catch (error) {
      const message = providerActionErrorMessage(error, state.settings, "finding targets");
      updateAssistantTask(taskId, {
        detail: `Could not find targets: ${message}`,
        status: "error",
      });
      toast.error("Target search failed", { description: message });
    } finally {
      setIsFillingCampaign(false);
      setSourceTargetAssistantSource(undefined);
    }
  }

  async function regenerateCampaignText(campaign: Campaign, target: CampaignTextRegenerationTarget, instruction?: string) {
    if (isFillingCampaign) return;
    const label = campaignTextFieldLabel(campaign, target);
    const taskId = startAssistantTask({
      kind: "campaign_text",
      campaignId: campaign.id,
      campaignName: campaign.name,
      title: `Regenerating ${label}`,
      detail: `Regenerating ${label} with ${providerLabel(state.settings.provider)}...`,
      status: "running",
    });
    setIsFillingCampaign(true);
    setRegeneratingCampaignTextField(campaignTextRegenerationKey(campaign.id, target));
    updateAssistantTask(taskId, { detail: `Regenerating ${label} with ${providerLabel(state.settings.provider)}...` });
    await waitForBrowserPaint();
    try {
      const prompt = campaignTextRegenerationPromptWithInstruction(campaign, target, instruction);
      const suggestion = sanitizeCampaignSuggestion(await activeLLM.suggestCampaign(prompt, campaign));
      const patch = campaignTextSuggestionPatch(campaign, target, suggestion, nowIso());
      if (!patch) {
        updateAssistantTask(taskId, {
          detail: `No replacement came back for ${label}. Try adding more campaign context and run it again.`,
          status: "error",
        });
        toast.warning("Nothing regenerated", {
          description: `No replacement came back for ${label}.`,
        });
        return;
      }
      const nextCampaign = { ...campaign, ...patch };
      const isExistingCampaign = state.campaigns.some((item) => item.id === campaign.id);
      if (!isExistingCampaign && campaign.id === newCampaignDraft.id) {
        setNewCampaignDraft(nextCampaign);
        if (typeof patch.description === "string") setNewCampaignDescription(patch.description);
      } else {
        updateCampaign(nextCampaign);
      }
      updateAssistantTask(taskId, {
        title: `Regenerated ${label}`,
        detail: `${label} was updated. Click to review.`,
        status: "complete",
      });
      toast.success("Content regenerated", {
        description: `${label} was updated.`,
      });
    } catch (error) {
      const message = providerActionErrorMessage(error, state.settings, `regenerating ${label}`);
      updateAssistantTask(taskId, {
        detail: `Could not regenerate ${label}: ${message}`,
        status: "error",
      });
      toast.error("Regeneration failed", { description: message });
    } finally {
      setIsFillingCampaign(false);
      setRegeneratingCampaignTextField(undefined);
    }
  }

  return {
    updateCampaign,
    deleteCampaign,
    confirmDeleteCampaign,
    startCampaignSearch,
    startEditCampaign,
    startCreateCampaign,
    cancelCreateCampaign,
    submitCreateCampaign,
    fillNewCampaignWithAgent,
    fillCampaignWithAgent,
    regenerateCampaignText,
    openCampaignAssistantTask,
    generateMoreSearchSuggestions,
    findSourceTargetsWithAgent,
  };
}
