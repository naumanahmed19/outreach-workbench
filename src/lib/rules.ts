import type { Campaign, CampaignRule, GlobalRule, HistoryItem, LinkUsage, RuleEvaluation, SearchResult } from "../types";

function conditionTerms(condition: string) {
  return condition
    .split(",")
    .map((term) => term.trim().toLowerCase())
    .filter(Boolean);
}

function textForSearch(result: SearchResult) {
  return `${result.title} ${result.source} ${result.community} ${result.content}`.toLowerCase();
}

export function evaluateGlobalRules(
  result: SearchResult,
  rules: GlobalRule[],
  history: HistoryItem[],
  linkUsage: LinkUsage[],
): RuleEvaluation[] {
  const text = textForSearch(result);
  return rules
    .filter((rule) => rule.enabled)
    .sort((a, b) => a.priority - b.priority)
    .map((rule) => {
      const terms = conditionTerms(rule.condition);
      let triggered = terms.some((term) => text.includes(term));
      let reason = triggered ? `Matched condition: ${terms.find((term) => text.includes(term))}` : "";

      if (!triggered && rule.type === "duplicate_check") {
        triggered = history.some((item) => item.url && result.url.includes(item.url));
        reason = triggered ? "URL was already reviewed in history." : "";
      }

      if (!triggered && rule.type === "link_limit") {
        const today = new Date().toISOString().slice(0, 10);
        triggered = linkUsage.some((item) => item.usedAt.startsWith(today));
        reason = triggered ? "A link was already used today for this workspace." : "";
      }

      return { rule, triggered, reason };
    });
}

export function evaluateCampaignRules(result: SearchResult, campaign: Campaign, rules: CampaignRule[]): RuleEvaluation[] {
  const text = textForSearch(result);
  const campaignFindings: RuleEvaluation[] = [];

  for (const term of campaign.negativeSignals) {
    if (text.includes(term.toLowerCase())) {
      campaignFindings.push({
        rule: {
          id: `campaign-negative-${term}`,
          campaignId: campaign.id,
          name: `Negative signal: ${term}`,
          condition: term,
          action: "lower_fit_score",
          enabled: true,
          createdAt: campaign.createdAt,
          updatedAt: campaign.updatedAt,
        },
        triggered: true,
        reason: "Matched campaign negative signal.",
      });
    }
  }

  for (const blocked of campaign.blockedLinks) {
    if (text.includes(blocked.toLowerCase())) {
      campaignFindings.push({
        rule: {
          id: `campaign-blocked-link-${blocked}`,
          campaignId: campaign.id,
          name: `Blocked link: ${blocked}`,
          condition: blocked,
          action: "mark_risk_high",
          enabled: true,
          createdAt: campaign.createdAt,
          updatedAt: campaign.updatedAt,
        },
        triggered: true,
        reason: "Matched campaign blocked link.",
      });
    }
  }

  return [
    ...campaignFindings,
    ...rules
      .filter((rule) => rule.enabled && rule.campaignId === campaign.id)
      .map((rule) => ({
        rule,
        triggered: conditionTerms(rule.condition).some((term) => text.includes(term)),
        reason: "Matched campaign rule condition.",
      })),
  ];
}

export function applyRuleEffects(
  base: { fitScore: number; riskScore: number; riskLabel: "low" | "medium" | "high"; suggestedAction: string },
  evaluations: RuleEvaluation[],
) {
  let fitScore = base.fitScore;
  let riskScore = base.riskScore;
  let riskLabel = base.riskLabel;
  let suggestedAction = base.suggestedAction;
  let skip = false;
  let requireNoLink = false;

  for (const evaluation of evaluations.filter((item) => item.triggered)) {
    const action = evaluation.rule.action;
    if (action === "skip_thread") skip = true;
    if (action === "require_no_link") requireNoLink = true;
    if (action === "lower_fit_score") fitScore -= 18;
    if (action === "mark_risk_high" || action === "block_draft") {
      riskScore += 34;
      riskLabel = "high";
    }
    if (action === "require_manual_review") {
      riskScore += 10;
      suggestedAction = "Manual review required before drafting.";
    }
  }

  if (requireNoLink) suggestedAction = "Use a no-link reply unless the community clearly welcomes links.";
  if (skip) suggestedAction = "Skip this thread because a blocking rule triggered.";
  riskScore = Math.max(0, Math.min(100, riskScore));
  if (riskLabel !== "high") riskLabel = riskScore >= 55 ? "high" : riskScore >= 28 ? "medium" : "low";

  return {
    fitScore: Math.max(0, Math.min(100, fitScore)),
    riskScore,
    riskLabel,
    suggestedAction,
    skip,
    requireNoLink,
  };
}
