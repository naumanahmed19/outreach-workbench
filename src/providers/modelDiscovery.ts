import { lmStudioApiBaseUrl, ollamaApiBaseUrl } from "../data/appOptions";
import { nativeLmStudioApiBaseUrl, normalizeOpenAiCompatibleBaseUrl } from "../lib/providerUrls";
import { requestJson } from "./httpClient";

interface OllamaTagsResponse {
  models?: Array<{ name?: string; model?: string }>;
}

interface OpenAIModelsResponse {
  data?: Array<{ id?: string }>;
}

interface LmStudioNativeModelsResponse {
  models?: LmStudioNativeModel[];
  data?: LmStudioNativeModel[];
}

interface LmStudioNativeModel {
  id?: string;
  key?: string;
  selected_variant?: string;
  variants?: string[];
  type?: string;
  loaded_instances?: Array<{ id?: string }>;
}

function uniqueModelNames(names: Array<string | undefined>) {
  return Array.from(new Set(names.map((name) => name?.trim()).filter((name): name is string => Boolean(name))));
}

function uniqueSortedModelNames(names: Array<string | undefined>) {
  return uniqueModelNames(names).sort();
}

function openAiModelNames(models: OpenAIModelsResponse) {
  return uniqueSortedModelNames(
    (models.data || [])
      .map((model) => model.id)
      .filter((id) => !id?.toLowerCase().includes("embedding") && !id?.toLowerCase().includes("embed")),
  );
}

function lmStudioNativeModelNames(response: LmStudioNativeModelsResponse) {
  const models = response.models || response.data || [];
  const chatModels = models.filter((model) => !model.type?.toLowerCase().includes("embed"));
  const loadedNames = chatModels.flatMap((model) => (model.loaded_instances || []).map((instance) => instance.id));
  const availableNames = chatModels.flatMap((model) => [
    model.selected_variant,
    model.key,
    model.id,
    ...(model.variants || []),
  ]);
  const loaded = uniqueModelNames(loadedNames);
  return loaded.length ? loaded : uniqueModelNames(availableNames);
}

function authorizationHeaders(apiKey: string) {
  const token = apiKey.trim();
  return token ? { Authorization: `Bearer ${token}` } : undefined;
}

export async function listOllamaModels(timeoutMs = 5000) {
  const errors: string[] = [];

  try {
    const tags = await requestJson<OllamaTagsResponse>(ollamaApiBaseUrl.replace(/\/v1\/?$/, "/api/tags"), {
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
    const models = await requestJson<OpenAIModelsResponse>(`${ollamaApiBaseUrl}/models`, {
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

export async function listLmStudioModels(baseUrl = lmStudioApiBaseUrl, timeoutMs = 5000, apiKey = "") {
  const headers = authorizationHeaders(apiKey);
  const errors: string[] = [];

  const nativeModelUrls = Array.from(
    new Set([
      `${nativeLmStudioApiBaseUrl(baseUrl, lmStudioApiBaseUrl, "v1")}/models`,
      `${nativeLmStudioApiBaseUrl(baseUrl, lmStudioApiBaseUrl, "v0")}/models`,
    ]),
  );

  for (const modelUrl of nativeModelUrls) {
    try {
      const models = await requestJson<LmStudioNativeModelsResponse>(modelUrl, {
        headers,
        timeoutMs,
        useDevProxy: true,
      });
      const names = lmStudioNativeModelNames(models);
      if (names.length) return names;
      errors.push("LM Studio native endpoint returned no chat models.");
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
    }
  }

  try {
    const models = await requestJson<OpenAIModelsResponse>(
      `${normalizeOpenAiCompatibleBaseUrl(baseUrl, lmStudioApiBaseUrl)}/models`,
      {
        headers,
        timeoutMs,
        useDevProxy: true,
      },
    );
    const names = openAiModelNames(models);
    if (names.length) return names;
    errors.push("LM Studio OpenAI-compatible endpoint returned no models.");
  } catch (error) {
    errors.push(error instanceof Error ? error.message : String(error));
  }

  throw new Error(errors[0] || "LM Studio returned no models.");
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
