import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Bug,
  Check,
  Clipboard,
  ExternalLink,
  Link,
  Loader2,
  MessageSquareText,
  RefreshCcw,
  SendHorizontal,
  X,
} from "lucide-react";
import { draftModeOptions } from "../../data/draftModes";
import type { CampaignReplyTemplate, Draft, DraftMode, LocalLeadProfile, Opportunity } from "../../types";
import { WorkbenchComposer } from "../composer/workbench-composer";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Select } from "../ui/select";
import { OpportunityAiAnalysisNotice } from "./opportunity-ai-analysis-notice";
import { analysisStatusDescription, OpportunityAnalysisBadge, RiskBadge } from "./opportunity-badges";
import { OpportunityContentKindIcon } from "./opportunity-content-kind-icon";
import { LocalLeadDetailPanel } from "./local-lead-detail-panel";
import { OpportunityRelevanceMatrix } from "./opportunity-relevance-matrix";
import { SourceIcon } from "./source-icon";

type ThreadDetailProps = {
  opportunity: Opportunity;
  localLeadProfile?: LocalLeadProfile;
  content?: string;
  draft?: Draft;
  isDrafting: boolean;
  draftError?: string;
  urlSeen: boolean;
  duplicateWording: boolean;
  linkUsedToday: boolean;
  replyTemplates: CampaignReplyTemplate[];
  onDraftMode: (mode: DraftMode) => void;
  onDraftTemplate: (templateId: string) => void;
  onApprove: () => void;
  onUpdateDraft: (draftText: string) => void;
  onManualPosted: () => void;
  onCopyUrl: () => void;
  onCopy: () => void;
  onCopyPayload: (mode: DraftMode, templateId?: string) => void | Promise<void>;
  onStartAiAnalysis?: (opportunity: Opportunity) => void;
  onPrepareReply: () => void;
  onOpen: () => void;
  onClose: () => void;
  openLabel: string;
};

function draftStatusTone(status: string) {
  if (status === "approved" || status === "copied" || status === "opened" || status === "manual_posted") {
    return "success";
  }
  if (status === "skipped" || status === "archived") return "warning";
  return "muted";
}

function normalizeComparableText(value: string) {
  return value
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function textOverlapRatio(a: string, b: string) {
  const aWords = new Set(normalizeComparableText(a).split(" ").filter(Boolean));
  const bWords = normalizeComparableText(b).split(" ").filter(Boolean);
  if (!aWords.size || !bWords.length) return 0;
  const overlap = bWords.filter((word) => aWords.has(word)).length;
  return overlap / bWords.length;
}

function snapshotAddsContext(content: string | undefined, summary: string) {
  if (!content) return false;
  const normalizedContent = normalizeComparableText(content);
  const normalizedSummary = normalizeComparableText(summary);
  if (!normalizedContent || !normalizedSummary) return false;
  if (normalizedContent === normalizedSummary) return false;
  if (normalizedSummary.includes(normalizedContent)) return false;
  if (normalizedContent.includes(normalizedSummary) && normalizedContent.length < normalizedSummary.length + 160) return false;
  return textOverlapRatio(summary, content) < 0.85 || normalizedContent.length > normalizedSummary.length + 220;
}

function DetailMetric({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="bg-transparent px-3 py-2">
      <div className="text-[11px] font-medium uppercase tracking-normal text-muted-foreground">{label}</div>
      <div className="mt-1 text-sm font-semibold">{value}</div>
    </div>
  );
}

function threadUrlLabel(url: string) {
  try {
    const parsed = new URL(url);
    const path = parsed.pathname.replace(/\/$/, "");
    const compactPath = path && path !== "/" ? path.split("/").filter(Boolean).slice(0, 2).join("/") : "";
    return compactPath ? `${parsed.hostname}/${compactPath}` : parsed.hostname;
  } catch {
    return "Thread URL";
  }
}

function CopyableThreadUrl({ url, onCopyUrl }: { url: string; onCopyUrl: () => void }) {
  return (
    <button
      type="button"
      className="mt-1 inline-flex max-w-full items-center gap-1.5 rounded-sm text-xs text-muted-foreground transition hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      title="Copy thread URL"
      aria-label="Copy thread URL"
      onClick={onCopyUrl}
    >
      <Link className="h-3.5 w-3.5 shrink-0" />
      <span className="min-w-0 truncate">{threadUrlLabel(url)}</span>
      <Clipboard className="h-3.5 w-3.5 shrink-0" />
    </button>
  );
}

function ThreadAlerts({
  opportunity,
  urlSeen,
  duplicateWording,
  linkUsedToday,
}: Pick<ThreadDetailProps, "opportunity" | "urlSeen" | "duplicateWording" | "linkUsedToday">) {
  const alerts = [
    urlSeen ? "URL already appears in history" : "",
    duplicateWording ? "Draft wording looks similar to previous wording" : "",
    linkUsedToday ? "A campaign link has already been used today" : "",
    opportunity.riskLabel === "high" ? "High risk thread: use manual review or no-link reply" : "",
  ].filter(Boolean);

  if (!alerts.length) return null;

  return (
    <div className="mb-4 grid gap-2">
      {alerts.map((alert) => (
        <div
          key={alert}
          className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
        >
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span className="leading-5">{alert}</span>
        </div>
      ))}
    </div>
  );
}

function OpportunityContext({ opportunity, content }: { opportunity: Opportunity; content?: string }) {
  const showSnapshot = snapshotAddsContext(content, opportunity.summary);

  return (
    <div className="grid gap-3 text-sm">
      <section className="rounded-md border bg-card p-3">
        <div className="flex items-center justify-between gap-3">
          <div className="text-sm font-medium">Summary</div>
          <OpportunityAnalysisBadge opportunity={opportunity} />
        </div>
        {opportunity.analysisStatus === "pending_ai" || opportunity.analysisStatus === "analyzing_ai" ? (
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            {analysisStatusDescription(opportunity.analysisStatus, opportunity.analysisError)}
          </p>
        ) : null}
        <p className="mt-1 leading-6 text-muted-foreground">{opportunity.summary}</p>
        <div className="mt-3 grid gap-3 border-t pt-3">
          <div>
            <div className="text-xs font-medium uppercase tracking-normal text-muted-foreground">Match reason</div>
            <p className="mt-1 leading-6 text-muted-foreground">{opportunity.matchReason}</p>
          </div>
          <OpportunityRelevanceMatrix
            relevance={opportunity.relevance}
            fitScore={opportunity.fitScore}
            riskScore={opportunity.riskScore}
          />
          <div>
            <div className="text-xs font-medium uppercase tracking-normal text-muted-foreground">Suggested action</div>
            <p className="mt-1 leading-6 text-muted-foreground">{opportunity.suggestedAction}</p>
          </div>
        </div>
      </section>

      {showSnapshot ? (
        <section className="pt-1">
          <div className="text-sm font-medium">Captured thread text</div>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-muted-foreground">
            {content}
          </p>
        </section>
      ) : null}
    </div>
  );
}

type DraftStyleValue = `mode:${DraftMode}` | `template:${string}`;

function draftStyleMode(value: DraftStyleValue): DraftMode {
  return value.startsWith("mode:") ? (value.slice(5) as DraftMode) : "helpful";
}

function draftStyleTemplateId(value: DraftStyleValue) {
  return value.startsWith("template:") ? value.slice(9) : undefined;
}

function DraftModeSelect({
  value,
  replyTemplates,
  disabled,
  onChange,
}: {
  value: DraftStyleValue;
  replyTemplates: CampaignReplyTemplate[];
  disabled: boolean;
  onChange: (style: DraftStyleValue) => void;
}) {
  return (
    <span className="flex items-center gap-1.5">
      <MessageSquareText className="h-4 w-4 text-muted-foreground" />
      <Select
        aria-label="Draft reply style"
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value as DraftStyleValue)}
        className="h-8 w-[176px] min-w-0 border-0 bg-transparent px-1.5 text-xs shadow-none"
      >
        <optgroup label="Built-in">
          {draftModeOptions.map((option) => (
            <option key={option.mode} value={`mode:${option.mode}`}>
              {option.label}
            </option>
          ))}
        </optgroup>
        {replyTemplates.length ? (
          <optgroup label="Campaign templates">
            {replyTemplates.map((template) => (
              <option key={template.id} value={`template:${template.id}`}>
                {template.name}
              </option>
            ))}
          </optgroup>
        ) : null}
      </Select>
    </span>
  );
}

function DraftReplyPanel({
  draft,
  isDrafting,
  draftError,
  replyTemplates,
  onDraftMode,
  onDraftTemplate,
  onApprove,
  onUpdateDraft,
  onManualPosted,
  onCopyUrl,
  onCopy,
  onCopyPayload,
  onPrepareReply,
  onOpen,
  openLabel,
}: Pick<
  ThreadDetailProps,
  | "draft"
  | "isDrafting"
  | "draftError"
  | "replyTemplates"
  | "onDraftMode"
  | "onDraftTemplate"
  | "onApprove"
  | "onUpdateDraft"
  | "onManualPosted"
  | "onCopyUrl"
  | "onCopy"
  | "onCopyPayload"
  | "onPrepareReply"
  | "onOpen"
  | "openLabel"
>) {
  const [selectedDraftStyle, setSelectedDraftStyle] = useState<DraftStyleValue>("mode:helpful");
  const [payloadCopied, setPayloadCopied] = useState(false);
  const selectedTemplateId = draftStyleTemplateId(selectedDraftStyle);
  const selectedTemplate = selectedTemplateId
    ? replyTemplates.find((template) => template.id === selectedTemplateId)
    : undefined;
  const selectedDraftMode = draftStyleMode(selectedDraftStyle);
  const selectedDraftOption = draftModeOptions.find((option) => option.mode === selectedDraftMode) || draftModeOptions[0];
  const selectedInstruction = selectedTemplate?.instruction || selectedDraftOption.instruction || "Create a helpful reply";
  const selectedLabel = selectedTemplate?.name || selectedDraftOption.label;

  useEffect(() => {
    setPayloadCopied(false);
  }, [selectedDraftStyle, draft?.id]);

  useEffect(() => {
    if (selectedTemplateId && !selectedTemplate) setSelectedDraftStyle("mode:helpful");
  }, [selectedTemplateId, selectedTemplate]);

  async function copySelectedPayload() {
    await onCopyPayload(selectedDraftMode, selectedTemplateId);
    setPayloadCopied(true);
    window.setTimeout(() => setPayloadCopied(false), 1600);
  }

  function regenerateSelectedDraft() {
    if (selectedTemplateId) {
      onDraftTemplate(selectedTemplateId);
      return;
    }
    onDraftMode(selectedDraftMode);
  }

  return (
    <div className="sticky bottom-0 z-10 mt-auto border-t bg-white/95 p-4 shadow-[0_-10px_24px_rgba(15,23,42,0.06)] backdrop-blur">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-medium">
          Draft reply
          {isDrafting ? <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" /> : null}
        </div>
        <div className="flex min-w-0 items-center gap-1.5">
          <Badge tone={draftError ? "destructive" : isDrafting ? "warning" : draft ? draftStatusTone(draft.status) : "muted"}>
            {draftError ? "draft failed" : isDrafting ? "drafting" : draft?.status || "not drafted"}
          </Badge>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            title="Approve draft"
            aria-label="Approve draft"
            disabled={!draft || isDrafting}
            onClick={onApprove}
          >
            <Check className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            title="Copy draft"
            aria-label="Copy draft"
            disabled={!draft || isDrafting}
            onClick={onCopy}
          >
            <Clipboard className="h-4 w-4" />
          </Button>
          <Button type="button" variant="ghost" size="icon" title="Copy URL" aria-label="Copy URL" onClick={onCopyUrl}>
            <Link className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            title="Prepare manual reply"
            aria-label="Prepare manual reply"
            onClick={onPrepareReply}
          >
            <MessageSquareText className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            title="Mark manually posted"
            aria-label="Mark manually posted"
            disabled={!draft || isDrafting}
            onClick={onManualPosted}
          >
            <SendHorizontal className="h-4 w-4" />
          </Button>
          <Button type="button" variant="ghost" size="icon" title={openLabel} aria-label={openLabel} onClick={onOpen}>
            <ExternalLink className="h-4 w-4" />
          </Button>
        </div>
      </div>
      {draftError ? (
        <div className="mb-2 flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span className="leading-5">
            <span className="font-medium">Draft generation failed. </span>
            {draftError}
          </span>
        </div>
      ) : null}
      <WorkbenchComposer
        readOnly={!draft}
        value={isDrafting ? "Drafting a reply..." : draft?.draftText || "Choose a reply style, then regenerate a draft."}
        onChange={onUpdateDraft}
        textareaClassName="max-h-44 min-h-32 leading-6"
        leftControls={
          <>
            <DraftModeSelect
              value={selectedDraftStyle}
              replyTemplates={replyTemplates}
              disabled={isDrafting}
              onChange={setSelectedDraftStyle}
            />
            <span className="hidden min-w-0 max-w-[240px] truncate text-xs text-muted-foreground sm:block">
              {selectedInstruction}
            </span>
          </>
        }
        rightControls={
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={isDrafting}
              className="h-8 w-8"
              title="Copy LLM payload"
              aria-label="Copy LLM payload"
              onClick={copySelectedPayload}
            >
              {payloadCopied ? <Check className="h-4 w-4 text-emerald-600" /> : <Bug className="h-4 w-4" />}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={isDrafting}
              className="h-8 w-8"
              title={`Regenerate ${selectedLabel.toLowerCase()} draft`}
              aria-label={`Regenerate ${selectedLabel.toLowerCase()} draft`}
              onClick={regenerateSelectedDraft}
            >
              {isDrafting ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCcw className="h-4 w-4" />}
            </Button>
          </div>
        }
      />
    </div>
  );
}

export function ThreadDetail({
  opportunity,
  localLeadProfile,
  content,
  draft,
  isDrafting,
  draftError,
  urlSeen,
  duplicateWording,
  linkUsedToday,
  replyTemplates,
  onDraftMode,
  onDraftTemplate,
  onApprove,
  onUpdateDraft,
  onManualPosted,
  onCopyUrl,
  onCopy,
  onCopyPayload,
  onStartAiAnalysis,
  onPrepareReply,
  onOpen,
  onClose,
  openLabel,
}: ThreadDetailProps) {
  return (
    <div className="flex min-h-full flex-col">
      <div className="p-5 pb-4">
        <div className="mb-3 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex min-w-0 items-start gap-2">
              <span className="mt-0.5 shrink-0">
                <SourceIcon source={opportunity.source} />
              </span>
              <span className="mt-0.5 shrink-0">
                <OpportunityContentKindIcon contentKind={opportunity.contentKind} />
              </span>
              <h2 className="min-w-0 text-base font-semibold leading-6">{opportunity.title}</h2>
            </div>
            <CopyableThreadUrl url={opportunity.url} onCopyUrl={onCopyUrl} />
          </div>
          <div className="flex items-center gap-2">
            <OpportunityAnalysisBadge opportunity={opportunity} />
            <RiskBadge label={opportunity.riskLabel} />
            <Button variant="ghost" size="icon" title="Hide thread detail" onClick={onClose}>
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <div className="mb-4 grid grid-cols-2 gap-2">
          <DetailMetric label="Source" value={opportunity.source} />
          <DetailMetric label="Type" value={(opportunity.contentKind || "post") === "comment" ? "Comment" : "Post"} />
          <DetailMetric label="Community" value={opportunity.community} />
          <DetailMetric label="Fit" value={opportunity.fitScore} />
          <DetailMetric label="Activity" value={opportunity.activityLabel} />
        </div>

        <ThreadAlerts
          opportunity={opportunity}
          urlSeen={urlSeen}
          duplicateWording={duplicateWording}
          linkUsedToday={linkUsedToday}
        />

        <OpportunityAiAnalysisNotice
          opportunity={opportunity}
          className="mb-4"
          onStartAiAnalysis={onStartAiAnalysis}
        />

        <LocalLeadDetailPanel profile={localLeadProfile} />

        <OpportunityContext opportunity={opportunity} content={content} />
      </div>

      <DraftReplyPanel
        draft={draft}
        isDrafting={isDrafting}
        draftError={draftError}
        replyTemplates={replyTemplates}
        onDraftMode={onDraftMode}
        onDraftTemplate={onDraftTemplate}
        onApprove={onApprove}
        onUpdateDraft={onUpdateDraft}
        onManualPosted={onManualPosted}
        onCopyUrl={onCopyUrl}
        onCopy={onCopy}
        onCopyPayload={onCopyPayload}
        onPrepareReply={onPrepareReply}
        onOpen={onOpen}
        openLabel={openLabel}
      />
    </div>
  );
}
