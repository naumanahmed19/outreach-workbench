import type { LLMProvider } from "./interfaces";
import type { AppSettings, Campaign, GlobalRule, OpportunityScore, OpportunityScoreContext, SearchResult, ThreadSnapshot } from "../types";
import { sanitizeCampaignSuggestion } from "../lib/campaignSuggestions";
import { debugLog, debugWarn } from "../lib/debug";
import { normalizeOpportunityScore } from "../lib/opportunityScoring";
import { sanitizeSearchSuggestions } from "../lib/searchSuggestions";
import {
  campaignSuggestionPrompt,
  draftReplyPrompt,
  enhancePromptPrompt,
  generateSearchQueriesPrompt,
  rewriteDraftPrompt,
  scoreOpportunityPrompt,
  searchSuggestionPrompt,
  summarizeOpportunityPrompt,
  type RewriteDraftContext,
} from "../prompts";

const openCodeDefaultTimeoutMs = 180000;
const openCodeMinimumTimeoutMs = 120000;

function stripFence(text: string) {
  return text.replace(/^```(?:json)?/i, "").replace(/```$/i, "").trim();
}

function parseObject<T>(text: string): T {
  const cleaned = stripFence(text);
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start >= 0 && end > start) return JSON.parse(cleaned.slice(start, end + 1)) as T;
  return JSON.parse(cleaned) as T;
}

function parseArray(text: string): string[] {
  const cleaned = stripFence(text);
  const start = cleaned.indexOf("[");
  const end = cleaned.lastIndexOf("]");
  if (start >= 0 && end > start) return JSON.parse(cleaned.slice(start, end + 1)) as string[];
  return cleaned
    .split(/\n/)
    .map((line) => line.replace(/^[-*\d.\s"]+|["\s]+$/g, "").trim())
    .filter(Boolean)
    .slice(0, 6);
}

function openCodeModel(settings: AppSettings) {
  const model = settings.llmModel.trim();
  return model && model.includes("/") ? model : undefined;
}

async function runOpenCodePrompt(prompt: string, model: string | null, timeoutMs: number) {
  if (window.__TAURI_INTERNALS__) {
    const { invoke } = await import("@tauri-apps/api/core");
    return invoke<string>("run_opencode_prompt", { prompt, model, timeoutMs });
  }

  if (import.meta.env.DEV) {
    const response = await fetch("/__outreach_opencode_prompt", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt, model, timeoutMs }),
    });
    const json = (await response.json().catch(() => ({}))) as { output?: string; error?: string };
    if (!response.ok || !json.output?.trim()) {
      throw new Error(json.error || "OpenCode returned an empty response.");
    }
    return json.output;
  }

  throw new Error("OpenCode provider requires the Tauri desktop app.");
}

export class OpenCodeProvider implements LLMProvider {
  id = "opencode-cli";

  constructor(private settings: AppSettings) {}

  private async run(prompt: string, operation: string) {
    const model = openCodeModel(this.settings) || null;
    const timeoutMs = Math.max(this.settings.requestTimeoutMs || openCodeDefaultTimeoutMs, openCodeMinimumTimeoutMs);
    debugLog(`OpenCode ${operation} request`, {
      model: model || "default",
      promptChars: prompt.length,
      timeoutMs,
    });

    try {
      const output = await runOpenCodePrompt(prompt, model, timeoutMs);
      debugLog(`OpenCode ${operation} raw output`, output);
      return output;
    } catch (error) {
      debugWarn(`OpenCode ${operation} failed`, error instanceof Error ? error.message : error);
      throw error;
    }
  }

  async suggestCampaign(input: string, campaign?: Campaign) {
    const output = await this.run(
      campaignSuggestionPrompt(input, campaign, { includeToolGuard: true, includeJsonReminder: true }),
      "suggestCampaign",
    );
    const parsed = sanitizeCampaignSuggestion(parseObject(output));
    debugLog("OpenCode suggestCampaign parsed", parsed);
    return parsed;
  }

  async suggestSearches(campaign: Campaign, existingPrompts: string[] = [], count = 8) {
    const output = await this.run(
      searchSuggestionPrompt(campaign, existingPrompts, count, { includeToolGuard: true, includeJsonReminder: true }),
      "suggestSearches",
    );
    const parsed = sanitizeSearchSuggestions(parseArray(output), existingPrompts);
    debugLog("OpenCode suggestSearches parsed", parsed);
    return parsed;
  }

  async enhancePrompt(input: string, campaign: Campaign): Promise<string> {
    return this.run(
      enhancePromptPrompt(input, campaign, { includeToolGuard: true }),
      "enhancePrompt",
    );
  }

  async generateSearchQueries(input: string, campaign: Campaign): Promise<string[]> {
    const output = await this.run(
      generateSearchQueriesPrompt(input, campaign, { includeToolGuard: true }),
      "generateSearchQueries",
    );
    const parsed = parseArray(output).slice(0, 6);
    debugLog("OpenCode generateSearchQueries parsed", parsed);
    return parsed;
  }

  async scoreOpportunity(
    opportunity: SearchResult,
    campaign: Campaign,
    globalRules: GlobalRule[],
    context?: OpportunityScoreContext,
  ): Promise<OpportunityScore> {
    const output = await this.run(
      scoreOpportunityPrompt(opportunity, campaign, globalRules, context, { includeToolGuard: true }),
      "scoreOpportunity",
    );
    const parsed = parseObject<Partial<OpportunityScore>>(output);
    debugLog("OpenCode scoreOpportunity parsed", parsed);
    return normalizeOpportunityScore(parsed, opportunity);
  }

  async summarizeOpportunity(
    opportunity: SearchResult,
    campaign: Campaign,
    context?: OpportunityScoreContext,
  ): Promise<string> {
    return this.run(
      summarizeOpportunityPrompt(opportunity, campaign, context, { includeToolGuard: true }),
      "summarizeOpportunity",
    );
  }

  async draftReply(thread: ThreadSnapshot, campaign: Campaign, rules: GlobalRule[]): Promise<string> {
    return this.run(draftReplyPrompt(thread, campaign, rules, { includeToolGuard: true }), "draftReply");
  }

  async rewriteDraft(draft: string, instruction: string, context?: RewriteDraftContext): Promise<string> {
    return this.run(rewriteDraftPrompt(draft, instruction, context, { includeToolGuard: true }), "rewriteDraft");
  }
}
