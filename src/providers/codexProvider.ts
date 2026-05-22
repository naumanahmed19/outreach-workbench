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

const codexDefaultTimeoutMs = 180000;
const codexMinimumTimeoutMs = 120000;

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

function codexModel(settings: AppSettings) {
  const model = settings.llmModel.trim();
  if (!model || model.includes(":") || model === "local-model") return undefined;
  return model;
}

export class CodexProvider implements LLMProvider {
  id = "codex-cli";

  constructor(private settings: AppSettings) {}

  private async run(prompt: string, operation: string) {
    const model = codexModel(this.settings) || null;
    const timeoutMs = Math.max(this.settings.requestTimeoutMs || codexDefaultTimeoutMs, codexMinimumTimeoutMs);
    debugLog(`Codex ${operation} request`, {
      model: model || "default",
      promptChars: prompt.length,
      timeoutMs,
    });

    try {
      let output: string;
      if (window.__TAURI_INTERNALS__) {
        const { invoke } = await import("@tauri-apps/api/core");
        output = await invoke<string>("run_codex_prompt", {
          prompt,
          model,
          timeoutMs,
        });
      } else if (import.meta.env.DEV) {
        const response = await fetch("/__outreach_codex_prompt", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prompt, model, timeoutMs }),
        });
        if (response.status === 404) {
          throw new Error("Codex browser prompt proxy is not running. Restart the dev server so Vite loads the new Codex proxy.");
        }
        const json = (await response.json().catch(() => ({}))) as { output?: string; error?: string };
        if (!response.ok || !json.output?.trim()) {
          throw new Error(json.error || "Codex returned an empty response.");
        }
        output = json.output;
      } else {
        throw new Error("Codex provider requires the Tauri desktop app.");
      }
      debugLog(`Codex ${operation} raw output`, output);
      return output;
    } catch (error) {
      debugWarn(`Codex ${operation} failed`, error instanceof Error ? error.message : error);
      throw error;
    }
  }

  async suggestCampaign(input: string, campaign?: Campaign) {
    const output = await this.run(
      campaignSuggestionPrompt(input, campaign, { includeToolGuard: true, includeJsonReminder: true }),
      "suggestCampaign",
    );
    const parsed = sanitizeCampaignSuggestion(parseObject(output));
    debugLog("Codex suggestCampaign parsed", parsed);
    return parsed;
  }

  async suggestSearches(campaign: Campaign, existingPrompts: string[] = [], count = 8) {
    const output = await this.run(
      searchSuggestionPrompt(campaign, existingPrompts, count, { includeToolGuard: true, includeJsonReminder: true }),
      "suggestSearches",
    );
    const parsed = sanitizeSearchSuggestions(parseArray(output), existingPrompts);
    debugLog("Codex suggestSearches parsed", parsed);
    return parsed;
  }

  async enhancePrompt(input: string, campaign: Campaign): Promise<string> {
    const output = await this.run(enhancePromptPrompt(input, campaign, { includeToolGuard: true }), "enhancePrompt");
    debugLog("Codex enhancePrompt final", output);
    return output;
  }

  async generateSearchQueries(input: string, campaign: Campaign): Promise<string[]> {
    const output = await this.run(generateSearchQueriesPrompt(input, campaign, { includeToolGuard: true }), "generateSearchQueries");
    const parsed = parseArray(output).slice(0, 6);
    debugLog("Codex generateSearchQueries parsed", parsed);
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
    debugLog("Codex scoreOpportunity parsed", parsed);
    return normalizeOpportunityScore(parsed, opportunity);
  }

  async summarizeOpportunity(
    opportunity: SearchResult,
    campaign: Campaign,
    context?: OpportunityScoreContext,
  ): Promise<string> {
    const output = await this.run(
      summarizeOpportunityPrompt(opportunity, campaign, context, { includeToolGuard: true }),
      "summarizeOpportunity",
    );
    return output.trim();
  }

  async draftReply(thread: ThreadSnapshot, campaign: Campaign, rules: GlobalRule[]): Promise<string> {
    const output = await this.run(draftReplyPrompt(thread, campaign, rules, { includeToolGuard: true }), "draftReply");
    debugLog("Codex draftReply final", output);
    return output;
  }

  async rewriteDraft(draft: string, instruction: string, context?: RewriteDraftContext): Promise<string> {
    const output = await this.run(rewriteDraftPrompt(draft, instruction, context, { includeToolGuard: true }), "rewriteDraft");
    debugLog("Codex rewriteDraft final", output);
    return output;
  }
}
