import { useEffect, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import {
  AlertTriangle,
  Bot,
  Bug,
  Check,
  ChevronDown,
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
import { Field } from "../ui/field";
import { Select } from "../ui/select";
import { Textarea } from "../ui/textarea";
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
  onDraftMode: (mode: DraftMode, instruction?: string) => void;
  onDraftTemplate: (templateId: string, instruction?: string) => void;
  onApprove: () => void;
  onUpdateDraft: (draftText: string) => void;
  onManualPosted: () => void;
  onCopyUrl: () => void;
  onCopy: () => void;
  onCopyPayload: (mode: DraftMode, templateId?: string) => void | Promise<void>;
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

const draftPanelDefaultHeight = 236;
const draftPanelMinHeight = 220;
const draftPanelMaxHeight = 560;
const draftPanelViewportMaxRatio = 0.72;

function clampDraftPanelHeight(height: number, viewportHeight = draftPanelMaxHeight) {
  const viewportMaxHeight = Math.floor(viewportHeight * draftPanelViewportMaxRatio);
  const maxHeight = Math.max(draftPanelMinHeight, Math.min(draftPanelMaxHeight, viewportMaxHeight));
  return Math.min(maxHeight, Math.max(draftPanelMinHeight, height));
}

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
  const [regenerateOpen, setRegenerateOpen] = useState(false);
  const [regenerateInstruction, setRegenerateInstruction] = useState("");
  const [draftPanelHeight, setDraftPanelHeight] = useState(draftPanelDefaultHeight);
  const regeneratePromptId = `draft-regenerate-${selectedDraftStyle.replace(/[^a-z0-9_-]/gi, "-")}`;
  const selectedTemplateId = draftStyleTemplateId(selectedDraftStyle);
  const selectedTemplate = selectedTemplateId
    ? replyTemplates.find((template) => template.id === selectedTemplateId)
    : undefined;
  const selectedDraftMode = draftStyleMode(selectedDraftStyle);
  const selectedDraftOption = draftModeOptions.find((option) => option.mode === selectedDraftMode) || draftModeOptions[0];
  const selectedLabel = selectedTemplate?.name || selectedDraftOption.label;

  useEffect(() => {
    setPayloadCopied(false);
  }, [selectedDraftStyle, draft?.id]);

  useEffect(() => {
    setRegenerateInstruction("");
    setRegenerateOpen(false);
  }, [selectedDraftStyle, draft?.id]);

  useEffect(() => {
    if (selectedTemplateId && !selectedTemplate) setSelectedDraftStyle("mode:helpful");
  }, [selectedTemplateId, selectedTemplate]);

  async function copySelectedPayload() {
    await onCopyPayload(selectedDraftMode, selectedTemplateId);
    setPayloadCopied(true);
    window.setTimeout(() => setPayloadCopied(false), 1600);
  }

  function regenerateSelectedDraft(instruction?: string) {
    if (selectedTemplateId) {
      onDraftTemplate(selectedTemplateId, instruction);
      setRegenerateInstruction("");
      setRegenerateOpen(false);
      return;
    }
    onDraftMode(selectedDraftMode, instruction);
    setRegenerateInstruction("");
    setRegenerateOpen(false);
  }

  function resizeDraftPanel(nextHeight: number) {
    setDraftPanelHeight(clampDraftPanelHeight(nextHeight, window.innerHeight));
  }

  function startDraftPanelResize(event: ReactPointerEvent<HTMLButtonElement>) {
    event.preventDefault();
    const startY = event.clientY;
    const startHeight = draftPanelHeight;
    const previousCursor = document.body.style.cursor;
    const previousUserSelect = document.body.style.userSelect;

    document.body.style.cursor = "row-resize";
    document.body.style.userSelect = "none";

    function handlePointerMove(moveEvent: PointerEvent) {
      setDraftPanelHeight(clampDraftPanelHeight(startHeight + startY - moveEvent.clientY, window.innerHeight));
    }

    function stopDraftPanelResize() {
      document.body.style.cursor = previousCursor;
      document.body.style.userSelect = previousUserSelect;
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", stopDraftPanelResize);
      window.removeEventListener("pointercancel", stopDraftPanelResize);
    }

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", stopDraftPanelResize);
    window.addEventListener("pointercancel", stopDraftPanelResize);
  }

  function handleDraftPanelResizeKey(event: ReactKeyboardEvent<HTMLButtonElement>) {
    if (event.key === "ArrowUp") {
      event.preventDefault();
      resizeDraftPanel(draftPanelHeight + 24);
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      resizeDraftPanel(draftPanelHeight - 24);
      return;
    }
    if (event.key === "Home") {
      event.preventDefault();
      resizeDraftPanel(draftPanelMinHeight);
      return;
    }
    if (event.key === "End") {
      event.preventDefault();
      resizeDraftPanel(draftPanelMaxHeight);
    }
  }

  return (
    <div
      className="sticky bottom-0 z-10 mt-auto flex min-h-[220px] shrink-0 flex-col border-t bg-background/95 p-4 shadow-[0_-10px_24px_rgba(15,23,42,0.06)] backdrop-blur"
      style={{ height: draftPanelHeight }}
    >
      <button
        type="button"
        aria-label="Resize draft reply panel"
        className="group absolute inset-x-0 top-0 flex h-3 -translate-y-1/2 cursor-row-resize touch-none items-center justify-center focus-visible:outline-none"
        title="Resize draft reply panel"
        onDoubleClick={() => resizeDraftPanel(draftPanelDefaultHeight)}
        onKeyDown={handleDraftPanelResizeKey}
        onPointerDown={startDraftPanelResize}
      >
        <span className="h-1 w-12 rounded-full bg-border transition group-hover:bg-muted-foreground/40 group-focus-visible:bg-ring" />
      </button>
      <div className="mb-2 flex shrink-0 flex-wrap items-center justify-between gap-2">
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
        <div className="mb-2 flex shrink-0 items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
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
        className="flex min-h-0 flex-1 flex-col"
        textareaClassName="min-h-0 flex-1 resize-none leading-6"
        footerClassName="shrink-0"
        leftControls={
          <DraftModeSelect
            value={selectedDraftStyle}
            replyTemplates={replyTemplates}
            disabled={isDrafting}
            onChange={setSelectedDraftStyle}
          />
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
            <span className="inline-flex items-center rounded-md shadow-sm">
              <Button
                type="button"
                variant="outline"
                size="icon"
                disabled={isDrafting}
                className="h-7 w-7 rounded-r-none bg-card/90 text-muted-foreground hover:bg-muted hover:text-foreground"
                title={`Regenerate ${selectedLabel.toLowerCase()} draft`}
                aria-label={`Regenerate ${selectedLabel.toLowerCase()} draft`}
                onClick={() => regenerateSelectedDraft()}
              >
                {isDrafting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Bot className="h-3.5 w-3.5" />}
              </Button>
              <span className="relative -ml-px inline-flex">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  disabled={isDrafting}
                  className="h-7 w-7 rounded-l-none bg-card/90 text-muted-foreground hover:bg-muted hover:text-foreground"
                  title={`Regenerate ${selectedLabel.toLowerCase()} draft options`}
                  aria-label={`Regenerate ${selectedLabel.toLowerCase()} draft options`}
                  onClick={() => setRegenerateOpen(true)}
                >
                  <ChevronDown className="h-3.5 w-3.5" />
                </Button>
                {regenerateOpen ? (
                  <>
                    <button
                      type="button"
                      aria-label="Close regenerate draft options"
                      className="fixed inset-0 z-40 cursor-default bg-transparent"
                      onClick={() => setRegenerateOpen(false)}
                    />
                    <div className="absolute bottom-full right-0 z-50 mb-2 w-80 rounded-md border bg-popover p-3 text-sm text-popover-foreground shadow-lg outline-none">
                      <div className="grid gap-3">
                        <div className="grid gap-1">
                          <div className="text-sm font-medium text-foreground">
                            Regenerate {selectedLabel.toLowerCase()} draft
                          </div>
                          <div className="text-xs leading-5 text-muted-foreground">
                            Add a specific instruction for this regeneration.
                          </div>
                        </div>
                        <Field
                          label="Prompt"
                          hint="Leave blank to regenerate with the selected reply style."
                          className="text-sm"
                        >
                          <Textarea
                            id={regeneratePromptId}
                            value={regenerateInstruction}
                            onChange={(event) => setRegenerateInstruction(event.target.value)}
                            placeholder="Make it shorter, softer, more specific, or avoid mentioning..."
                            className="min-h-24 resize-none"
                          />
                        </Field>
                        <div className="flex justify-end">
                          <Button
                            type="button"
                            size="sm"
                            disabled={isDrafting}
                            onClick={() => regenerateSelectedDraft(regenerateInstruction)}
                          >
                            {isDrafting ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Bot className="h-3.5 w-3.5" />
                            )}
                            Regenerate
                          </Button>
                        </div>
                      </div>
                    </div>
                  </>
                ) : null}
              </span>
            </span>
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
