import type { Campaign, GlobalRule, ThreadSnapshot } from "../types";
import { promptCampaignPayload, promptThreadPayload } from "../lib/promptPayloads";
import { appendPromptSuffix, campaignTypeContextLine, enabledRulesJson, type PromptBuildOptions } from "./promptHelpers";

export interface RewriteDraftContext {
  campaign?: Campaign;
  thread?: ThreadSnapshot;
  rules?: GlobalRule[];
}

export function replyLinkGuidance(campaign: Campaign) {
  const allowedLinks = campaign.allowedLinks.filter((link) => link.trim());
  const blockedLinks = campaign.blockedLinks.filter((link) => link.trim());

  return [
    "Link policy:",
    allowedLinks.length
      ? [
          "Allowed links:",
          ...allowedLinks.map((link) => `- ${link}`),
          "Include at most one allowed link, and only when it directly matches the thread's question.",
          "Do not invent URLs, browse for URLs, or use links that are not in the allowed list.",
          "If no allowed link is a strong fit, write a useful no-link reply instead.",
        ].join("\n")
      : "No campaign allowed links are configured. Do not add links.",
    blockedLinks.length
      ? [
          "Blocked links and patterns:",
          ...blockedLinks.map((link) => `- ${link}`),
          "Never include blocked links or blocked link patterns.",
        ].join("\n")
      : "",
    campaign.noLinkFallbackPreference ? `No-link fallback: ${campaign.noLinkFallbackPreference}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

export function campaignReplyGuidance(campaign: Campaign, rules: GlobalRule[] = []) {
  return `Campaign reply guidance:
${campaignTypeContextLine(campaign)}
Tone preferences: ${campaign.tonePreferences || "Helpful, concise, and non-promotional."}
Format: Write Reddit-ready plain text with 2 to 4 short paragraphs separated by blank lines. Avoid one large paragraph. Use a short bullet list only when listing concrete steps or resources.
${replyLinkGuidance(campaign)}

Enabled global rules:
${enabledRulesJson(rules)}`;
}

function isLocalBusinessSnapshot(thread: ThreadSnapshot) {
  return /local businesses|google places/i.test(`${thread.source} ${thread.community}`);
}

export function rewriteDraftContextBlock(context?: RewriteDraftContext) {
  if (!context?.campaign && !context?.thread && !context?.rules?.length) return "";

  return [
    "Rewrite context:",
    context.thread ? `Thread:\n${JSON.stringify(promptThreadPayload(context.thread, 2200), null, 2)}` : "",
    context.campaign
      ? campaignReplyGuidance(context.campaign, context.rules || [])
      : context.rules?.length
        ? `Enabled global rules:\n${enabledRulesJson(context.rules)}`
        : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}

export function draftReplyPrompt(
  thread: ThreadSnapshot,
  campaign: Campaign,
  rules: GlobalRule[] = [],
  options: PromptBuildOptions = {},
) {
  if (isLocalBusinessSnapshot(thread)) {
    return appendPromptSuffix(`Draft a concise, specific manual outreach message for a local business lead.

Return message text only. Never auto-submit. Do not claim you inspected anything that is not in the lead context.
Use a helpful, low-pressure tone and keep it suitable for email, a contact form, or a call follow-up.
If the campaign has allowed links, include at most one only when it directly supports the offer.

Lead:
${JSON.stringify(promptThreadPayload(thread), null, 2)}

Campaign:
${JSON.stringify(promptCampaignPayload(campaign), null, 2)}

${campaignReplyGuidance(campaign, rules)}`, options);
  }

  return appendPromptSuffix(`Draft a helpful, non-promotional discussion reply for manual posting.

Return reply text only. Never auto-submit. Make the answer useful even without a link.
Use the campaign reply guidance below when deciding whether to include a link.

Thread:
${JSON.stringify(promptThreadPayload(thread), null, 2)}

Campaign:
${JSON.stringify(promptCampaignPayload(campaign), null, 2)}

${campaignReplyGuidance(campaign, rules)}`, options);
}

export function rewriteDraftPrompt(
  draft: string,
  instruction: string,
  context?: RewriteDraftContext,
  options: PromptBuildOptions = {},
) {
  const contextBlock = rewriteDraftContextBlock(context);
  return appendPromptSuffix(`Rewrite this draft for manual posting.

Instruction: ${instruction}

Return reply text only. Keep it helpful, specific, and non-promotional.
Preserve or add at most one allowed link only if the rewrite context says it is directly useful.
${contextBlock ? `${contextBlock}\n\n` : ""}Draft:
${draft}`, options);
}
