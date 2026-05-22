import type { CampaignType } from "../types";

export const defaultCampaignType: CampaignType = "support_opportunities";

export const campaignTypeOptions: Array<{
  id: CampaignType;
  label: string;
  description: string;
}> = [
  {
    id: "support_opportunities",
    label: "Support opportunities",
    description: "Find people asking questions where a helpful manual reply can solve a problem.",
  },
  {
    id: "lead_research",
    label: "Lead research",
    description: "Find accounts, buyers, or teams showing a need for the product or service.",
  },
  {
    id: "community_engagement",
    label: "Community engagement",
    description: "Find useful conversations to join without leading with a product pitch.",
  },
  {
    id: "content_research",
    label: "Content research",
    description: "Collect repeated questions, pain points, objections, and topic ideas.",
  },
  {
    id: "brand_monitoring",
    label: "Brand monitoring",
    description: "Track mentions of a brand, product, website, competitor, or category.",
  },
  {
    id: "market_research",
    label: "Market research",
    description: "Understand audience language, demand, alternatives, and recurring needs.",
  },
];

export function isCampaignType(value: unknown): value is CampaignType {
  return typeof value === "string" && campaignTypeOptions.some((option) => option.id === value);
}

export function campaignTypeLabel(value?: CampaignType) {
  return campaignTypeOptions.find((option) => option.id === value)?.label || "Support opportunities";
}

export function campaignTypeDescription(value?: CampaignType) {
  return campaignTypeOptions.find((option) => option.id === value)?.description || campaignTypeOptions[0].description;
}

export function campaignTypePromptContext(value?: CampaignType) {
  return `${campaignTypeLabel(value)}: ${campaignTypeDescription(value)}`;
}
