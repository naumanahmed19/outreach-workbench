import type { Campaign } from "../../types";
import { sourceQueryTerms } from "../../lib/searchSourceContext";
import { sourceTargetLabels } from "../../lib/sourceTargets";
import { uniqueStrings } from "../../lib/utils";

export function compactQueryText(value: string) {
  return value
    .replace(/[.*+?^${}()|[\]\\]/g, " ")
    .replace(/["'`]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function shortPromptQuery(prompt: string) {
  const cleaned = compactQueryText(
    prompt
      .replace(/^find\s+(?:broader\s+related\s+)?(?:relevant\s+)?discussion\s+threads\s+for\s*/i, "")
      .replace(/\b(?:audience|topics|preferred source targets|exclude|freshness|old threads):.*$/i, ""),
  );
  const words = cleaned.split(/\s+/).filter(Boolean);
  return cleaned.length <= 90 && words.length <= 10 ? cleaned : "";
}

function topicLevelQueries(values: string[]) {
  return values.flatMap((value) =>
    Array.from(value.matchAll(/\b(?:A1|A2|B1|B2|C1|C2|NT2)\b/gi)).map((match) => match[0].toUpperCase()),
  );
}

export function discussionQueries(prompt: string, campaign: Campaign) {
  const promptQuery = shortPromptQuery(prompt.trim());
  const topics = campaign.targetTopics.map(compactQueryText).filter((topic) => topic.length > 1);
  const positiveSignals = campaign.positiveSignals
    .map(compactQueryText)
    .filter((signal) => signal.length > 2 && signal.length <= 60)
    .slice(0, 4);
  const targetLabels = sourceTargetLabels(campaign).map(compactQueryText).filter((target) => target.length > 1);
  const campaignName = compactQueryText(campaign.name);

  return uniqueStrings(
    [
      promptQuery,
      ...topics,
      ...topicLevelQueries([...campaign.targetTopics, campaign.name, prompt]),
      ...positiveSignals,
      ...targetLabels.slice(0, 3),
      campaignName,
      `${campaignName} discussion`,
      ...sourceQueryTerms(campaign)
        .slice(0, 3)
        .map((term) => [topics[0] || campaignName, term].filter(Boolean).join(" ")),
    ].filter(Boolean),
  ).slice(0, 8);
}

export function localBusinessQueries(prompt: string, campaign: Campaign) {
  const promptQuery = compactQueryText(prompt.trim());
  const targetLabels = sourceTargetLabels(campaign).map(compactQueryText).filter((target) => target.length > 1);
  const topics = campaign.targetTopics.map(compactQueryText).filter((topic) => topic.length > 1);
  const audience = compactQueryText(campaign.targetAudience || "");
  const campaignName = compactQueryText(campaign.name);

  return uniqueStrings([promptQuery, ...targetLabels, ...topics, audience, campaignName].filter(Boolean)).slice(0, 8);
}
