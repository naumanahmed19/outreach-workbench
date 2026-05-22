import type { SourceStrategyDefinition } from "../shared/types";

export const hackerNewsSourceStrategy: SourceStrategyDefinition = {
  source: "hacker_news",
  label: "Hacker News",
  providerPath: "api_first",
  resultKind: "discussion",
  description: "Find startup, technical, founder, and operator discussions with explicit pain or market signals.",
};
