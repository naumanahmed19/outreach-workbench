import { useCallback, useEffect, useState } from "react";
import { fallbackCodexModelOptions } from "../data/appOptions";
import { errorMessage } from "../lib/providerErrors";
import { listLmStudioModels, listOllamaModels, listOpenCodeModels } from "../providers/modelDiscovery";
import type { ProviderKind } from "../types";

function localModelStatus(providerName: "LM Studio" | "Ollama", error: unknown) {
  const message = errorMessage(error, "Unknown error");
  const normalized = message.toLowerCase();

  if (
    normalized.includes("bad gateway") ||
    normalized.includes("fetch failed") ||
    normalized.includes("failed to fetch") ||
    normalized.includes("unable to connect") ||
    normalized.includes("econnrefused")
  ) {
    return `No ${providerName} models found yet. Start the local server and load a model, then try again.`;
  }

  if (normalized.includes("returned no models") || normalized.includes("no models")) {
    return `No ${providerName} models found yet. Download or load a model, then try again.`;
  }

  return `Could not load ${providerName} models. ${message}`;
}

export function useProviderModels({
  loaded,
  provider,
  compatibleBaseUrl,
  compatibleApiKey,
}: {
  loaded: boolean;
  provider: ProviderKind;
  compatibleBaseUrl: string;
  compatibleApiKey: string;
}) {
  const [availableCodexModels, setAvailableCodexModels] = useState<string[]>(fallbackCodexModelOptions);
  const [availableOpenCodeModels, setAvailableOpenCodeModels] = useState<string[]>([]);
  const [openCodeModelStatus, setOpenCodeModelStatus] = useState("OpenCode models not loaded.");
  const [availableOllamaModels, setAvailableOllamaModels] = useState<string[]>([]);
  const [ollamaModelStatus, setOllamaModelStatus] = useState("Ollama models not loaded.");
  const [availableLmStudioModels, setAvailableLmStudioModels] = useState<string[]>([]);
  const [lmStudioModelStatus, setLmStudioModelStatus] = useState("LM Studio models not loaded.");
  const [refreshNonce, setRefreshNonce] = useState(0);

  const refreshProviderModels = useCallback(() => {
    setRefreshNonce((nonce) => nonce + 1);
  }, []);

  useEffect(() => {
    if (!window.__TAURI_INTERNALS__) return;
    import("@tauri-apps/api/core")
      .then(({ invoke }) => invoke<string[]>("list_codex_models"))
      .then((models) => {
        if (models.length) setAvailableCodexModels(models);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!loaded || provider !== "ollama") return;
    let cancelled = false;
    setOllamaModelStatus("Loading Ollama models...");
    listOllamaModels()
      .then((models) => {
        if (cancelled) return;
        setAvailableOllamaModels(models);
        setOllamaModelStatus(`${models.length} Ollama models found.`);
      })
      .catch((error) => {
        if (cancelled) return;
        setAvailableOllamaModels([]);
        setOllamaModelStatus(localModelStatus("Ollama", error));
      });
    return () => {
      cancelled = true;
    };
  }, [loaded, provider, refreshNonce]);

  useEffect(() => {
    if (!loaded || provider !== "opencode") return;
    let cancelled = false;
    setOpenCodeModelStatus("Loading OpenCode models...");
    listOpenCodeModels()
      .then((models) => {
        if (cancelled) return;
        setAvailableOpenCodeModels(models);
        setOpenCodeModelStatus(`${models.length} OpenCode models found.`);
      })
      .catch((error) => {
        if (cancelled) return;
        setAvailableOpenCodeModels([]);
        setOpenCodeModelStatus(`Could not load OpenCode models: ${errorMessage(error, "Unknown error")}`);
      });
    return () => {
      cancelled = true;
    };
  }, [loaded, provider, refreshNonce]);

  useEffect(() => {
    if (!loaded || provider !== "lmstudio") return;
    let cancelled = false;
    setLmStudioModelStatus("Loading LM Studio models...");
    listLmStudioModels(compatibleBaseUrl, 5000, compatibleApiKey)
      .then((models) => {
        if (cancelled) return;
        setAvailableLmStudioModels(models);
        setLmStudioModelStatus(`${models.length} LM Studio models found.`);
      })
      .catch((error) => {
        if (cancelled) return;
        setAvailableLmStudioModels([]);
        setLmStudioModelStatus(localModelStatus("LM Studio", error));
      });
    return () => {
      cancelled = true;
    };
  }, [compatibleApiKey, compatibleBaseUrl, loaded, provider, refreshNonce]);

  return {
    availableCodexModels,
    availableOpenCodeModels,
    openCodeModelStatus,
    availableOllamaModels,
    ollamaModelStatus,
    availableLmStudioModels,
    lmStudioModelStatus,
    refreshProviderModels,
  };
}
