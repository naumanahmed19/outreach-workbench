import type { SourceStrategyDefinition } from "../shared/types";

export const customWebSourceStrategy: SourceStrategyDefinition = {
  source: "custom_web",
  label: "Custom Web",
  providerPath: "agent_capable",
  resultKind: "discussion",
  description: "Search user-specified public web targets or pasted URLs when no dedicated API source exists.",
};
