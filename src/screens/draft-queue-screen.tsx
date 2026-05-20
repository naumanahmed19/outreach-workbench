import { Check, Clipboard, ExternalLink } from "lucide-react";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Textarea } from "../components/ui/textarea";
import { SectionHeader } from "../components/layout/section-header";
import { statusTone } from "../lib/statusTone";
import type { Campaign, Draft, Opportunity } from "../types";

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
  return (
    <div className="flex h-full min-h-0 flex-col">
      <SectionHeader title="Draft Queue" description="Pending and approved drafts stay local until you copy or post manually." />
      <div className="scrollbar-soft min-h-0 flex-1 overflow-y-auto p-5">
        <div className="grid gap-3">
          {drafts.length ? (
            drafts.map((draft) => {
              const campaign = campaigns.find((item) => item.id === draft.campaignId);
              const opportunity = opportunities.find((item) => item.id === draft.opportunityId);
              return (
                <div key={draft.id} className="rounded-md border bg-card p-4">
                  <div className="mb-3 flex items-start justify-between gap-3">
                    <div>
                      <div className="font-medium">{draft.threadTitle}</div>
                      <div className="mt-1 text-sm text-muted-foreground">
                        {campaign?.name || "Unknown campaign"} - {new Date(draft.createdAt).toLocaleString()}
                      </div>
                    </div>
                    <Badge tone={statusTone(draft.status)}>{draft.status}</Badge>
                  </div>
                  <Textarea
                    value={draft.draftText}
                    onChange={(event) => onUpdate(draft, event.target.value)}
                    className="min-h-28 bg-white leading-6"
                  />
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button variant="outline" onClick={() => onApprove(draft)}>
                      <Check className="h-4 w-4" />
                      Approve
                    </Button>
                    <Button variant="outline" onClick={() => onCopy(draft)}>
                      <Clipboard className="h-4 w-4" />
                      Copy
                    </Button>
                    <Button onClick={() => onOpen(draft)} disabled={!opportunity}>
                      <ExternalLink className="h-4 w-4" />
                      {openLabel}
                    </Button>
                    <Button onClick={() => onPrepareReply(draft)} disabled={!opportunity}>
                      <ExternalLink className="h-4 w-4" />
                      Prepare manual reply
                    </Button>
                    <Button variant="outline" onClick={() => onManualPosted(draft)}>
                      <Check className="h-4 w-4" />
                      Mark manually posted
                    </Button>
                  </div>
                </div>
              );
            })
          ) : (
            <div className="rounded-md border bg-card p-8 text-center text-sm text-muted-foreground">
              Drafts appear here after reviewing a thread.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
