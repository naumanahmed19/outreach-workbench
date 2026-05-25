import { draftModeInstruction } from "../data/draftModes";
import { browserProvider, copyTextWithFallback } from "../lib/clipboard";
import {
  hasLink,
  isLikelyDuplicateWording,
  opportunityKey,
} from "../lib/opportunityUtils";
import { draftProviderErrorMessage } from "../lib/providerErrors";
import { providerRunPayload } from "../lib/providerRuntime";
import { findReplyTemplate, replyTemplateInstruction } from "../lib/replyTemplates";
import { draftReplyPrompt, rewriteDraftPrompt } from "../prompts";
import { createId, nowIso } from "../lib/utils";
import type { LLMProvider } from "../providers/interfaces";
import { useWorkbenchAppState, useWorkbenchUiField } from "../store/workbenchStore";
import type { AppState, Campaign, Draft, DraftMode, HistoryItem, Opportunity } from "../types";
import { toast } from "sonner";

function upsertById<T extends { id: string }>(items: T[], next: T) {
  return items.map((item) => (item.id === next.id ? next : item));
}

function addLinkUsageFromDraft(current: AppState, draft: Draft, now: string) {
  return hasLink(draft.draftText)
    ? [
        {
          id: createId("link"),
          campaignId: draft.campaignId,
          url: draft.draftText.match(/https?:\/\/\S+/i)?.[0] || "",
          usedAt: now,
          context: draft.threadTitle,
        },
        ...current.linkUsage,
      ]
    : current.linkUsage;
}

function campaignWithDraftInstruction(campaign: Campaign, instruction?: string): Campaign {
  if (!instruction?.trim()) return campaign;
  return {
    ...campaign,
    tonePreferences: [
      campaign.tonePreferences || "Helpful, concise, and non-promotional.",
      `Selected reply style:\n${instruction.trim()}`,
    ].join("\n\n"),
  };
}

function appendDraftInstruction(baseInstruction?: string, extraInstruction?: string) {
  const base = baseInstruction?.trim();
  const extra = extraInstruction?.trim();
  if (!extra) return base;
  return [base, `Additional instruction:\n${extra}`].filter(Boolean).join("\n\n");
}

export function useDraftActions({ activeLLM }: { activeLLM: LLMProvider }) {
  const [state, setState] = useWorkbenchAppState();
  const [, setDraftingOpportunityCounts] = useWorkbenchUiField("draftingOpportunityCounts");
  const [, setDraftErrors] = useWorkbenchUiField("draftErrors");
  const [selectedOpportunityId, setSelectedOpportunityId] = useWorkbenchUiField("selectedOpportunityId");
  const selectedCampaign =
    state.campaigns.find((campaign) => campaign.id === state.selectedCampaignId) || state.campaigns[0];

  function commit(updater: (current: AppState) => AppState) {
    setState((current) => updater(current));
  }

  function addHistory(item: Omit<HistoryItem, "id" | "createdAt">) {
    commit((current) => ({
      ...current,
      history: [{ ...item, id: createId("hist"), createdAt: nowIso() }, ...current.history],
    }));
  }

  function updateDraftingOpportunity(opportunityId: string, delta: 1 | -1) {
    setDraftingOpportunityCounts((current) => {
      const nextCount = Math.max(0, (current[opportunityId] || 0) + delta);
      if (nextCount > 0) return { ...current, [opportunityId]: nextCount };
      const next = { ...current };
      delete next[opportunityId];
      return next;
    });
  }

  function updateDraftError(opportunityId: string, message?: string) {
    setDraftErrors((current) => {
      if (message) return { ...current, [opportunityId]: message };
      if (!current[opportunityId]) return current;
      const next = { ...current };
      delete next[opportunityId];
      return next;
    });
  }

  async function ensureDraft(opportunity: Opportunity, instruction?: string, options?: { forceFresh?: boolean }) {
    if (!selectedCampaign) return undefined;
    const existing = state.drafts.find((draft) => draft.opportunityId === opportunity.id);
    if (existing?.draftText && !instruction && !options?.forceFresh) {
      const now = nowIso();
      updateDraftError(opportunity.id);
      commit((current) => ({
        ...current,
        opportunities: current.opportunities.map((item) =>
          item.id === opportunity.id && (item.status === "new" || item.status === "reviewed")
            ? { ...item, status: "drafted", updatedAt: now }
            : item,
        ),
      }));
      return existing;
    }

    const snapshot = state.threadSnapshots.find((item) => item.opportunityId === opportunity.id);
    if (!snapshot) {
      updateDraftError(opportunity.id, "No saved thread snapshot is available for this opportunity.");
      return undefined;
    }

    updateDraftError(opportunity.id);
    updateDraftingOpportunity(opportunity.id, 1);
    try {
      const rewriteContext = { campaign: selectedCampaign, thread: snapshot, rules: state.globalRules };
      let text = "";
      if (instruction && existing?.draftText) {
        text = await activeLLM.rewriteDraft(
          existing.draftText,
          instruction,
          rewriteContext,
        );
      } else if (instruction) {
        text = await activeLLM.draftReply(
          snapshot,
          campaignWithDraftInstruction(selectedCampaign, instruction),
          state.globalRules,
        );
      } else if (existing?.draftText && !options?.forceFresh) {
        text = existing.draftText;
      } else {
        text = await activeLLM.draftReply(snapshot, selectedCampaign, state.globalRules);
      }
      if (!instruction && isLikelyDuplicateWording(text, state.history)) {
        text = await activeLLM.rewriteDraft(
          text,
          "Rewrite softer and vary the wording to avoid duplicate phrasing",
          rewriteContext,
        );
      }
      if (!text.trim()) {
        throw new Error("The draft provider returned an empty reply.");
      }
      const now = nowIso();
      const draft: Draft = existing
        ? { ...existing, draftText: text, status: "pending", updatedAt: now }
        : {
            id: createId("draft"),
            campaignId: selectedCampaign.id,
            opportunityId: opportunity.id,
            threadTitle: opportunity.title,
            draftText: text,
            status: "pending",
            createdAt: now,
            updatedAt: now,
          };

      commit((current) => ({
        ...current,
        drafts: existing ? upsertById(current.drafts, draft) : [draft, ...current.drafts],
        opportunities: current.opportunities.map((item) =>
          item.id === opportunity.id ? { ...item, status: "drafted", updatedAt: now } : item,
        ),
      }));
      updateDraftError(opportunity.id);
      return draft;
    } catch (error) {
      updateDraftError(opportunity.id, draftProviderErrorMessage(error, state.settings));
      return undefined;
    } finally {
      updateDraftingOpportunity(opportunity.id, -1);
    }
  }

  async function reviewOpportunity(opportunity: Opportunity) {
    const now = nowIso();
    setSelectedOpportunityId(opportunity.id);
    commit((current) => ({
      ...current,
      opportunities: current.opportunities.map((item) =>
        item.id === opportunity.id ? { ...item, status: "reviewed", updatedAt: now } : item,
      ),
    }));
    addHistory({
      campaignId: opportunity.campaignId,
      opportunityId: opportunity.id,
      threadTitle: opportunity.title,
      url: opportunity.url,
      action: "reviewed",
    });
    await ensureDraft(opportunity);
  }

  async function makeNoLink(opportunity: Opportunity) {
    setSelectedOpportunityId(opportunity.id);
    await ensureDraft(opportunity, "Create a no-link version");
  }

  async function createDraftMode(opportunity: Opportunity, mode: DraftMode, instruction?: string) {
    setSelectedOpportunityId(opportunity.id);
    await ensureDraft(opportunity, appendDraftInstruction(draftModeInstruction(mode), instruction), {
      forceFresh: mode === "helpful" || Boolean(instruction?.trim()),
    });
  }

  async function createDraftTemplate(opportunity: Opportunity, templateId: string, instruction?: string) {
    if (!selectedCampaign) return;
    const template = findReplyTemplate(selectedCampaign, templateId);
    if (!template) {
      updateDraftError(opportunity.id, "This campaign reply template is no longer available.");
      return;
    }
    setSelectedOpportunityId(opportunity.id);
    await ensureDraft(opportunity, appendDraftInstruction(replyTemplateInstruction(template), instruction), { forceFresh: true });
  }

  function skipOpportunity(opportunity: Opportunity) {
    const now = nowIso();
    commit((current) => ({
      ...current,
      opportunities: current.opportunities.map((item) =>
        item.id === opportunity.id ? { ...item, status: "skipped", updatedAt: now } : item,
      ),
    }));
    addHistory({
      campaignId: opportunity.campaignId,
      opportunityId: opportunity.id,
      threadTitle: opportunity.title,
      url: opportunity.url,
      action: "skipped",
    });
  }

  function archiveOpportunity(opportunity: Opportunity) {
    const now = nowIso();
    commit((current) => ({
      ...current,
      opportunities: current.opportunities.map((item) =>
        item.id === opportunity.id ? { ...item, status: "archived", updatedAt: now } : item,
      ),
    }));
    addHistory({
      campaignId: opportunity.campaignId,
      opportunityId: opportunity.id,
      threadTitle: opportunity.title,
      url: opportunity.url,
      action: "archived",
    });
    if (selectedOpportunityId === opportunity.id) setSelectedOpportunityId(undefined);
  }

  async function draftOpportunities(
    opportunities: Opportunity[],
    options?: {
      minFitScore?: number;
    },
  ) {
    const candidates = opportunities
      .filter((opportunity) => opportunity.status !== "archived")
      .filter((opportunity) => options?.minFitScore === undefined || opportunity.fitScore > options.minFitScore);

    if (!candidates.length) {
      toast.info("No matching opportunities", {
        description:
          options?.minFitScore === undefined
            ? "There are no visible results to draft."
            : `No visible results have a fit score greater than ${options.minFitScore}.`,
      });
      return;
    }

    toast.info("Drafting replies", {
      description:
        options?.minFitScore === undefined
          ? `${candidates.length} visible result${candidates.length === 1 ? "" : "s"} queued.`
          : `${candidates.length} visible result${
              candidates.length === 1 ? "" : "s"
            } with score greater than ${options.minFitScore} queued.`,
    });

    let draftedCount = 0;
    for (const opportunity of candidates) {
      const draft = await ensureDraft(opportunity);
      if (draft) draftedCount += 1;
    }

    const failedCount = candidates.length - draftedCount;
    const notify = failedCount ? toast.warning : toast.success;
    notify("Bulk draft complete", {
      description: failedCount
        ? `${draftedCount} ready, ${failedCount} need attention.`
        : `${draftedCount} draft${draftedCount === 1 ? "" : "s"} ready.`,
    });
  }

  function deleteArchivedCampaignOpportunities(campaignId: string) {
    const archivedOpportunities = state.opportunities.filter(
      (opportunity) => opportunity.campaignId === campaignId && opportunity.status === "archived",
    );
    if (!archivedOpportunities.length) return;

    const deletedOpportunityIds = new Set(archivedOpportunities.map((opportunity) => opportunity.id));
    const deletedOpportunityKeys = new Set(archivedOpportunities.map((opportunity) => opportunityKey(opportunity)));
    const deletedRunCounts = new Map<string, number>();
    for (const opportunity of archivedOpportunities) {
      deletedRunCounts.set(opportunity.searchRunId, (deletedRunCounts.get(opportunity.searchRunId) || 0) + 1);
    }

    commit((current) => ({
      ...current,
      searchRuns: current.searchRuns.map((run) => {
        if (run.campaignId !== campaignId) return run;
        const removedFromRun = deletedRunCounts.get(run.id) || 0;
        const matchedOpportunityKeys = run.matchedOpportunityKeys?.filter((key) => !deletedOpportunityKeys.has(key));
        if (!removedFromRun && matchedOpportunityKeys === run.matchedOpportunityKeys) return run;
        return {
          ...run,
          matchedOpportunityKeys,
          resultCount: Math.max(0, run.resultCount - removedFromRun),
        };
      }),
      opportunities: current.opportunities.filter((opportunity) => !deletedOpportunityIds.has(opportunity.id)),
      localLeadProfiles: current.localLeadProfiles.filter((profile) => !deletedOpportunityIds.has(profile.opportunityId)),
      threadSnapshots: current.threadSnapshots.filter((snapshot) => !deletedOpportunityIds.has(snapshot.opportunityId)),
      drafts: current.drafts.filter((draft) => !deletedOpportunityIds.has(draft.opportunityId)),
      history: current.history.filter(
        (item) => !item.opportunityId || !deletedOpportunityIds.has(item.opportunityId),
      ),
    }));

    setDraftingOpportunityCounts((current) => {
      const next = { ...current };
      for (const opportunityId of deletedOpportunityIds) delete next[opportunityId];
      return next;
    });
    setDraftErrors((current) => {
      const next = { ...current };
      for (const opportunityId of deletedOpportunityIds) delete next[opportunityId];
      return next;
    });
    if (selectedOpportunityId && deletedOpportunityIds.has(selectedOpportunityId)) {
      setSelectedOpportunityId(undefined);
    }
    toast.success("Archived items removed", {
      description: `${archivedOpportunities.length} archived result${
        archivedOpportunities.length === 1 ? "" : "s"
      } removed from this campaign.`,
    });
  }

  async function openThread(opportunity: Opportunity) {
    const draft = state.drafts.find(
      (item) => item.opportunityId === opportunity.id && item.draftText.trim(),
    );
    if (draft) {
      await browserProvider.copyDraftToClipboard(draft.draftText);
    }
    await browserProvider.openUrl(opportunity.url);
    const now = nowIso();
    commit((current) => ({
      ...current,
      drafts: draft
        ? current.drafts.map((item) =>
            item.id === draft.id ? { ...item, status: "copied", updatedAt: now } : item,
          )
        : current.drafts,
      opportunities: current.opportunities.map((item) =>
        item.id === opportunity.id ? { ...item, status: "opened", updatedAt: now } : item,
      ),
      linkUsage: draft ? addLinkUsageFromDraft(current, draft, now) : current.linkUsage,
    }));
    if (draft) {
      addHistory({
        campaignId: draft.campaignId,
        opportunityId: draft.opportunityId,
        threadTitle: draft.threadTitle,
        url: opportunity.url,
        action: "copied",
        wording: draft.draftText,
      });
    }
    addHistory({
      campaignId: opportunity.campaignId,
      opportunityId: opportunity.id,
      threadTitle: opportunity.title,
      url: opportunity.url,
      action: "opened",
    });
  }

  async function copyDraft(draft: Draft) {
    await browserProvider.copyDraftToClipboard(draft.draftText);
    const now = nowIso();
    commit((current) => ({
      ...current,
      drafts: current.drafts.map((item) =>
        item.id === draft.id ? { ...item, status: "copied", updatedAt: now } : item,
      ),
      opportunities: current.opportunities.map((item) =>
        item.id === draft.opportunityId ? { ...item, status: "copied", updatedAt: now } : item,
      ),
      linkUsage: addLinkUsageFromDraft(current, draft, now),
    }));
    addHistory({
      campaignId: draft.campaignId,
      opportunityId: draft.opportunityId,
      threadTitle: draft.threadTitle,
      action: "copied",
      wording: draft.draftText,
    });
  }

  async function copyThreadUrl(opportunity: Opportunity) {
    await browserProvider.copyDraftToClipboard(opportunity.url);
    const now = nowIso();
    commit((current) => ({
      ...current,
      opportunities: current.opportunities.map((item) =>
        item.id === opportunity.id ? { ...item, status: "copied", updatedAt: now } : item,
      ),
    }));
    addHistory({
      campaignId: opportunity.campaignId,
      opportunityId: opportunity.id,
      threadTitle: opportunity.title,
      url: opportunity.url,
      action: "copied",
      wording: opportunity.url,
    });
  }

  async function copyDraftPayload(opportunity: Opportunity, mode: DraftMode, templateId?: string) {
    if (!selectedCampaign) return;
    const snapshot = state.threadSnapshots.find((item) => item.opportunityId === opportunity.id);
    if (!snapshot) return;

    const template = templateId ? findReplyTemplate(selectedCampaign, templateId) : undefined;
    const instruction = template ? replyTemplateInstruction(template) : draftModeInstruction(mode);
    const includeToolGuard = state.settings.provider === "opencode";
    const existingDraft = state.drafts.find((item) => item.opportunityId === opportunity.id);
    const prompt =
      instruction && existingDraft?.draftText
        ? rewriteDraftPrompt(
            existingDraft.draftText,
            instruction,
            { campaign: selectedCampaign, thread: snapshot, rules: state.globalRules },
            { includeToolGuard },
          )
        : draftReplyPrompt(
            snapshot,
            campaignWithDraftInstruction(selectedCampaign, instruction),
            state.globalRules,
            { includeToolGuard },
          );

    await copyTextWithFallback(JSON.stringify(providerRunPayload(state.settings, prompt), null, 2));
  }

  async function prepareManualReply(opportunity: Opportunity) {
    const draft = state.drafts.find((item) => item.opportunityId === opportunity.id) || (await ensureDraft(opportunity));
    if (!draft) return;

    const now = nowIso();
    await browserProvider.copyDraftToClipboard(draft.draftText);
    await browserProvider.openUrl(opportunity.url);

    commit((current) => ({
      ...current,
      drafts: current.drafts.map((item) =>
        item.id === draft.id ? { ...item, status: "copied", updatedAt: now } : item,
      ),
      opportunities: current.opportunities.map((item) =>
        item.id === opportunity.id ? { ...item, status: "opened", updatedAt: now } : item,
      ),
      linkUsage: addLinkUsageFromDraft(current, draft, now),
    }));

    addHistory({
      campaignId: draft.campaignId,
      opportunityId: draft.opportunityId,
      threadTitle: draft.threadTitle,
      url: opportunity.url,
      action: "copied",
      wording: draft.draftText,
    });
    addHistory({
      campaignId: draft.campaignId,
      opportunityId: draft.opportunityId,
      threadTitle: draft.threadTitle,
      url: opportunity.url,
      action: "opened",
    });
  }

  function approveDraft(draft: Draft) {
    const now = nowIso();
    commit((current) => ({
      ...current,
      drafts: current.drafts.map((item) =>
        item.id === draft.id ? { ...item, status: "approved", updatedAt: now } : item,
      ),
      opportunities: current.opportunities.map((item) =>
        item.id === draft.opportunityId ? { ...item, status: "approved", updatedAt: now } : item,
      ),
    }));
    addHistory({
      campaignId: draft.campaignId,
      opportunityId: draft.opportunityId,
      threadTitle: draft.threadTitle,
      action: "approved",
      wording: draft.draftText,
    });
  }

  function updateDraftText(draft: Draft, draftText: string) {
    const now = nowIso();
    commit((current) => ({
      ...current,
      drafts: current.drafts.map((item) =>
        item.id === draft.id ? { ...item, draftText, status: "pending", updatedAt: now } : item,
      ),
    }));
  }

  function markManualPosted(draft: Draft) {
    const now = nowIso();
    commit((current) => ({
      ...current,
      drafts: current.drafts.map((item) =>
        item.id === draft.id ? { ...item, status: "approved", updatedAt: now } : item,
      ),
      opportunities: current.opportunities.map((item) =>
        item.id === draft.opportunityId ? { ...item, status: "manual_posted", updatedAt: now } : item,
      ),
      linkUsage: addLinkUsageFromDraft(current, draft, now),
    }));
    addHistory({
      campaignId: draft.campaignId,
      opportunityId: draft.opportunityId,
      threadTitle: draft.threadTitle,
      action: "manual_posted",
      wording: draft.draftText,
    });
  }

  return {
    reviewOpportunity,
    makeNoLink,
    createDraftMode,
    createDraftTemplate,
    draftOpportunities,
    skipOpportunity,
    archiveOpportunity,
    deleteArchivedCampaignOpportunities,
    openThread,
    copyDraft,
    copyThreadUrl,
    copyDraftPayload,
    prepareManualReply,
    approveDraft,
    updateDraftText,
    markManualPosted,
  };
}
