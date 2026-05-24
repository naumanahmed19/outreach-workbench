export function providerLabel(value: string) {
  const labels: Record<string, string> = {
    codex: "Codex CLI",
    openai: "OpenAI API",
    opencode: "OpenCode",
    ollama: "Ollama",
    lmstudio: "LM Studio",
    openai_compatible: "OpenAI-compatible",
    agent_search: "Agent search",
    api_search: "API source search",
    codex_web_search: "Codex web search",
  };
  return labels[value] || value;
}
