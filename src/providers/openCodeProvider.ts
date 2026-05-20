import type { LLMProvider } from "./interfaces";
import type { AppSettings, Campaign, GlobalRule, Opportunity, SearchResult, ThreadSnapshot } from "../types";
import { campaignSuggestionPrompt, sanitizeCampaignSuggestion } from "../lib/campaignSuggestions";
import { debugLog, debugWarn } from "../lib/debug";
import { draftReplyPrompt, rewriteDraftPrompt, type RewriteDraftContext } from "../lib/replyPrompt";
import { sanitizeSearchSuggestions, searchSuggestionPrompt } from "../lib/searchSuggestions";
import { searchSourceContext } from "../lib/searchSourceContext";
import { sourceTargetContext } from "../lib/sourceTargets";
import { compactText } from "../lib/utils";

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
      `${campaignSuggestionPrompt(input, campaign)}

Do not call tools, edit files, or browse. Return JSON only.`,
      "suggestCampaign",
    );
    const parsed = sanitizeCampaignSuggestion(parseObject(output));
    debugLog("OpenCode suggestCampaign parsed", parsed);
    return parsed;
  }

  async suggestSearches(campaign: Campaign, existingPrompts: string[] = [], count = 8) {
    const output = await this.run(
      `${searchSuggestionPrompt(campaign, existingPrompts, count)}

Do not call tools, edit files, or browse. Return JSON only.`,
      "suggestSearches",
    );
    const parsed = sanitizeSearchSuggestions(parseArray(output), existingPrompts);
    debugLog("OpenCode suggestSearches parsed", parsed);
    return parsed;
  }

  async enhancePrompt(input: string, campaign: Campaign): Promise<string> {
    return this.run(
      `You improve outreach research prompts.

Return one concise enhanced discussion-search intent only. No markdown.
Do not call tools, edit files, or browse. Just answer from the provided context.

User prompt: ${input}

Search source context:
${searchSourceContext(campaign)}

Campaign:
${JSON.stringify(campaign, null, 2)}`,
      "enhancePrompt",
    );
  }

  async generateSearchQueries(input: string, campaign: Campaign): Promise<string[]> {
    const output = await this.run(
      `Generate 4 to 6 plain search phrases for finding useful online discussion threads.

Return only a JSON array of strings.
Do not call tools, edit files, or browse.
Do not use Google-only operators such as site:, inurl:, intitle:, OR, or quoted exact-match syntax.
Do not include full URLs.
Use natural discussion-search phrases that can be sent directly to Reddit, Hacker News, or Stack Overflow search APIs.
Include location, audience, and problem words when useful.

Prompt: ${input}
Search source context:
${searchSourceContext(campaign)}
Campaign topics: ${campaign.targetTopics.join(", ")}
Source targets:
${sourceTargetContext(campaign) || campaign.targetCommunities.join(", ")}`,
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
  ): Promise<Pick<Opportunity, "summary" | "matchReason" | "fitScore" | "riskScore" | "riskLabel" | "suggestedAction">> {
    const output = await this.run(
      `Score this outreach opportunity for one human user's manual workflow.

Return strict JSON only with:
summary string, matchReason string, fitScore number 0-100, riskScore number 0-100, riskLabel low|medium|high, suggestedAction string.

Never suggest auto-posting or mass commenting.
Do not call tools, edit files, or browse.

Campaign:
${JSON.stringify(campaign, null, 2)}

Enabled global rules:
${JSON.stringify(globalRules.filter((rule) => rule.enabled), null, 2)}

Thread:
${JSON.stringify(opportunity, null, 2)}`,
      "scoreOpportunity",
    );
    const parsed = parseObject<Partial<Opportunity>>(output);
    debugLog("OpenCode scoreOpportunity parsed", parsed);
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
    return this.run(draftReplyPrompt(thread, campaign, rules, { includeToolGuard: true }), "draftReply");
  }

  async rewriteDraft(draft: string, instruction: string, context?: RewriteDraftContext): Promise<string> {
    return this.run(rewriteDraftPrompt(draft, instruction, context, { includeToolGuard: true }), "rewriteDraft");
  }
}
