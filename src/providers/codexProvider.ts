import type { LLMProvider } from "./interfaces";
import type { AppSettings, Campaign, GlobalRule, Opportunity, SearchResult, ThreadSnapshot } from "../types";
import { campaignSuggestionPrompt, sanitizeCampaignSuggestion } from "../lib/campaignSuggestions";
import { debugLog, debugWarn } from "../lib/debug";
import { draftReplyPrompt, rewriteDraftPrompt, type RewriteDraftContext } from "../lib/replyPrompt";
import { sanitizeSearchSuggestions, searchSuggestionPrompt } from "../lib/searchSuggestions";
import { searchSourceContext } from "../lib/searchSourceContext";
import { sourceTargetContext } from "../lib/sourceTargets";
import { compactText } from "../lib/utils";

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
    if (!window.__TAURI_INTERNALS__) {
      throw new Error("Codex provider requires the Tauri desktop app. The Vite browser preview cannot run local CLI processes.");
    }
    const { invoke } = await import("@tauri-apps/api/core");
    const model = codexModel(this.settings) || null;
    const timeoutMs = Math.max(this.settings.requestTimeoutMs || codexDefaultTimeoutMs, codexMinimumTimeoutMs);
    debugLog(`Codex ${operation} request`, {
      model: model || "default",
      promptChars: prompt.length,
      timeoutMs,
    });

    try {
      const output = await invoke<string>("run_codex_prompt", {
        prompt,
        model,
        timeoutMs,
      });
      debugLog(`Codex ${operation} raw output`, output);
      return output;
    } catch (error) {
      debugWarn(`Codex ${operation} failed`, error instanceof Error ? error.message : error);
      throw error;
    }
  }

  async suggestCampaign(input: string, campaign?: Campaign) {
    const output = await this.run(
      `${campaignSuggestionPrompt(input, campaign)}

Return JSON only.`,
      "suggestCampaign",
    );
    const parsed = sanitizeCampaignSuggestion(parseObject(output));
    debugLog("Codex suggestCampaign parsed", parsed);
    return parsed;
  }

  async suggestSearches(campaign: Campaign, existingPrompts: string[] = [], count = 8) {
    const output = await this.run(
      `${searchSuggestionPrompt(campaign, existingPrompts, count)}

Return JSON only.`,
      "suggestSearches",
    );
    const parsed = sanitizeSearchSuggestions(parseArray(output), existingPrompts);
    debugLog("Codex suggestSearches parsed", parsed);
    return parsed;
  }

  async enhancePrompt(input: string, campaign: Campaign): Promise<string> {
    const output = await this.run(`You improve outreach research prompts.

Return one concise enhanced discussion-search intent only. No markdown.

User prompt: ${input}

Search source context:
${searchSourceContext(campaign)}

Campaign:
${JSON.stringify(campaign, null, 2)}`, "enhancePrompt");
    debugLog("Codex enhancePrompt final", output);
    return output;
  }

  async generateSearchQueries(input: string, campaign: Campaign): Promise<string[]> {
    const output = await this.run(`Generate 4 to 6 plain search phrases for finding useful online discussion threads.

Return only a JSON array of strings.

Do not use Google-only operators such as site:, inurl:, intitle:, OR, or quoted exact-match syntax.
Do not include full URLs.
Use natural discussion-search phrases that can be sent directly to Reddit, Hacker News, or Stack Overflow search APIs.
Include location, audience, and problem words when useful.

Prompt: ${input}
Search source context:
${searchSourceContext(campaign)}
Campaign topics: ${campaign.targetTopics.join(", ")}
Source targets:
${sourceTargetContext(campaign) || campaign.targetCommunities.join(", ")}`, "generateSearchQueries");
    const parsed = parseArray(output).slice(0, 6);
    debugLog("Codex generateSearchQueries parsed", parsed);
    return parsed;
  }

  async scoreOpportunity(
    opportunity: SearchResult,
    campaign: Campaign,
    globalRules: GlobalRule[],
  ): Promise<Pick<Opportunity, "summary" | "matchReason" | "fitScore" | "riskScore" | "riskLabel" | "suggestedAction">> {
    const output = await this.run(`Score this outreach opportunity for one human user's manual workflow.

Return strict JSON only with:
summary string, matchReason string, fitScore number 0-100, riskScore number 0-100, riskLabel low|medium|high, suggestedAction string.

Never suggest auto-posting or mass commenting.

Campaign:
${JSON.stringify(campaign, null, 2)}

Enabled global rules:
${JSON.stringify(globalRules.filter((rule) => rule.enabled), null, 2)}

Thread:
${JSON.stringify(opportunity, null, 2)}`, "scoreOpportunity");
    const parsed = parseObject<Partial<Opportunity>>(output);
    debugLog("Codex scoreOpportunity parsed", parsed);
    const riskScore = Number(parsed.riskScore ?? 50);
    const riskLabel =
      parsed.riskLabel === "low" || parsed.riskLabel === "medium" || parsed.riskLabel === "high"
        ? parsed.riskLabel
        : riskScore >= 55
          ? "high"
          : riskScore >= 28
            ? "medium"
            : "low";

    return {
      summary: compactText(String(parsed.summary || opportunity.content), 240),
      matchReason: String(parsed.matchReason || "Relevant discussion that needs manual review."),
      fitScore: Math.max(0, Math.min(100, Number(parsed.fitScore ?? 50))),
      riskScore: Math.max(0, Math.min(100, riskScore)),
      riskLabel,
      suggestedAction: String(parsed.suggestedAction || "Review manually and reply only if useful."),
    };
  }

  async draftReply(thread: ThreadSnapshot, campaign: Campaign, rules: GlobalRule[]): Promise<string> {
    const output = await this.run(draftReplyPrompt(thread, campaign, rules), "draftReply");
    debugLog("Codex draftReply final", output);
    return output;
  }

  async rewriteDraft(draft: string, instruction: string, context?: RewriteDraftContext): Promise<string> {
    const output = await this.run(rewriteDraftPrompt(draft, instruction, context), "rewriteDraft");
    debugLog("Codex rewriteDraft final", output);
    return output;
  }
}
