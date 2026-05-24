import { Check, Clipboard, ExternalLink, MessageSquareText, Send } from "lucide-react";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Textarea } from "../components/ui/textarea";
import { SectionHeader } from "../components/layout/section-header";
import { OpportunityContentKindIcon } from "../components/opportunities/opportunity-content-kind-icon";
import { SourceIcon } from "../components/opportunities/source-icon";
import { statusTone } from "../lib/statusTone";
import type { Campaign, Draft, DraftStatus, Opportunity } from "../types";

const draftStatusOrder: Record<DraftStatus, number> = {
  pending: 0,
  approved: 1,
  copied: 2,
  archived: 3,
};

function formatDraftDate(value: string) {
  return new Date(value).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function statusLabel(status: string) {
  return status.replace(/_/g, " ");
}

export function DraftQueueScreen({
  drafts,
  opportunities,
  campaigns,
  onCopy,
  onApprove,
  onUpdate,
  onManualPosted,
  onPrepareReply,
  openLabel,
  onOpen,
}: {
  drafts: Draft[];
  opportunities: Opportunity[];
  campaigns: Campaign[];
  onCopy: (draft: Draft) => void;
  onApprove: (draft: Draft) => void;
  onUpdate: (draft: Draft, draftText: string) => void;
  onManualPosted: (draft: Draft) => void;
  onPrepareReply: (draft: Draft) => void;
  openLabel: string;
  onOpen: (draft: Draft) => void;
}) {
  const pendingCount = drafts.filter((draft) => draft.status === "pending").length;
  const approvedCount = drafts.filter((draft) => draft.status === "approved").length;
  const copiedCount = drafts.filter((draft) => draft.status === "copied").length;
  const postedCount = drafts.filter((draft) => {
    const opportunity = opportunities.find((item) => item.id === draft.opportunityId);
    return opportunity?.status === "manual_posted";
  }).length;
  const sortedDrafts = [...drafts].sort((left, right) => {
    const statusDelta = draftStatusOrder[left.status] - draftStatusOrder[right.status];
    if (statusDelta !== 0) return statusDelta;
    return new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime();
  });

  return (
    <div className="flex h-full min-h-0 flex-col">
      <SectionHeader
        title="Draft Queue"
        description="Review, edit, copy, and track manual replies before posting."
        meta={
          <>
            <span>{drafts.length} total</span>
            <span>{pendingCount} pending</span>
            <span>{approvedCount} approved</span>
            <span>{copiedCount} copied</span>
            <span>{postedCount} posted</span>
          </>
        }
      />
      <div className="scrollbar-soft min-h-0 flex-1 overflow-y-auto p-5">
        <div className="mx-auto grid w-full max-w-[1120px] gap-4">
          {drafts.length ? (
            sortedDrafts.map((draft) => {
              const campaign = campaigns.find((item) => item.id === draft.campaignId);
              const opportunity = opportunities.find((item) => item.id === draft.opportunityId);
              const isPosted = opportunity?.status === "manual_posted";
              return (
                <article key={draft.id} className="overflow-hidden rounded-md border bg-card">
                  <div className="grid gap-4 p-4 lg:grid-cols-[minmax(260px,0.42fr)_minmax(360px,0.58fr)]">
                    <div className="min-w-0 space-y-3">
                      <div className="flex items-start gap-2">
                        <div className="mt-0.5 flex shrink-0 items-center gap-1">
                          <SourceIcon source={opportunity?.source} />
                          <OpportunityContentKindIcon contentKind={opportunity?.contentKind} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="line-clamp-2 text-sm font-semibold leading-5">{draft.threadTitle}</div>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                            <span className="truncate">{campaign?.name || "Unknown campaign"}</span>
                            {opportunity?.community ? (
                              <>
                                <span>-</span>
                                <span className="truncate">{opportunity.community}</span>
                              </>
                            ) : null}
                          </div>
                        </div>
                        <Badge tone={isPosted ? "success" : statusTone(draft.status)}>{isPosted ? "posted" : statusLabel(draft.status)}</Badge>
                      </div>

                      {opportunity ? (
                        <div className="grid gap-2 rounded-md bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
                          <div className="flex flex-wrap items-center gap-2">
                            <span>{opportunity.ageLabel}</span>
                            <span>-</span>
                            <span>{opportunity.activityLabel}</span>
                            <span>-</span>
                            <span>{opportunity.fitScore} fit</span>
                            <span>-</span>
                            <span>{opportunity.riskLabel} risk</span>
                          </div>
                          <div className="line-clamp-3 leading-5">{opportunity.summary}</div>
                        </div>
                      ) : (
                        <div className="rounded-md bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
                          Original opportunity is no longer available.
                        </div>
                      )}

                      <div className="grid gap-1 text-xs text-muted-foreground">
                        <div>Created {formatDraftDate(draft.createdAt)}</div>
                        <div>Updated {formatDraftDate(draft.updatedAt)}</div>
                      </div>
                    </div>

                    <div className="min-w-0 space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-sm font-medium">Draft reply</div>
                          <div className="mt-0.5 truncate text-xs text-muted-foreground">
                            Edits return the draft to pending.
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <Button variant="ghost" size="icon" title="Approve draft" aria-label="Approve draft" onClick={() => onApprove(draft)}>
                            <Check className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="icon" title="Copy draft" aria-label="Copy draft" onClick={() => onCopy(draft)}>
                            <Clipboard className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            title={openLabel}
                            aria-label={openLabel}
                            onClick={() => onOpen(draft)}
                            disabled={!opportunity}
                          >
                            <ExternalLink className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                      <Textarea
                        value={draft.draftText}
                        onChange={(event) => onUpdate(draft, event.target.value)}
                        className="min-h-36 bg-background leading-6"
                      />
                      <div className="flex flex-wrap justify-end gap-2">
                        <Button variant="outline" size="sm" onClick={() => onPrepareReply(draft)} disabled={!opportunity}>
                          <MessageSquareText className="h-4 w-4" />
                          Prepare reply
                        </Button>
                        <Button size="sm" onClick={() => onManualPosted(draft)}>
                          <Send className="h-4 w-4" />
                          Mark posted
                        </Button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })
          ) : (
            <div className="rounded-md border bg-card px-4 py-12 text-center">
              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-md bg-muted text-muted-foreground">
                <MessageSquareText className="h-5 w-5" />
              </div>
              <div className="mt-3 text-sm font-medium">No drafts yet</div>
              <div className="mt-1 text-sm text-muted-foreground">
                Drafts appear here after you generate a reply from an opportunity.
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
