import type { SourceStrategyDefinition } from "../shared/types";

export const redditSourceStrategy: SourceStrategyDefinition = {
  source: "reddit",
  label: "Reddit",
  providerPath: "api_first",
  resultKind: "discussion",
  description: "Find discussion threads, communities, questions, complaints, and buying-intent posts.",
};
