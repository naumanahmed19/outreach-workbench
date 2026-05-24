import type { Campaign, GlobalRule } from "../types";
import { campaignTypePromptContext } from "../data/campaignTypes";
import { promptRulesPayload } from "../lib/promptPayloads";

export interface PromptBuildOptions {
  includeJsonReminder?: boolean;
  includeToolGuard?: boolean;
}

export const llmSystemPrompts = {
  suggestCampaign: "You fill structured campaign setup forms for one user's local outreach research app. Return strict JSON only.",
  suggestSearches: "You generate saved-search suggestions for one user's local outreach research app. Return strict JSON only.",
  enhancePrompt: "You improve outreach research prompts. Return one concise enhanced search intent, no markdown.",
  generateSearchQueries: "You generate web search queries. Return only a JSON array of 4 to 6 strings.",
  scoreOpportunity: "You score outreach opportunities for a single human user. Return strict JSON only.",
  summarizeOpportunity: "You summarize discussion opportunities for a single human user. Return summary text only.",
  draftReply: "You draft helpful, non-promotional discussion replies. Never auto-submit. Return reply text only.",
  rewriteDraft: "You rewrite outreach drafts for manual posting. Return reply text only.",
};

export function promptSuffix(options: PromptBuildOptions = {}) {
  return [
    options.includeToolGuard ? "Do not call tools, edit files, or browse." : "",
    options.includeJsonReminder ? "Return JSON only." : "",
  ]
    .filter(Boolean)
    .join("\n");
}

export function campaignTypeContextLine(campaign: Campaign) {
  return `Campaign type: ${campaignTypePromptContext(campaign.type)}`;
}

export function enabledRulesJson(rules: GlobalRule[] = []) {
  return JSON.stringify(promptRulesPayload(rules), null, 2);
}

export function appendPromptSuffix(prompt: string, options: PromptBuildOptions = {}) {
  const suffix = promptSuffix(options);
  return suffix ? `${prompt.trim()}\n\n${suffix}` : prompt.trim();
}
