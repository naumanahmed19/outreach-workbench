import { draftModeInstruction } from "../data/draftModes";
import { browserProvider, copyTextWithFallback } from "../lib/clipboard";
import {
  hasLink,
  isLikelyDuplicateWording,
} from "../lib/opportunityUtils";
import { draftProviderErrorMessage } from "../lib/providerErrors";
import { providerRunPayload } from "../lib/providerRuntime";
import { draftReplyPrompt, rewriteDraftPrompt } from "../prompts";
import { createId, nowIso } from "../lib/utils";
import type { LLMProvider } from "../providers/interfaces";
import { useWorkbenchAppState, useWorkbenchUiField } from "../store/workbenchStore";
import type { AppState, Draft, DraftMode, HistoryItem, Opportunity } from "../types";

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
      if (instruction) {
        text = await activeLLM.rewriteDraft(
          existing?.draftText || (await activeLLM.draftReply(snapshot, selectedCampaign, state.globalRules)),
          instruction,
          rewriteContext,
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

  async function createDraftMode(opportunity: Opportunity, mode: DraftMode) {
    setSelectedOpportunityId(opportunity.id);
    await ensureDraft(opportunity, draftModeInstruction(mode), { forceFresh: mode === "helpful" });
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

  async function openThread(opportunity: Opportunity) {
    const copyOnly = state.settings.browserBehavior === "copy_only";
    if (copyOnly) {
      await browserProvider.copyDraftToClipboard(opportunity.url);
    } else {
      await browserProvider.openUrl(opportunity.url);
    }
    const now = nowIso();
    commit((current) => ({
      ...current,
      opportunities: current.opportunities.map((item) =>
        item.id === opportunity.id ? { ...item, status: copyOnly ? "copied" : "opened", updatedAt: now } : item,
      ),
    }));
    addHistory({
      campaignId: opportunity.campaignId,
      opportunityId: opportunity.id,
      threadTitle: opportunity.title,
      url: opportunity.url,
      action: copyOnly ? "copied" : "opened",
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

  async function copyDraftPayload(opportunity: Opportunity, mode: DraftMode) {
    if (!selectedCampaign) return;
    const snapshot = state.threadSnapshots.find((item) => item.opportunityId === opportunity.id);
    if (!snapshot) return;

    const instruction = draftModeInstruction(mode);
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
        : draftReplyPrompt(snapshot, selectedCampaign, state.globalRules, { includeToolGuard });

    await copyTextWithFallback(JSON.stringify(providerRunPayload(state.settings, prompt), null, 2));
  }

  async function prepareManualReply(opportunity: Opportunity) {
    const draft = state.drafts.find((item) => item.opportunityId === opportunity.id) || (await ensureDraft(opportunity));
    if (!draft) return;

    const now = nowIso();
    await browserProvider.copyDraftToClipboard(draft.draftText);
    if (state.settings.browserBehavior === "system") {
      await browserProvider.openUrl(opportunity.url);
    }

    commit((current) => ({
      ...current,
      drafts: current.drafts.map((item) =>
        item.id === draft.id ? { ...item, status: "copied", updatedAt: now } : item,
      ),
      opportunities: current.opportunities.map((item) =>
        item.id === opportunity.id
          ? { ...item, status: state.settings.browserBehavior === "system" ? "opened" : "copied", updatedAt: now }
          : item,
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
    if (state.settings.browserBehavior === "system") {
      addHistory({
        campaignId: draft.campaignId,
        opportunityId: draft.opportunityId,
        threadTitle: draft.threadTitle,
        url: opportunity.url,
        action: "opened",
      });
    }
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
    skipOpportunity,
    archiveOpportunity,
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
