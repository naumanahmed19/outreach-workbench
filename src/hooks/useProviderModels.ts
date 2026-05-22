import { useEffect, useState } from "react";
import { fallbackCodexModelOptions } from "../data/appOptions";
import { errorMessage } from "../lib/providerErrors";
import { listOllamaModels, listOpenCodeModels } from "../providers/modelDiscovery";
import type { ProviderKind } from "../types";

export function useProviderModels({
  loaded,
  provider,
}: {
  loaded: boolean;
  provider: ProviderKind;
}) {
  const [availableCodexModels, setAvailableCodexModels] = useState<string[]>(fallbackCodexModelOptions);
  const [availableOpenCodeModels, setAvailableOpenCodeModels] = useState<string[]>([]);
  const [openCodeModelStatus, setOpenCodeModelStatus] = useState("OpenCode models not loaded.");
  const [availableOllamaModels, setAvailableOllamaModels] = useState<string[]>([]);
  const [ollamaModelStatus, setOllamaModelStatus] = useState("Ollama models not loaded.");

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
        setOllamaModelStatus(`Could not load Ollama models: ${errorMessage(error, "Unknown error")}`);
      });
    return () => {
      cancelled = true;
    };
  }, [loaded, provider]);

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
  }, [loaded, provider]);

  return {
    availableCodexModels,
    availableOpenCodeModels,
    openCodeModelStatus,
    availableOllamaModels,
    ollamaModelStatus,
  };
}
