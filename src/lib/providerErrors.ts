import { providerLabel } from "./providerLabels";
import type { AppSettings } from "../types";

function parseJsonErrorMessage(value: string) {
  const trimmed = value.trim();
  const jsonStart = trimmed.indexOf("{");
  if (jsonStart === -1) return "";

  try {
    const parsed = JSON.parse(trimmed.slice(jsonStart)) as {
      error?: { message?: unknown };
      message?: unknown;
    };
    const message = parsed.error?.message || parsed.message;
    return typeof message === "string" ? message : "";
  } catch {
    return "";
  }
}

function cleanErrorText(value: string) {
  const trimmed = value.replace(/\s+/g, " ").trim();
  const jsonMessage = parseJsonErrorMessage(trimmed);
  if (!jsonMessage) return trimmed;

  const statusPrefix = trimmed.slice(0, trimmed.indexOf("{")).replace(/:\s*$/, "").trim();
  return statusPrefix ? `${statusPrefix}: ${jsonMessage}` : jsonMessage;
}

export function errorMessage(error: unknown, fallback = "Provider failed") {
  if (error instanceof Error) return cleanErrorText(error.message);
  if (typeof error === "string") return cleanErrorText(error);
  if (error && typeof error === "object" && "message" in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string") return cleanErrorText(message);
  }
  return fallback;
}

export function draftProviderErrorMessage(error: unknown, settings: AppSettings) {
  const raw = errorMessage(error, "Draft generation failed").trim();
  const provider = providerLabel(settings.provider);
  const timeoutMatch = raw.match(/timed out after\s+(\d+)\s*ms/i);
  if (timeoutMatch) {
    const seconds = Math.round(Number(timeoutMatch[1]) / 1000);
    return `${provider} timed out after ${seconds}s while generating the draft. Try again, raise Request timeout, or switch to a faster model.`;
  }
  if (/unable to start opencode cli/i.test(raw)) {
    return "Could not start OpenCode CLI. Check that OpenCode is installed, logged in, and available on PATH or OPENCODE_EXECUTABLE.";
  }
  if (/unable to start codex cli/i.test(raw)) {
    return "Could not start Codex CLI. Check that Codex is installed, logged in, and available on PATH or CODEX_EXECUTABLE.";
  }
  if (/No content returned|returned an empty/i.test(raw) || /empty reply/i.test(raw)) {
    return `${provider} returned an empty draft. Try regenerating, switching model, or shortening the prompt.`;
  }
  if (/tokens to keep from the initial prompt|n_keep|context length/i.test(raw)) {
    return `${provider} rejected the draft request because the prompt was larger than the model context window. Try again; if it persists, raise the model context length in LM Studio or choose a larger-context model.`;
  }
  if (/prompt is empty/i.test(raw)) {
    return "Draft generation could not start because the prompt was empty.";
  }
  return `${provider}: ${raw}`;
}

export function providerActionErrorMessage(error: unknown, settings: AppSettings, actionLabel: string) {
  const raw = errorMessage(error, "Provider failed").trim();
  const provider = providerLabel(settings.provider);
  const modelMatch = raw.match(/model\s+['"]([^'"]+)['"]\s+not found/i) || raw.match(/model\s+([^\s]+)\s+not found/i);
  if (modelMatch) {
    const model = modelMatch[1] || settings.llmModel;
    return `${provider} model "${model}" was not found. Choose an available model in Settings > Providers, then try ${actionLabel} again.`;
  }
  if (/404\s+not found/i.test(raw)) {
    return `${provider} returned 404 Not Found. Check the provider URL and selected model in Settings > Providers, then try ${actionLabel} again.`;
  }
  if (/tokens to keep from the initial prompt|n_keep|context length/i.test(raw)) {
    return `${provider} rejected ${actionLabel} because the prompt was larger than the model context window. Try again; if it persists, raise the model context length in LM Studio or choose a larger-context model.`;
  }
  if (/timed out after\s+(\d+)\s*ms/i.test(raw)) {
    const timeoutMatch = raw.match(/timed out after\s+(\d+)\s*ms/i);
    const seconds = timeoutMatch ? Math.round(Number(timeoutMatch[1]) / 1000) : undefined;
    return `${provider} timed out${seconds ? ` after ${seconds}s` : ""}. Try again, raise Request timeout, or switch to a faster model.`;
  }
  if (/unable to start opencode cli/i.test(raw)) {
    return "Could not start OpenCode CLI. Check that OpenCode is installed, logged in, and available on PATH or OPENCODE_EXECUTABLE.";
  }
  if (/unable to start codex cli/i.test(raw)) {
    return "Could not start Codex CLI. Check that Codex is installed, logged in, and available on PATH or CODEX_EXECUTABLE.";
  }
  if (/cli failed|exited with \d+/i.test(raw)) {
    return `${provider} exited before finishing ${actionLabel}. Check the selected model and provider login in Settings > Providers, then try again.`;
  }
  if (/No content returned|returned an empty/i.test(raw) || /empty response/i.test(raw) || /empty reply/i.test(raw)) {
    return `${provider} returned an empty response for ${actionLabel}. The app retried with a smaller prompt; try switching to a larger-context or stronger instruction-following model if it still happens.`;
  }
  return `${provider}: ${raw}`;
}
