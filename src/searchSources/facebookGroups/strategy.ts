import type { SourceStrategyDefinition } from "../shared/types";

export const facebookGroupsSourceStrategy: SourceStrategyDefinition = {
  source: "facebook_groups",
  label: "Facebook Groups",
  providerPath: "agent_capable",
  resultKind: "discussion",
  description: "Plan manual or agent-assisted group/community searches; API search skips private or manual-only surfaces.",
};
