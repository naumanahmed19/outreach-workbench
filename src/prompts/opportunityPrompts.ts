import type { Campaign, GlobalRule, OpportunityScoreContext, SearchResult } from "../types";
import { promptCampaignPayload, promptScoreContextPayload, promptSearchResultPayload } from "../lib/promptPayloads";
import { appendPromptSuffix, campaignTypeContextLine, enabledRulesJson, type PromptBuildOptions } from "./promptHelpers";

export function scoreOpportunityPrompt(
  opportunity: SearchResult,
  campaign: Campaign,
  globalRules: GlobalRule[] = [],
  context: OpportunityScoreContext = { searchPrompt: "" },
  options: PromptBuildOptions = {},
) {
  return appendPromptSuffix(`Score this outreach opportunity for one human user's manual workflow.

Return strict JSON only with:
summary string, matchReason string, fitScore number 0-100, riskScore number 0-100, riskLabel low|medium|high, suggestedAction string, relevance object.

relevance must be:
{
  "dimensions": [
    {"key":"search_intent","label":"Search intent","score":0-100,"evidence":"short concrete evidence"},
    {"key":"campaign_fit","label":"Campaign fit","score":0-100,"evidence":"short concrete evidence"},
    {"key":"audience_fit","label":"Audience","score":0-100,"evidence":"short concrete evidence"},
    {"key":"source_fit","label":"Source","score":0-100,"evidence":"short concrete evidence"},
    {"key":"freshness","label":"Freshness","score":0-100,"evidence":"short concrete evidence"},
    {"key":"safety","label":"Safety","score":0-100,"evidence":"short concrete evidence"}
  ],
  "positiveSignals": ["up to 4 concrete matched signals"],
  "concerns": ["up to 4 concrete concerns or missing signals"]
}

Scoring guidance:
- Summary must be a synthesized human-readable summary in your own words, not a copied excerpt. Explain what the thread or business lead is about, the visible need/opportunity, and the practical context in 1-2 concise sentences.
- Search intent is primary: judge whether the thread answers the user's current search prompt and generated query angle, not just whether it matches the broader campaign.
- Campaign fit is the guardrail: campaign description, audience, topics, positive signals, source targets, and type should raise or lower fit after search intent.
- Fit score is relative to this search run. 90-100 means an exact, timely, actionable match; 70-89 means strong but needs review; 50-69 means possible/partial; below 50 means weak or incidental.
- Risk score measures promotional risk, rule sensitivity, unsafe advice, age/freshness mismatch, and weak relevance.
- Match reason must be one short sentence explaining the need/opportunity or search prompt match using concrete evidence. Do not say only "matched campaign signals."
- Suggested action must be manual, specific, and should never recommend auto-posting or mass commenting.

Never suggest auto-posting or mass commenting.

${campaignTypeContextLine(campaign)}

Search run intent:
${JSON.stringify(promptScoreContextPayload(context), null, 2)}

Campaign:
${JSON.stringify(promptCampaignPayload(campaign), null, 2)}

Enabled global rules:
${enabledRulesJson(globalRules)}

Opportunity:
${JSON.stringify(promptSearchResultPayload(opportunity), null, 2)}`, options);
}

export function summarizeOpportunityPrompt(
  opportunity: SearchResult,
  campaign: Campaign,
  context: OpportunityScoreContext = { searchPrompt: "" },
  options: PromptBuildOptions = {},
) {
  const campaignPayload = promptCampaignPayload(campaign);
  return appendPromptSuffix(`Write the visible Summary for this saved opportunity.

Requirements:
- Return plain text only, no markdown and no JSON.
- Write 1-2 concise sentences, maximum 70 words.
- Synthesize in your own words. Do not copy or lightly rewrite the thread excerpt.
- Explain what the person/community/business is about, what need or opportunity appears, and why it may matter for this campaign/search.
- Do not include scoring, risk analysis, outreach advice, or "this is relevant because" wording.

Campaign:
${JSON.stringify({
  name: campaignPayload.name,
  type: campaignPayload.type,
  description: campaignPayload.description,
  targetAudience: campaignPayload.targetAudience,
  targetTopics: campaignPayload.targetTopics,
  positiveSignals: campaignPayload.positiveSignals,
}, null, 2)}

Search intent:
${JSON.stringify(promptScoreContextPayload(context), null, 2)}

Opportunity:
${JSON.stringify(promptSearchResultPayload(opportunity, 1800), null, 2)}`, options);
}
