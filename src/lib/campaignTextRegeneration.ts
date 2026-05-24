import type { Campaign, CampaignSuggestion } from "../types";

export type CampaignTextFieldKey =
  | "description"
  | "targetTopics"
  | "positiveSignals"
  | "negativeSignals"
  | "excludedThreadPatterns"
  | "allowedLinks"
  | "blockedLinks"
  | "tonePreferences"
  | "noLinkFallbackPreference"
  | "campaignCooldowns"
  | "replyTemplateInstruction";

export interface CampaignTextRegenerationTarget {
  field: CampaignTextFieldKey;
  templateId?: string;
}

const fieldLabels: Record<CampaignTextFieldKey, string> = {
  description: "campaign description",
  targetTopics: "target topics",
  positiveSignals: "positive signals",
  negativeSignals: "negative signals",
  excludedThreadPatterns: "excluded patterns",
  allowedLinks: "allowed links",
  blockedLinks: "blocked links",
  tonePreferences: "tone preferences",
  noLinkFallbackPreference: "no-link fallback",
  campaignCooldowns: "campaign cooldowns",
  replyTemplateInstruction: "reply template instruction",
};

const arrayFieldInstructions: Partial<Record<CampaignTextFieldKey, string>> = {
  targetTopics: "Return a concise string array of concrete topics, services, problems, or keywords this campaign should match.",
  positiveSignals: "Return a concise string array of signals that indicate a strong-fit opportunity.",
  negativeSignals: "Return a concise string array of poor-fit, risky, or promotional signals to avoid.",
  excludedThreadPatterns: "Return a concise string array of recurring thread, post, lead, or result patterns that should be excluded.",
  allowedLinks: "Return a string array of domains or URLs that are safe and relevant to mention. Use an empty array only if no link is appropriate.",
  blockedLinks: "Return a string array of domains, URLs, or link patterns this campaign should avoid. Use an empty array only if no blocked link is needed.",
};

function compact(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

function findTemplate(campaign: Campaign, templateId?: string) {
  return campaign.replyTemplates?.find((template) => template.id === templateId);
}

function arrayText(values: string[] | undefined) {
  return values?.length ? values.join("\n") : "";
}

export function campaignTextRegenerationKey(campaignId: string, target: CampaignTextRegenerationTarget) {
  return `${campaignId}:${target.field}:${target.templateId || ""}`;
}

export function campaignTextFieldLabel(campaign: Campaign, target: CampaignTextRegenerationTarget) {
  if (target.field !== "replyTemplateInstruction") return fieldLabels[target.field];
  const template = findTemplate(campaign, target.templateId);
  return template?.name ? `${template.name} template` : fieldLabels.replyTemplateInstruction;
}

export function campaignTextFieldCurrentValue(campaign: Campaign, target: CampaignTextRegenerationTarget) {
  switch (target.field) {
    case "description":
      return campaign.description;
    case "targetTopics":
      return arrayText(campaign.targetTopics);
    case "positiveSignals":
      return arrayText(campaign.positiveSignals);
    case "negativeSignals":
      return arrayText(campaign.negativeSignals);
    case "excludedThreadPatterns":
      return arrayText(campaign.excludedThreadPatterns);
    case "allowedLinks":
      return arrayText(campaign.allowedLinks);
    case "blockedLinks":
      return arrayText(campaign.blockedLinks);
    case "tonePreferences":
      return campaign.tonePreferences;
    case "noLinkFallbackPreference":
      return campaign.noLinkFallbackPreference;
    case "campaignCooldowns":
      return campaign.campaignCooldowns;
    case "replyTemplateInstruction":
      return findTemplate(campaign, target.templateId)?.instruction || "";
    default:
      return "";
  }
}

export function campaignTextRegenerationPrompt(campaign: Campaign, target: CampaignTextRegenerationTarget) {
  return campaignTextRegenerationPromptWithInstruction(campaign, target);
}

export function campaignTextRegenerationPromptWithInstruction(
  campaign: Campaign,
  target: CampaignTextRegenerationTarget,
  instruction?: string,
) {
  const label = campaignTextFieldLabel(campaign, target);
  const currentValue = campaignTextFieldCurrentValue(campaign, target);
  const template = findTemplate(campaign, target.templateId);
  const arrayInstruction = arrayFieldInstructions[target.field];
  const userInstruction = instruction?.trim();

  return [
    `Regenerate the ${label} field for this Outreach Workbench campaign.`,
    "Return campaign JSON only. Focus on this one field; do not change the campaign strategy, sources, safety posture, or manual-final-submit model.",
    "Make the replacement practical, concise, non-promotional, and ready to paste into the field.",
    arrayInstruction,
    target.field === "description"
      ? "The description should summarize who the campaign is for, what problem it finds, and why the outreach is useful."
      : "",
    target.field === "tonePreferences"
      ? "The tone preferences should describe how replies should sound, including restraint around links and promotion."
      : "",
    target.field === "noLinkFallbackPreference"
      ? "The no-link fallback should explain what helpful answer to give when linking is inappropriate."
      : "",
    target.field === "campaignCooldowns"
      ? "The cooldowns should describe practical timing, repetition, and manual review limits."
      : "",
    target.field === "replyTemplateInstruction" && template
      ? `Regenerate only the instruction for the reply template named "${template.name}". Include replyTemplates with that template name and one improved instruction.`
      : "",
    userInstruction
      ? `Optional user direction for this regeneration:\n${userInstruction}`
      : "",
    `Current field value:\n${currentValue || "(empty)"}`,
  ].filter(Boolean).join("\n");
}

function cleanString(value: unknown) {
  return typeof value === "string" ? compact(value) : "";
}

function cleanStringArray(value: unknown) {
  return Array.isArray(value)
    ? value.map((item) => cleanString(item)).filter(Boolean)
    : [];
}

export function campaignTextSuggestionPatch(
  campaign: Campaign,
  target: CampaignTextRegenerationTarget,
  suggestion: CampaignSuggestion,
  updatedAt: string,
): Partial<Campaign> | undefined {
  switch (target.field) {
    case "description":
    case "tonePreferences":
    case "noLinkFallbackPreference":
    case "campaignCooldowns": {
      const value = cleanString(suggestion[target.field]);
      return value ? { [target.field]: value } : undefined;
    }
    case "targetTopics":
    case "positiveSignals":
    case "negativeSignals":
    case "excludedThreadPatterns":
    case "allowedLinks":
    case "blockedLinks": {
      const values = cleanStringArray(suggestion[target.field]);
      return values.length ? { [target.field]: values } : undefined;
    }
    case "replyTemplateInstruction": {
      const replacement = suggestion.replyTemplates?.find((template) => cleanString(template.instruction)) ||
        suggestion.replyTemplates?.[0];
      const instruction = cleanString(replacement?.instruction);
      if (!instruction || !target.templateId) return undefined;
      return {
        replyTemplates: (campaign.replyTemplates || []).map((template) =>
          template.id === target.templateId ? { ...template, instruction, updatedAt } : template,
        ),
      };
    }
    default:
      return undefined;
  }
}
