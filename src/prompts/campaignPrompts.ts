import type { Campaign, SearchSource } from "../types";
import { campaignTypeOptions, campaignTypePromptContext } from "../data/campaignTypes";
import { promptCampaignPayload } from "../lib/promptPayloads";
import { sourceLabels } from "../lib/sourceTargets";
import {
  localBusinessCampaignSuggestionPrompt,
  shouldUseLocalBusinessCampaignPrompt,
} from "./localBusinessCampaignPrompts";
import { appendPromptSuffix, campaignTypeContextLine, type PromptBuildOptions } from "./promptHelpers";

const sourceTargetAiInstructions: Record<SearchSource, string> = {
  reddit:
    "Suggest relevant subreddits only, formatted as r/Subreddit. Prefer active communities where people ask for help or recommendations.",
  hacker_news:
    "Suggest Hacker News target modes or keyword clusters, such as Ask HN, Show HN, or concise founder/developer search topics.",
  stackoverflow:
    "Suggest Stack Overflow tags or precise technical topics only. Keep them short and tag-like.",
  facebook_groups:
    "Suggest Facebook Group names or public group URLs when known. Do not suggest scraping, login automation, posting automation, or private-data access.",
  custom_web:
    "Suggest public forum/community domains or URLs where real discussion threads can be found. Prefer communities with public thread pages.",
  google_places:
    "Suggest local business category plus location searches only, such as \"dentists in Amsterdam\" or \"gyms in Rotterdam\". Do not suggest scraping Google Maps pages.",
};

export function campaignSuggestionPrompt(
  input: string,
  campaign?: Campaign,
  options: PromptBuildOptions = {},
) {
  if (shouldUseLocalBusinessCampaignPrompt(campaign)) {
    return localBusinessCampaignSuggestionPrompt(input, campaign, options);
  }

  const selectedSources = campaign?.enabledSearchSources?.length ? campaign.enabledSearchSources : [];
  const selectedSourceInstruction = selectedSources.length
    ? [
        "Selected source constraint:",
        `- Current selected source set: ${selectedSources.map((source) => `${source} (${sourceLabels[source]})`).join(", ")}.`,
        `- This source selection is binding. Return "enabledSearchSources" exactly as ${JSON.stringify(selectedSources)}.`,
        "- Do not add, infer, or enable other sources even if they might also be relevant.",
        "- sourceTargets and searchSuggestions with a source must use only the selected source set.",
      ].join("\n")
    : "Selected source constraint: none.";

  return appendPromptSuffix(`Fill an Outreach Workbench campaign setup form from the user's brief.

Return strict JSON only. No markdown, no comments.

Fields:
{
  "name": string,
  "type": one of ${campaignTypeOptions.map((option) => `"${option.id}"`).join(", ")},
  "description": string,
  "websiteUrl": string,
  "targetAudience": string,
  "enabledSearchSources": array containing any of "reddit", "hacker_news", "stackoverflow", "facebook_groups", "google_places",
  "sourceTargets": array of objects with { "source": one enabled source, "label": string, "url": optional string, "tags": optional string[], "enabled": true },
  "allowRedditBroadFallback": boolean,
  "localLeadFilters": { "preferNoWebsite": boolean, "requirePhone": boolean, "excludeClosed": boolean, "requireCategoryMatch": boolean, "requireLocationMatch": boolean },
  "freshnessWindow": one of "day", "week", "month", "quarter", "year", "all",
  "oldThreadBehavior": one of "hide", "lower_fit_score", "mark_risk_high", "allow_warn",
  "excludedThreadPatterns": string[],
  "targetTopics": string[],
  "positiveSignals": string[],
  "negativeSignals": string[],
  "allowedLinks": string[],
  "blockedLinks": string[],
  "tonePreferences": string,
  "noLinkFallbackPreference": string,
  "replyTemplates": array of objects with { "name": string, "instruction": string, "enabled": true },
  "targetCommunities": string[],
  "campaignCooldowns": string,
  "searchSuggestions": array of objects with { "query": string, "reason": string, "kind": "core" | "fresh" | "source", "source": optional enabled source }
}

Guidelines:
- Make the campaign focused enough to search discussion threads or local business leads.
- Choose the type that best matches the user's intent: ${campaignTypeOptions.map((option) => `${option.id} = ${option.description}`).join("; ")}.
- If the current campaign has a selected type, preserve it unless the brief clearly asks for a different category.
- Selected type context: ${campaign ? campaignTypePromptContext(campaign.type) : "None selected"}.
- Source interpretation is binding: if the current campaign enables only "google_places", treat the user's phrase as a business/category/location lead search, not as people asking for recommendations.
- For Local Businesses / google_places, default type to "lead_research" unless the user explicitly asks for market research. The targetAudience must be the businesses to contact, for example "Dental clinics in Amsterdam", not consumers, expats, students, or families who need dental care.
- For Local Businesses / google_places, sourceTargets must contain category plus location searches such as "dental clinics in Amsterdam"; searchSuggestions should be Places-ready business queries, not Reddit/forum phrases like "looking for" or "recommend".
- For Local Businesses / google_places, set localLeadFilters from the user's intent: preferNoWebsite should be false because website presence is an inbox filter, not search logic; requirePhone when they require phone/callable leads; excludeClosed should usually be true; requireCategoryMatch should be false because category fit is ranked, not hard-filtered; requireLocationMatch only when the user wants strict location matching.
- Example: if the brief is "dental clinic in Amsterdam" and the source is google_places, output a lead research campaign for finding dental clinics in Amsterdam, with sourceTargets and searchSuggestions like "dental clinics in Amsterdam"; do not turn it into "people living in Amsterdam who need dental care".
- Prefer practical, helpful, non-promotional outreach.
- Use replyTemplates only when the user explicitly asks for reusable campaign reply styles or templates; otherwise return an empty array.
- Keep final posting manual; do not propose automation, mass posting, account rotation, CAPTCHA bypassing, or proxy usage.
- Negative signals should catch poor-fit threads, rule-sensitive situations, and promotional risk.
- If the user mentions communities, sources, groups, forums, links, or countries, reflect them in sourceTargets.
- If the user provides a product or website URL, set websiteUrl to the canonical URL and include it in allowedLinks when outreach may link to it.
- If website context is supplied, use its title, description, headings, and excerpt to infer the real offer before filling fields.
- Infer the campaign intent from the context: whether the website offers a product/tool, provides a service, seeks service providers, publishes content/resources, or researches a community. Encode that intent in description, targetAudience, targetTopics, positiveSignals, negativeSignals, and searchSuggestions.
- When the website offers or provides a service/tool, search for people asking for help, recommendations, alternatives, examples, templates, calculators, or solutions to the problem it solves. Do not target threads where other providers are merely advertising the same service.
- When the campaign is looking for service providers, search for people offering/providing that service and filter out buyers who are only asking for help.
- Use sourceTargets for platform-specific places: Reddit subreddits, Stack Overflow tags, Hacker News keywords, Facebook Group names/URLs, custom forum domains, or Local Business category/location searches.
- Set allowRedditBroadFallback to false by default; use true only when the user explicitly wants Reddit searches to leave saved subreddit targets if they return no results.
- Add 5 to 8 searchSuggestions that the user could save and re-check later. Make them specific, varied, and grounded in the campaign audience, topics, and sourceTargets.
- Search suggestions should include natural user phrasing for the inferred intent, such as "looking for", "recommend", "how do I", "need help with", "alternative to", or provider-specific phrases when the campaign is explicitly seeking providers.
- Search suggestion kinds mean: "core" for obvious evergreen searches, "fresh" for latest/new questions, and "source" for community/source-specific searches.
- If sources are unclear and no current campaign source is selected, choose Reddit plus any clearly relevant developer/community source.
- Choose freshnessWindow based on the campaign: use "day" or "week" for breaking/latest needs, "quarter" for outreach to recent discussions, "year" for evergreen advice, and "all" only for evergreen reference threads.
- Use oldThreadBehavior "lower_fit_score" by default, "hide" when the user explicitly needs latest posts, "mark_risk_high" for sensitive or fast-changing topics, and "allow_warn" for evergreen templates or examples.
- Add excludedThreadPatterns for recurring low-intent threads such as "monthly question thread", "weekly discussion", "daily thread", or "megathread" only when they would be poor outreach targets for this campaign.
- Use empty arrays when the brief gives no allowed or blocked links.

${selectedSourceInstruction}

User brief:
${input}

Current campaign, if this is a refinement:
${campaign ? JSON.stringify(promptCampaignPayload(campaign), null, 2) : "None"}`, options);
}

export function sourceTargetSuggestionPrompt(campaign: Campaign, source: SearchSource, extraContext?: string) {
  return [
    `Find relevant source-specific targets for the "${sourceLabels[source]}" source in this Outreach Workbench campaign.`,
    sourceTargetAiInstructions[source],
    "Return campaign JSON with sourceTargets. Include only useful targets for this exact source.",
    source === "google_places"
      ? "Targets should help one human find relevant local businesses for manual review and manual outreach."
      : "Targets should help one human find relevant discussion threads for manual review and manual final posting.",
    "Do not suggest bots, mass posting, proxy usage, CAPTCHA bypassing, scraping private pages, or auto-submit behavior.",
    extraContext?.trim() ? `Extra user notes: ${extraContext.trim()}` : "",
    `Current campaign: ${campaign.name}`,
    campaignTypeContextLine(campaign),
    campaign.description ? `Description: ${campaign.description}` : "",
    campaign.targetAudience ? `Audience: ${campaign.targetAudience}` : "",
    campaign.targetTopics.length ? `Topics: ${campaign.targetTopics.join(", ")}` : "",
    campaign.positiveSignals.length ? `Positive signals: ${campaign.positiveSignals.join(", ")}` : "",
    campaign.negativeSignals.length ? `Avoid: ${campaign.negativeSignals.join(", ")}` : "",
  ].filter(Boolean).join("\n");
}
