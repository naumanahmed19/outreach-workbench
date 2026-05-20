import { useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Plus, RefreshCcw, Trash2 } from "lucide-react";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Textarea } from "../components/ui/textarea";
import { SectionHeader } from "../components/layout/section-header";
import {
  SettingsInput,
  SettingsPanel,
  SettingsRow,
  SettingsSelect,
  SettingsToggle,
} from "../components/settings/settings-form";
import { ruleActions, ruleSeverities, ruleTypes } from "../data/appOptions";
import { evaluateGlobalRules } from "../lib/rules";
import type {
  AppState,
  GlobalRule,
  HistoryItem,
  RuleAction,
  RuleSeverity,
  RuleType,
  SearchResult,
} from "../types";

export function GlobalRulesScreen({
  rules,
  history,
  linkUsage,
  ruleTestText,
  onRuleTestText,
  onCreate,
  onUpdate,
  onDelete,
}: {
  rules: GlobalRule[];
  history: HistoryItem[];
  linkUsage: AppState["linkUsage"];
  ruleTestText: string;
  onRuleTestText: (value: string) => void;
  onCreate: () => void;
  onUpdate: (rule: GlobalRule) => void;
  onDelete: (id: string) => void;
}) {
  const sortedRules = useMemo(() => [...rules].sort((a, b) => a.priority - b.priority), [rules]);
  const [expandedRuleIds, setExpandedRuleIds] = useState<Set<string>>(() => new Set());
  const expandedRuleCount = sortedRules.filter((rule) => expandedRuleIds.has(rule.id)).length;
  const testResult: SearchResult = {
    title: "Sample pasted thread",
    url: "local://rule-test",
    source: "Rule tester",
    community: "Sample",
    ageLabel: "now",
    activityLabel: "test",
    content: ruleTestText,
  };
  const evaluations = ruleTestText ? evaluateGlobalRules(testResult, rules, history, linkUsage) : [];
  const triggered = evaluations.filter((item) => item.triggered);

  useEffect(() => {
    setExpandedRuleIds((current) => {
      const validIds = new Set(sortedRules.map((rule) => rule.id));
      let changed = false;
      const next = new Set<string>();

      current.forEach((ruleId) => {
        if (validIds.has(ruleId)) {
          next.add(ruleId);
        } else {
          changed = true;
        }
      });

      return changed ? next : current;
    });
  }, [sortedRules]);

  function toggleRule(ruleId: string) {
    setExpandedRuleIds((current) => {
      const next = new Set(current);
      if (next.has(ruleId)) {
        next.delete(ruleId);
      } else {
        next.add(ruleId);
      }
      return next;
    });
  }

  function expandAllRules() {
    setExpandedRuleIds(new Set(sortedRules.map((rule) => rule.id)));
  }

  function collapseAllRules() {
    setExpandedRuleIds(new Set());
  }

  function move(rule: GlobalRule, delta: number) {
    onUpdate({ ...rule, priority: Math.max(1, rule.priority + delta) });
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <SectionHeader
        title="Global Rules"
        description="Rules apply silently to all campaigns and are editable only here."
        action={
          <div className="flex items-center gap-2">
            {sortedRules.length ? (
              <Button variant="outline" onClick={expandedRuleCount ? collapseAllRules : expandAllRules}>
                {expandedRuleCount ? "Collapse all" : "Expand all"}
              </Button>
            ) : null}
            <Button onClick={onCreate}>
              <Plus className="h-4 w-4" />
              New rule
            </Button>
          </div>
        }
      />
      <div className="scrollbar-soft min-h-0 flex-1 overflow-y-auto px-5 py-8">
        <div className="mx-auto grid w-full max-w-[900px] gap-7">
          {sortedRules.map((rule) => {
            const expanded = expandedRuleIds.has(rule.id);
            const ruleSummary = rule.description || rule.condition || "No description yet.";
            const severityTone = rule.severity === "block" ? "destructive" : rule.severity === "warning" ? "warning" : "muted";

            return (
              <SettingsPanel key={rule.id} title={`Rule ${rule.priority}`}>
                <SettingsRow title={rule.name || "Untitled rule"} description={ruleSummary}>
                  <div className="flex w-full flex-wrap items-center justify-start gap-2 sm:w-auto sm:justify-end">
                    <Badge tone={severityTone}>{rule.severity}</Badge>
                    <Badge tone={rule.enabled ? "success" : "muted"}>{rule.enabled ? "Enabled" : "Off"}</Badge>
                    <Button variant="outline" size="sm" onClick={() => toggleRule(rule.id)}>
                      {expanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                      {expanded ? "Collapse" : "Expand"}
                    </Button>
                  </div>
                </SettingsRow>
                {expanded ? (
                  <>
                    <SettingsRow title="Name" description="Internal label for this rule.">
                      <SettingsInput
                        value={rule.name}
                        onChange={(event) => onUpdate({ ...rule, name: event.target.value })}
                        className="min-w-56 max-w-72 font-medium"
                      />
                    </SettingsRow>
                    <SettingsRow title="Enabled" description="Whether this rule runs during opportunity checks.">
                      <SettingsToggle checked={rule.enabled} onCheckedChange={(enabled) => onUpdate({ ...rule, enabled })} />
                    </SettingsRow>
                    <SettingsRow title="Description" description="Short explanation shown to humans editing this rule.">
                      <SettingsInput
                        value={rule.description}
                        onChange={(event) => onUpdate({ ...rule, description: event.target.value })}
                        className="min-w-56 max-w-80"
                      />
                    </SettingsRow>
                    <SettingsRow title="Type" description="The category this rule belongs to.">
                      <SettingsSelect value={rule.type} onChange={(event) => onUpdate({ ...rule, type: event.target.value as RuleType })}>
                        {ruleTypes.map((type) => (
                          <option key={type} value={type}>
                            {type}
                          </option>
                        ))}
                      </SettingsSelect>
                    </SettingsRow>
                    <SettingsRow title="Severity" description="How strongly matching opportunities should be treated.">
                      <SettingsSelect
                        value={rule.severity}
                        onChange={(event) => onUpdate({ ...rule, severity: event.target.value as RuleSeverity })}
                      >
                        {ruleSeverities.map((severity) => (
                          <option key={severity} value={severity}>
                            {severity}
                          </option>
                        ))}
                      </SettingsSelect>
                    </SettingsRow>
                    <SettingsRow title="Action" description="What the app should do when this rule triggers.">
                      <SettingsSelect
                        value={rule.action}
                        onChange={(event) => onUpdate({ ...rule, action: event.target.value as RuleAction })}
                        className="max-w-72"
                      >
                        {ruleActions.map((action) => (
                          <option key={action} value={action}>
                            {action}
                          </option>
                        ))}
                      </SettingsSelect>
                    </SettingsRow>
                    <SettingsRow title="Priority" description="Lower numbers run earlier. Move buttons adjust this value.">
                      <div className="flex items-center gap-2">
                        <SettingsInput
                          type="number"
                          value={rule.priority}
                          onChange={(event) => onUpdate({ ...rule, priority: Number(event.target.value) })}
                          className="min-w-24 max-w-24"
                        />
                        <Button variant="ghost" size="icon" title="Move earlier" onClick={() => move(rule, -1)}>
                          <RefreshCcw className="h-4 w-4 -rotate-90" />
                        </Button>
                        <Button variant="ghost" size="icon" title="Move later" onClick={() => move(rule, 1)}>
                          <RefreshCcw className="h-4 w-4 rotate-90" />
                        </Button>
                      </div>
                    </SettingsRow>
                    <SettingsRow title="Condition" description="Comma-separated words or phrases that should trigger the rule.">
                      <Textarea
                        value={rule.condition}
                        onChange={(event) => onUpdate({ ...rule, condition: event.target.value })}
                        className="min-h-20 w-full sm:w-[420px]"
                      />
                    </SettingsRow>
                    <SettingsRow title="Delete rule" description="Remove this global rule from future evaluations.">
                      <Button variant="outline" size="sm" className="text-destructive" onClick={() => onDelete(rule.id)}>
                        <Trash2 className="h-4 w-4" />
                        Delete
                      </Button>
                    </SettingsRow>
                  </>
                ) : null}
              </SettingsPanel>
            );
          })}

          <SettingsPanel title="Rule test box">
            <SettingsRow title="Sample thread text" description="Paste sample text to see which global rules trigger.">
              <Textarea
                value={ruleTestText}
                onChange={(event) => onRuleTestText(event.target.value)}
                placeholder="Paste thread title, body, or community notes..."
                className="min-h-28 w-full sm:w-[420px]"
              />
            </SettingsRow>
            <SettingsRow
              title="Triggered rules"
              description={triggered.length ? `${triggered.length} matching rule${triggered.length === 1 ? "" : "s"}.` : "No rules triggered yet."}
            >
              <Badge tone={triggered.length ? "warning" : "success"}>{triggered.length} triggered</Badge>
            </SettingsRow>
            {triggered.map((item) => {
              const severity = "severity" in item.rule ? item.rule.severity : "warning";
              return (
                <SettingsRow key={item.rule.id} title={item.rule.name} description={item.reason}>
                  <Badge tone={severity === "block" ? "destructive" : severity === "warning" ? "warning" : "muted"}>
                    {severity}
                  </Badge>
                </SettingsRow>
              );
            })}
          </SettingsPanel>
        </div>
      </div>
    </div>
  );
}
