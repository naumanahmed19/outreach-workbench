import type { Campaign, GlobalRule, OpportunityScoreContext, SearchResult, ThreadSnapshot } from "../types";

function compactPromptText(value: string | undefined, max = 600) {
  const normalized = (value || "").replace(/\s+/g, " ").trim();
  if (normalized.length <= max) return normalized;
  return `${normalized.slice(0, Math.max(0, max - 3))}...`;
}

function compactPromptList(values: string[] | undefined, maxItems = 10, maxChars = 160) {
  return (values || []).slice(0, maxItems).map((value) => compactPromptText(value, maxChars));
}

export function promptCampaignPayload(campaign: Campaign) {
  return {
    name: campaign.name,
    type: campaign.type,
    description: compactPromptText(campaign.description, 700),
    websiteUrl: campaign.websiteUrl,
    targetAudience: compactPromptText(campaign.targetAudience, 360),
    enabledSearchSources: campaign.enabledSearchSources,
    sourceTargets: campaign.sourceTargets.slice(0, 16).map((target) => ({
      source: target.source,
      label: compactPromptText(target.label, 140),
      url: target.url,
      tags: compactPromptList(target.tags, 6, 60),
      notes: compactPromptText(target.notes, 180),
      enabled: target.enabled,
    })),
    facebookCaptureMode: campaign.facebookCaptureMode,
    allowRedditBroadFallback: campaign.allowRedditBroadFallback,
    localLeadFilters: campaign.localLeadFilters,
    freshnessWindow: campaign.freshnessWindow,
    oldThreadBehavior: campaign.oldThreadBehavior,
    excludedThreadPatterns: compactPromptList(campaign.excludedThreadPatterns, 12, 140),
    targetTopics: compactPromptList(campaign.targetTopics, 12, 140),
    positiveSignals: compactPromptList(campaign.positiveSignals, 12, 140),
    negativeSignals: compactPromptList(campaign.negativeSignals, 12, 140),
    allowedLinks: compactPromptList(campaign.allowedLinks, 8, 220),
    blockedLinks: compactPromptList(campaign.blockedLinks, 8, 180),
    tonePreferences: compactPromptText(campaign.tonePreferences, 360),
    noLinkFallbackPreference: compactPromptText(campaign.noLinkFallbackPreference, 260),
    replyTemplates: campaign.replyTemplates.slice(0, 8).map((template) => ({
      name: compactPromptText(template.name, 120),
      instruction: compactPromptText(template.instruction, 260),
      enabled: template.enabled,
    })),
    targetCommunities: compactPromptList(campaign.targetCommunities, 12, 100),
    campaignCooldowns: compactPromptText(campaign.campaignCooldowns, 240),
    searchSuggestions: campaign.searchSuggestions.slice(0, 12).map((suggestion) => ({
      query: compactPromptText(suggestion.query, 160),
      reason: compactPromptText(suggestion.reason, 180),
      source: suggestion.source,
      kind: suggestion.kind,
    })),
  };
}

export function promptRulesPayload(rules: GlobalRule[] = []) {
  return rules
    .filter((rule) => rule.enabled)
    .map((rule) => ({
      name: rule.name,
      type: rule.type,
      severity: rule.severity,
      condition: compactPromptText(rule.condition, 220),
      action: rule.action,
    }));
}

export function promptScoreContextPayload(context: OpportunityScoreContext = { searchPrompt: "" }) {
  return {
    searchPrompt: compactPromptText(context.searchPrompt || "Run this campaign using saved context.", 360),
    generatedQueries: compactPromptList(context.generatedQueries, 8, 180),
    enhancedPrompt: compactPromptText(context.enhancedPrompt, 600),
  };
}

export function promptSearchResultPayload(opportunity: SearchResult, contentMax = 2400) {
  return {
    title: compactPromptText(opportunity.title, 260),
    url: opportunity.url,
    source: opportunity.source,
    community: compactPromptText(opportunity.community, 180),
    contentKind: opportunity.contentKind,
    authorOptional: opportunity.authorOptional,
    ageLabel: opportunity.ageLabel,
    activityLabel: compactPromptText(opportunity.activityLabel, 140),
    content: compactPromptText(opportunity.content, contentMax),
    localLead: opportunity.localLead
      ? {
          businessName: compactPromptText(opportunity.localLead.businessName, 180),
          category: compactPromptText(opportunity.localLead.category, 160),
          address: compactPromptText(opportunity.localLead.address, 180),
          website: opportunity.localLead.website,
          phone: opportunity.localLead.phone,
          rating: opportunity.localLead.rating,
          reviewCount: opportunity.localLead.reviewCount,
          businessStatus: opportunity.localLead.businessStatus,
          mapsUrl: opportunity.localLead.mapsUrl,
          sourceQuery: compactPromptText(opportunity.localLead.sourceQuery, 180),
          contacts: opportunity.localLead.contacts.slice(0, 10).map((contact) => ({
            kind: contact.kind,
            label: compactPromptText(contact.label, 120),
            value: compactPromptText(contact.value, 220),
            source: contact.source,
            confidence: contact.confidence,
          })),
          enrichmentStatus: opportunity.localLead.enrichmentStatus,
        }
      : undefined,
  };
}

export function promptThreadPayload(thread: ThreadSnapshot, contentMax = 3200) {
  return {
    id: thread.id,
    opportunityId: thread.opportunityId,
    title: compactPromptText(thread.title, 260),
    url: thread.url,
    source: thread.source,
    community: compactPromptText(thread.community, 180),
    contentKind: thread.contentKind,
    content: compactPromptText(thread.content, contentMax),
    capturedAt: thread.capturedAt,
  };
}
