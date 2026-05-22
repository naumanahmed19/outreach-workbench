import { requestJson } from "./httpClient";

interface OllamaTagsResponse {
  models?: Array<{ name?: string; model?: string }>;
}

interface OpenAIModelsResponse {
  data?: Array<{ id?: string }>;
}

export async function listOllamaModels(timeoutMs = 5000) {
  const errors: string[] = [];

  try {
    const tags = await requestJson<OllamaTagsResponse>("http://localhost:11434/api/tags", {
      timeoutMs,
      useDevProxy: true,
    });
    const names = (tags.models || [])
      .map((model) => model.name || model.model)
      .filter((name): name is string => Boolean(name?.trim()));
    if (names.length) return Array.from(new Set(names)).sort();
  } catch (error) {
    errors.push(error instanceof Error ? error.message : String(error));
  }

  try {
    const models = await requestJson<OpenAIModelsResponse>("http://localhost:11434/v1/models", {
      timeoutMs,
      useDevProxy: true,
    });
    const names = (models.data || [])
      .map((model) => model.id)
      .filter((name): name is string => Boolean(name?.trim()));
    if (names.length) return Array.from(new Set(names)).sort();
  } catch (error) {
    errors.push(error instanceof Error ? error.message : String(error));
  }

  throw new Error(errors[0] || "Ollama returned no models.");
}

export async function listOpenCodeModels() {
  if (window.__TAURI_INTERNALS__) {
    const { invoke } = await import("@tauri-apps/api/core");
    return invoke<string[]>("list_opencode_models");
  }
  if (import.meta.env.DEV) {
    const response = await fetch("/__outreach_opencode_models");
    const json = (await response.json().catch(() => ({}))) as { models?: string[]; error?: string };
    if (!response.ok || !json.models?.length) {
      throw new Error(json.error || "OpenCode returned no visible models.");
    }
    return json.models;
  }
  throw new Error("OpenCode model listing requires the Tauri desktop app.");
}
