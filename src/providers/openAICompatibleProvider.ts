import type { LLMProvider } from "./interfaces";
import type { AppSettings, Campaign, GlobalRule, OpportunityScore, OpportunityScoreContext, SearchResult, ThreadSnapshot } from "../types";
import { defaultOpenAiModel, lmStudioApiBaseUrl, ollamaApiBaseUrl, openAiApiBaseUrl } from "../data/appOptions";
import { sanitizeCampaignSuggestion } from "../lib/campaignSuggestions";
import { normalizeOpportunityScore } from "../lib/opportunityScoring";
import { sanitizeSearchSuggestions } from "../lib/searchSuggestions";
import { sourceQueryTerms } from "../lib/searchSourceContext";
import { sourceTargetLabels } from "../lib/sourceTargets";
import { normalizeOpenAiCompatibleBaseUrl } from "../lib/providerUrls";
import {
  campaignSuggestionPrompt,
  draftReplyPrompt,
  enhancePromptPrompt,
  generateSearchQueriesPrompt,
  llmSystemPrompts,
  rewriteDraftPrompt,
  scoreOpportunityPrompt,
  searchSuggestionPrompt,
  summarizeOpportunityPrompt,
  type RewriteDraftContext,
} from "../prompts";
import { requestJson } from "./httpClient";

type ChatMessageContent = string | Array<string | { text?: string; content?: string }> | null | undefined;

interface ChatResponse {
  choices?: Array<{
    finish_reason?: string;
    message?: {
      content?: ChatMessageContent;
      reasoning_content?: string;
    };
    text?: string;
  }>;
  error?: { message?: string };
}

interface ModelsResponse {
  data?: Array<{ id?: string }>;
}

const lmStudioPromptCharLimit = 8000;
const lmStudioRetryPromptCharLimit = 4500;
const lmStudioMaxResponseTokens = 700;

class EmptyChatResponseError extends Error {
  constructor(
    providerId: string,
    model: string,
    readonly finishReason?: string,
  ) {
    super(
      `No content returned by ${providerId} from model "${model}"${
        finishReason ? ` (finish reason: ${finishReason})` : ""
      }.`,
    );
  }
}

function compactChatTextForContext(text: string, maxChars: number) {
  if (text.length <= maxChars) return text;
  const marker = "\n\n[Middle of prompt trimmed to fit the local model context window.]\n\n";
  const available = Math.max(0, maxChars - marker.length);
  const headLength = Math.ceil(available * 0.65);
  const tailLength = Math.max(0, available - headLength);
  return `${text.slice(0, headLength)}${marker}${text.slice(text.length - tailLength)}`;
}

function textFromMessageContent(content: ChatMessageContent) {
  if (typeof content === "string") return content.trim();
  if (!Array.isArray(content)) return "";
  return content
    .map((part) => {
      if (typeof part === "string") return part;
      return part?.text || part?.content || "";
    })
    .join("\n")
    .trim();
}

function chatResponseContent(json: ChatResponse) {
  const choice = json.choices?.[0];
  const content = textFromMessageContent(choice?.message?.content);
  return content || choice?.message?.reasoning_content?.trim() || choice?.text?.trim() || "";
}

function compatibleBaseUrl(settings: AppSettings, fallback: string) {
  return normalizeOpenAiCompatibleBaseUrl(settings.openAiCompatibleBaseUrl, fallback);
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
  if (settings.provider === "openai") {
    return {
      baseUrl: openAiApiBaseUrl,
      model: settings.llmModel || defaultOpenAiModel,
      apiKey: settings.openAiApiKey || settings.openAiCompatibleApiKey,
      requiresApiKey: true,
    };
  }
  if (settings.provider === "ollama") {
    return {
      baseUrl: compatibleBaseUrl(settings, ollamaApiBaseUrl),
      model: settings.llmModel || "llama3.1",
      apiKey: settings.openAiCompatibleApiKey,
      requiresApiKey: false,
    };
  }
  if (settings.provider === "lmstudio") {
    return {
      baseUrl: compatibleBaseUrl(settings, lmStudioApiBaseUrl),
      model: settings.llmModel || "local-model",
      apiKey: settings.openAiCompatibleApiKey,
      requiresApiKey: false,
    };
  }
  return {
    baseUrl: settings.openAiCompatibleBaseUrl || "http://localhost:11434/v1",
    model: settings.llmModel || "local-model",
    apiKey: settings.openAiCompatibleApiKey,
    requiresApiKey: false,
  };
}

export class OpenAICompatibleProvider implements LLMProvider {
  id: string;
  private baseUrl: string;
  private model: string;
  private apiKey: string;
  private requiresApiKey: boolean;
  private timeoutMs: number;
  private resolvedModel?: string;

  constructor(private settings: AppSettings) {
    const defaults = providerDefaults(settings);
    this.id = `${settings.provider}-llm`;
    this.baseUrl = defaults.baseUrl.replace(/\/$/, "");
    this.model = defaults.model;
    this.apiKey = defaults.apiKey;
    this.requiresApiKey = defaults.requiresApiKey;
    this.timeoutMs = settings.requestTimeoutMs || 45000;
  }

  private async chat(system: string, user: string, temperature = 0.2) {
    const apiKey = this.apiKey.trim();
    if (this.requiresApiKey && !apiKey) {
      throw new Error("OpenAI API key is required. Add it in Settings > Providers.");
    }

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

    const model = await this.resolveModel();
    const userPrompt = this.lmStudioPromptFor(user, system, lmStudioPromptCharLimit);
    const json = await this.chatRequest(headers, model, system, userPrompt, temperature);

    if (json.error?.message) throw new Error(json.error.message);
    const content = chatResponseContent(json);
    if (content) return content;

    if (this.settings.provider === "lmstudio") {
      const retryPrompt = this.lmStudioPromptFor(user, system, lmStudioRetryPromptCharLimit);
      if (retryPrompt !== userPrompt) {
        const retryJson = await this.chatRequest(headers, model, system, retryPrompt, temperature);
        if (retryJson.error?.message) throw new Error(retryJson.error.message);
        const retryContent = chatResponseContent(retryJson);
        if (retryContent) return retryContent;
        throw new EmptyChatResponseError(this.id, model, retryJson.choices?.[0]?.finish_reason);
      }
    }

    throw new EmptyChatResponseError(this.id, model, json.choices?.[0]?.finish_reason);
  }

  private lmStudioPromptFor(user: string, system: string, limit: number) {
    if (this.settings.provider !== "lmstudio") return user;
    return compactChatTextForContext(user, Math.max(3000, limit - system.length));
  }

  private async chatRequest(
    headers: Record<string, string>,
    model: string,
    system: string,
    user: string,
    temperature: number,
  ) {
    const body: Record<string, unknown> = {
      model,
      temperature,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    };
    if (this.settings.provider === "lmstudio") {
      body.max_tokens = lmStudioMaxResponseTokens;
    }

    return requestJson<ChatResponse>(`${this.baseUrl}/chat/completions`, {
      method: "POST",
      headers,
      timeoutMs: this.timeoutMs,
      body,
    });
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
      llmSystemPrompts.suggestCampaign,
      campaignSuggestionPrompt(input, campaign),
      0.2,
    );
    return sanitizeCampaignSuggestion(parseJsonObject(content));
  }

  async suggestSearches(campaign: Campaign, existingPrompts: string[] = [], count = 8) {
    const content = await this.chat(
      llmSystemPrompts.suggestSearches,
      searchSuggestionPrompt(campaign, existingPrompts, count),
      0.35,
    );
    return sanitizeSearchSuggestions(parseJsonArray(content), existingPrompts);
  }

  async enhancePrompt(input: string, campaign: Campaign): Promise<string> {
    return this.chat(
      llmSystemPrompts.enhancePrompt,
      enhancePromptPrompt(input, campaign),
      0.2,
    );
  }

  async generateSearchQueries(input: string, campaign: Campaign): Promise<string[]> {
    const content = await this.chat(
      llmSystemPrompts.generateSearchQueries,
      generateSearchQueriesPrompt(input, campaign, { includeJsonReminder: true }),
      0.1,
    );
    const parsed = parseJsonArray(content);
    return parsed.length ? parsed.slice(0, 6) : fallbackQueries(input, campaign);
  }

  async scoreOpportunity(
    opportunity: SearchResult,
    campaign: Campaign,
    globalRules: GlobalRule[],
    context?: OpportunityScoreContext,
  ): Promise<OpportunityScore> {
    const content = await this.chat(
      llmSystemPrompts.scoreOpportunity,
      scoreOpportunityPrompt(opportunity, campaign, globalRules, context),
      0.1,
    );
    const parsed = parseJsonObject<Partial<OpportunityScore>>(content);
    return normalizeOpportunityScore(parsed, opportunity);
  }

  async summarizeOpportunity(
    opportunity: SearchResult,
    campaign: Campaign,
    context?: OpportunityScoreContext,
  ): Promise<string> {
    return this.chat(
      llmSystemPrompts.summarizeOpportunity,
      summarizeOpportunityPrompt(opportunity, campaign, context),
      0.2,
    );
  }

  async draftReply(thread: ThreadSnapshot, campaign: Campaign, rules: GlobalRule[]): Promise<string> {
    return this.chat(
      llmSystemPrompts.draftReply,
      draftReplyPrompt(thread, campaign, rules),
      0.4,
    );
  }

  async rewriteDraft(draft: string, instruction: string, context?: RewriteDraftContext): Promise<string> {
    return this.chat(
      llmSystemPrompts.rewriteDraft,
      rewriteDraftPrompt(draft, instruction, context),
      0.4,
    );
  }
}
