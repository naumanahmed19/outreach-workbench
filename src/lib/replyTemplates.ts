import type { Campaign, CampaignReplyTemplate } from "../types";
import { createId, nowIso } from "./utils";

function cleanString(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

export function createReplyTemplate(
  name = "New template",
  instruction = "Describe the reply angle, structure, and constraints for this campaign.",
): CampaignReplyTemplate {
  const now = nowIso();
  return {
    id: createId("template"),
    name,
    instruction,
    enabled: true,
    createdAt: now,
    updatedAt: now,
  };
}

export function sanitizeReplyTemplates(value: unknown): CampaignReplyTemplate[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object" && !Array.isArray(item))
    .map((item, index) => {
      const id = cleanString(item.id) || createId("template");
      const now = nowIso();
      return {
        id,
        name: cleanString(item.name) || `Template ${index + 1}`,
        instruction: cleanString(item.instruction),
        enabled: item.enabled === undefined ? true : item.enabled !== false,
        createdAt: cleanString(item.createdAt) || now,
        updatedAt: cleanString(item.updatedAt) || now,
      };
    })
    .filter((template) => {
      if (seen.has(template.id)) return false;
      seen.add(template.id);
      return template.name || template.instruction;
    })
    .slice(0, 24);
}

export function enabledReplyTemplates(campaign?: Pick<Campaign, "replyTemplates">) {
  return sanitizeReplyTemplates(campaign?.replyTemplates || []).filter((template) => template.enabled);
}

export function findReplyTemplate(campaign: Pick<Campaign, "replyTemplates">, templateId: string) {
  return enabledReplyTemplates(campaign).find((template) => template.id === templateId);
}

export function replyTemplateInstruction(template: Pick<CampaignReplyTemplate, "name" | "instruction">) {
  return [
    `Use campaign reply template "${template.name}".`,
    template.instruction,
  ]
    .filter(Boolean)
    .join("\n");
}
