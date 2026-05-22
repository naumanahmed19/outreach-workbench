import type { AppSettings } from "../types";

const cliProviderDefaultTimeoutMs = 180000;
const cliProviderMinimumTimeoutMs = 120000;

export function providerRunPayload(settings: AppSettings, prompt: string) {
  const model = settings.provider === "codex"
    ? settings.llmModel.trim() && !settings.llmModel.includes(":") && settings.llmModel !== "local-model"
      ? settings.llmModel.trim()
      : null
    : settings.llmModel.trim() || null;
  const isCliProvider = settings.provider === "opencode" || settings.provider === "codex";
  const fallbackTimeout = isCliProvider ? cliProviderDefaultTimeoutMs : 45000;

  return {
    prompt,
    model,
    timeoutMs: Math.max(settings.requestTimeoutMs || fallbackTimeout, isCliProvider ? cliProviderMinimumTimeoutMs : 1000),
  };
}
