import type { Campaign } from "../types";
import { appendPromptSuffix, type PromptBuildOptions } from "./promptHelpers";

export function shouldUseLocalBusinessCampaignPrompt(campaign?: Pick<Campaign, "enabledSearchSources">) {
  return campaign?.enabledSearchSources?.length === 1 && campaign.enabledSearchSources[0] === "google_places";
}

export function localBusinessCampaignSuggestionPrompt(
  input: string,
  campaign?: Campaign,
  options: PromptBuildOptions = {},
) {
  return appendPromptSuffix(`Fill an Outreach Workbench Local Businesses campaign setup form from the user's composer text.

Return strict JSON only. No markdown, no comments.

The user's composer text is binding. Interpret it as a Google Places / Google Maps business lead search, not as Reddit posts, discussion threads, or consumers asking for recommendations.

Fields:
{
  "name": string,
  "type": "lead_research",
  "description": string,
  "websiteUrl": string,
  "targetAudience": string,
  "enabledSearchSources": ["google_places"],
  "sourceTargets": array of objects with { "source": "google_places", "label": string, "tags": optional string[], "enabled": true },
  "localLeadFilters": { "preferNoWebsite": boolean, "requirePhone": boolean, "excludeClosed": boolean, "requireCategoryMatch": boolean, "requireLocationMatch": boolean },
  "freshnessWindow": "quarter",
  "oldThreadBehavior": "lower_fit_score",
  "excludedThreadPatterns": string[],
  "targetTopics": string[],
  "positiveSignals": string[],
  "negativeSignals": string[],
  "allowedLinks": string[],
  "blockedLinks": string[],
  "tonePreferences": string,
  "noLinkFallbackPreference": string,
  "replyTemplates": array of objects with { "name": string, "instruction": string, "enabled": true },
  "targetCommunities": [],
  "campaignCooldowns": string,
  "searchSuggestions": array of objects with { "query": string, "reason": string, "kind": "core" | "fresh" | "source", "source": "google_places" }
}

Composer parsing:
- Extract the business category/service from the composer without favoring any specific industry.
- Extract the location from the composer, such as a city, region, country, or neighborhood.
- Build sourceTargets and searchSuggestions as Places-ready business queries in the form "category in location".
- sourceTargets must not include filter/source wording such as "with phone", "right category", "listed on Google Maps", or "Google Places"; put those in localLeadFilters and signals instead.
- If the user writes "near me" and no default location is shown in the current campaign, preserve "near me" rather than inventing a city.
- Do not rewrite the targetAudience into end consumers. A business/category/location phrase means organizations or professionals to contact, not people who need that service.
- If the user says "businesses or individuals" for a profession, include both organization and solo-professional wording where natural.

Filter extraction:
- Default to including all matching businesses, then let ranking sort them.
- Set localLeadFilters.preferNoWebsite to false. Website presence is reviewed with inbox filters, not campaign/search logic.
- Set localLeadFilters.requirePhone to true only when the user asks for phone numbers, callable leads, WhatsApp, telephone, or "must have phone".
- Set localLeadFilters.excludeClosed to true by default.
- Set localLeadFilters.requireCategoryMatch to false. Do not hard-filter categories; ranking should sort category fit.
- Set localLeadFilters.requireLocationMatch to true when a clear location is provided.
- Do not require website by default. Google Places should return both leads with websites and leads without websites.

Business fields:
- targetAudience should name the businesses to contact.
- targetTopics should be the business categories, services, and location phrases that define the lead list.
- positiveSignals should include real lead traits, for example "active local business", "has phone", "right category", and "right location".
- negativeSignals should include "closed permanently", "unrelated category", and "outside target location".
- excludedThreadPatterns are still supported but should be local lead patterns, not forum/thread patterns.
- searchSuggestions should be 3 to 6 Places-ready queries, not phrases like "looking for", "recommend", "need help", or subreddit/community names.
- Use replyTemplates only when the user explicitly asks for reusable campaign outreach styles or templates; otherwise return an empty array.

Generic local-business example:
- Composer shape: "{business category or profession} in {location}"
- sourceTargets shape: "{business category or profession} in {location}"
- localLeadFilters.preferNoWebsite: false
- localLeadFilters.requirePhone: true only if the composer asks for phone/callable leads
- localLeadFilters.excludeClosed: true
- localLeadFilters.requireCategoryMatch: false
- localLeadFilters.requireLocationMatch: true when the composer includes a location

Safety:
- Keep outreach manual. Do not propose scraping Google Maps pages, bypassing limits, mass messaging, account automation, CAPTCHA bypassing, proxies, or auto-submit behavior.
- Contact details must come from public business listings, public websites, or manual review.

User composer text:
${input}

Current campaign, if this is a refinement:
${campaign ? JSON.stringify(campaign, null, 2) : "None"}`, options);
}
