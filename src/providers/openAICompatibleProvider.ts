import type { LLMProvider } from "./interfaces";
import type { AppSettings, Campaign, GlobalRule, Opportunity, SearchResult, ThreadSnapshot } from "../types";
import { campaignSuggestionPrompt, sanitizeCampaignSuggestion } from "../lib/campaignSuggestions";
import { campaignReplyGuidance, rewriteDraftContextBlock, type RewriteDraftContext } from "../lib/replyPrompt";
import { sanitizeSearchSuggestions, searchSuggestionPrompt } from "../lib/searchSuggestions";
import { searchSourceContext, sourceQueryTerms } from "../lib/searchSourceContext";
import { sourceTargetContext, sourceTargetLabels } from "../lib/sourceTargets";
import { compactText } from "../lib/utils";
import { requestJson } from "./httpClient";

interface ChatResponse {
  choices?: Array<{ message?: { content?: string } }>;
  error?: { message?: string };
}

interface ModelsResponse {
  data?: Array<{ id?: string }>;
}

function stripJsonFence(text: string) {
  return text.replace(/^```(?:json)?/i, "").replace(/```$/i, "").trim();
}

function parseJsonObject<T>(text: string): T {
  const cleaned = stripJsonFence(text);
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start >= 0 && end > start) {
    return JSON.parse(cleaned.slice(start, end + 1)) as T;
  }
  return JSON.parse(cleaned) as T;
}

function parseJsonArray(text: string): string[] {
  const cleaned = stripJsonFence(text);
  const start = cleaned.indexOf("[");
  const end = cleaned.lastIndexOf("]");
  if (start >= 0 && end > start) {
    return JSON.parse(cleaned.slice(start, end + 1)) as string[];
  }
  return cleaned
    .split(/\n/)
    .map((line) => line.replace(/^[-*\d.\s"]+|["\s]+$/g, "").trim())
    .filter(Boolean)
    .slice(0, 6);
}

function fallbackQueries(input: string, campaign: Campaign): string[] {
  const prompt = input.trim();
  return Array.from(
    new Set(
      [
        prompt,
        `${prompt} discussion`,
        `${prompt} forum`,
        ...sourceQueryTerms(campaign).map((term) => `${prompt} ${term}`),
        ...sourceTargetLabels(campaign).slice(0, 3).map((target) => `${prompt} ${target}`),
        ...campaign.targetTopics.slice(0, 3).map((topic) => `${prompt} ${topic}`),
      ].filter((query) => query.trim().length > 2),
    ),
  ).slice(0, 6);
}

function providerDefaults(settings: AppSettings) {
  if (settings.provider === "ollama") {
    return {
      baseUrl: "http://localhost:11434/v1",
      model: settings.llmModel || "llama3.1",
      apiKey: settings.openAiCompatibleApiKey,
    };
  }
  if (settings.provider === "lmstudio") {
    return {
      baseUrl: "http://localhost:1234/v1",
      model: settings.llmModel || "local-model",
      apiKey: settings.openAiCompatibleApiKey,
    };
  }
  return {
    baseUrl: settings.openAiCompatibleBaseUrl || "http://localhost:11434/v1",
    model: settings.llmModel || "local-model",
    apiKey: settings.openAiCompatibleApiKey,
  };
}

export class OpenAICompatibleProvider implements LLMProvider {
  id: string;
  private baseUrl: string;
  private model: string;
  private apiKey: string;
  private timeoutMs: number;
  private resolvedModel?: string;

  constructor(private settings: AppSettings) {
    const defaults = providerDefaults(settings);
    this.id = `${settings.provider}-llm`;
    this.baseUrl = defaults.baseUrl.replace(/\/$/, "");
    this.model = defaults.model;
    this.apiKey = defaults.apiKey;
    this.timeoutMs = settings.requestTimeoutMs || 45000;
  }

  private async chat(system: string, user: string, temperature = 0.2) {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (this.apiKey.trim()) headers.Authorization = `Bearer ${this.apiKey.trim()}`;

    const model = await this.resolveModel();
    const json = await requestJson<ChatResponse>(`${this.baseUrl}/chat/completions`, {
      method: "POST",
      headers,
      timeoutMs: this.timeoutMs,
      body: {
        model,
        temperature,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      },
    });

    if (json.error?.message) throw new Error(json.error.message);
    const content = json.choices?.[0]?.message?.content?.trim();
    if (!content) throw new Error(`No content returned by ${this.id}. Check model "${model}".`);
    return content;
  }

  private async resolveModel() {
    if (this.resolvedModel) return this.resolvedModel;
    if (this.settings.provider !== "ollama") {
      this.resolvedModel = this.model;
      return this.resolvedModel;
    }

    try {
      const models = await requestJson<ModelsResponse>(`${this.baseUrl}/models`, {
        timeoutMs: Math.min(this.timeoutMs, 10000),
      });
      const ids = (models.data || []).map((item) => item.id).filter((id): id is string => Boolean(id));
      this.resolvedModel = ids.includes(this.model) ? this.model : ids[0] || this.model;
    } catch {
      this.resolvedModel = this.model;
    }
    return this.resolvedModel;
  }

  async suggestCampaign(input: string, campaign?: Campaign) {
    const content = await this.chat(
      "You fill structured campaign setup forms for one user's local outreach research app. Return strict JSON only.",
      campaignSuggestionPrompt(input, campaign),
      0.2,
    );
    return sanitizeCampaignSuggestion(parseJsonObject(content));
  }

  async suggestSearches(campaign: Campaign, existingPrompts: string[] = [], count = 8) {
    const content = await this.chat(
      "You generate saved-search suggestions for one user's local outreach research app. Return strict JSON only.",
      searchSuggestionPrompt(campaign, existingPrompts, count),
      0.35,
    );
    return sanitizeSearchSuggestions(parseJsonArray(content), existingPrompts);
  }

  async enhancePrompt(input: string, campaign: Campaign): Promise<string> {
    return this.chat(
      "You improve outreach research prompts. Return one concise enhanced search intent, no markdown.",
      `User prompt: ${input}

Search source context:
${searchSourceContext(campaign)}

Campaign:
${JSON.stringify(campaign, null, 2)}

Return an enhanced discussion-search prompt that prioritizes helpful manual replies and avoids promotional wording.`,
      0.2,
    );
  }

  async generateSearchQueries(input: string, campaign: Campaign): Promise<string[]> {
    const content = await this.chat(
      "You generate web search queries. Return only a JSON array of 4 to 6 strings.",
      `Prompt: ${input}
Search source context:
${searchSourceContext(campaign)}
Campaign target topics: ${campaign.targetTopics.join(", ")}
Source targets:
${sourceTargetContext(campaign) || campaign.targetCommunities.join(", ")}

Return JSON only.`,
      0.1,
    );
    const parsed = parseJsonArray(content);
    return parsed.length ? parsed.slice(0, 6) : fallbackQueries(input, campaign);
  }

  async scoreOpportunity(
    opportunity: SearchResult,
    campaign: Campaign,
    globalRules: GlobalRule[],
  ): Promise<Pick<Opportunity, "summary" | "matchReason" | "fitScore" | "riskScore" | "riskLabel" | "suggestedAction">> {
    const content = await this.chat(
      "You score outreach opportunities for a single human user. Return strict JSON only.",
      `Campaign:
${JSON.stringify(campaign, null, 2)}

Global rules:
${JSON.stringify(globalRules.filter((rule) => rule.enabled), null, 2)}

Thread:
${JSON.stringify(opportunity, null, 2)}

Return JSON with:
summary string, matchReason string, fitScore number 0-100, riskScore number 0-100, riskLabel one of low/medium/high, suggestedAction string.
Never suggest auto-posting.`,
      0.1,
    );
    const parsed = parseJsonObject<Partial<Opportunity>>(content);
    const riskScore = Number(parsed.riskScore ?? 50);
    const riskLabel = parsed.riskLabel === "high" || parsed.riskLabel === "medium" || parsed.riskLabel === "low"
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
    return this.chat(
      "You draft helpful, non-promotional discussion replies. Never auto-submit. Return reply text only.",
      `Thread:
${JSON.stringify(thread, null, 2)}

Campaign:
${JSON.stringify(campaign, null, 2)}

Rules:
${JSON.stringify(rules.filter((rule) => rule.enabled), null, 2)}

${campaignReplyGuidance(campaign, rules)}

Draft a concise reply that is useful even without a link. Include at most one allowed link only if it is directly relevant and genuinely helpful.`,
      0.4,
    );
  }

  async rewriteDraft(draft: string, instruction: string, context?: RewriteDraftContext): Promise<string> {
    const contextBlock = rewriteDraftContextBlock(context);
    return this.chat(
      "You rewrite outreach drafts for manual posting. Return reply text only.",
      `Instruction: ${instruction}

${contextBlock ? `${contextBlock}\n\n` : ""}
Draft:
${draft}

Keep it helpful, specific, and non-promotional. Preserve or add at most one allowed link only if directly useful. Never add automation or auto-submit language.`,
      0.4,
    );
  }
}
