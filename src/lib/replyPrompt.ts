import type { Campaign, GlobalRule, ThreadSnapshot } from "../types";

export interface RewriteDraftContext {
  campaign?: Campaign;
  thread?: ThreadSnapshot;
  rules?: GlobalRule[];
}

interface PromptOptions {
  includeToolGuard?: boolean;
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
Tone preferences: ${campaign.tonePreferences || "Helpful, concise, and non-promotional."}
Format: Write Reddit-ready plain text with 2 to 4 short paragraphs separated by blank lines. Avoid one large paragraph. Use a short bullet list only when listing concrete steps or resources.
${replyLinkGuidance(campaign)}

Enabled global rules:
${JSON.stringify(rules.filter((rule) => rule.enabled), null, 2)}`;
}

export function rewriteDraftContextBlock(context?: RewriteDraftContext) {
  if (!context?.campaign && !context?.thread && !context?.rules?.length) return "";

  return [
    "Rewrite context:",
    context.thread ? `Thread:\n${JSON.stringify(context.thread, null, 2)}` : "",
    context.campaign
      ? campaignReplyGuidance(context.campaign, context.rules || [])
      : context.rules?.length
        ? `Enabled global rules:\n${JSON.stringify(context.rules.filter((rule) => rule.enabled), null, 2)}`
        : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}

export function draftReplyPrompt(
  thread: ThreadSnapshot,
  campaign: Campaign,
  rules: GlobalRule[] = [],
  options: PromptOptions = {},
) {
  return `Draft a helpful, non-promotional discussion reply for manual posting.

Return reply text only. Never auto-submit. Make the answer useful even without a link.
Use the campaign reply guidance below when deciding whether to include a link.
${options.includeToolGuard ? "Do not call tools, edit files, or browse.\n" : ""}
Thread:
${JSON.stringify(thread, null, 2)}

Campaign:
${JSON.stringify(campaign, null, 2)}

${campaignReplyGuidance(campaign, rules)}`;
}

export function rewriteDraftPrompt(
  draft: string,
  instruction: string,
  context?: RewriteDraftContext,
  options: PromptOptions = {},
) {
  const contextBlock = rewriteDraftContextBlock(context);
  return `Rewrite this draft for manual posting.

Instruction: ${instruction}

Return reply text only. Keep it helpful, specific, and non-promotional.
Preserve or add at most one allowed link only if the rewrite context says it is directly useful.
${options.includeToolGuard ? "Do not call tools, edit files, or browse.\n" : ""}
${contextBlock ? `${contextBlock}\n\n` : ""}Draft:
${draft}`;
}
