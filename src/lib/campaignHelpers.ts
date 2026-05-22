import {
  replaceSourceTargets,
} from "./sourceTargets";
import { uniqueStrings } from "./utils";
import type { Campaign, CampaignSourceTarget, SearchSource } from "../types";
import type { WebsiteContext } from "./websiteContext";

export { campaignDefaultSearchPrompt } from "../prompts";

export function mergeSourceTargets(
  existingTargets: CampaignSourceTarget[],
  source: SearchSource,
  suggestions: CampaignSourceTarget[],
) {
  const current = existingTargets.filter((target) => target.source === source);
  const seen = new Set<string>();
  const merged = [...current, ...suggestions.filter((target) => target.source === source)].filter((target) => {
    const key = `${target.source}:${target.url || ""}:${target.label}`.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return target.label.trim();
  });
  return replaceSourceTargets(existingTargets, source, merged);
}

export function applyWebsiteContextToCampaign(campaign: Campaign, context?: WebsiteContext): Campaign {
  if (!context?.url) return campaign;
  return {
    ...campaign,
    websiteUrl: context.url,
    allowedLinks: uniqueStrings([...campaign.allowedLinks, context.url]),
  };
}

export function websiteContextStatusSuffix(context?: WebsiteContext) {
  if (!context) return "";
  return context.fetchIssue ? " using the URL and brief" : " with website context";
}
