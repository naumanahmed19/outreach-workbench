import type { SourceStrategyDefinition } from "../shared/types";

export const stackOverflowSourceStrategy: SourceStrategyDefinition = {
  source: "stackoverflow",
  label: "Stack Overflow",
  providerPath: "api_first",
  resultKind: "discussion",
  description: "Find developer Q&A threads where technical pain, tool choice, or implementation blockers are visible.",
};
