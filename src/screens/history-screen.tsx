import { Trash2 } from "lucide-react";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { SectionHeader } from "../components/layout/section-header";
import { statusTone } from "../lib/statusTone";
import type { Campaign, HistoryItem } from "../types";

export function HistoryScreen({
  history,
  campaign,
  onDelete,
  onClearCampaign,
}: {
  history: HistoryItem[];
  campaign?: Campaign;
  onDelete: (id: string) => void;
  onClearCampaign: () => void;
}) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <SectionHeader
        title="History"
        description={
          campaign
            ? `${campaign.name} history: reviewed, skipped, archived, copied, opened, and manually posted items.`
            : "Select a campaign to view its history."
        }
        action={
          <Button
            variant="outline"
            size="sm"
            title="Delete all history for this campaign"
            onClick={onClearCampaign}
            disabled={!history.length}
          >
            <Trash2 className="h-4 w-4" />
            Delete all
          </Button>
        }
      />
      <div className="scrollbar-soft min-h-0 flex-1 overflow-y-auto p-5">
        <div className="overflow-hidden rounded-md border bg-card">
          <div className="grid grid-cols-[150px_minmax(260px,1fr)_180px_48px] border-b bg-muted/60 px-3 py-2 text-xs font-semibold text-muted-foreground">
            <div>Action</div>
            <div>Thread</div>
            <div>Date</div>
            <div />
          </div>
          {history.length ? (
            history.map((item) => (
              <div
                key={item.id}
                className="grid grid-cols-[150px_minmax(260px,1fr)_180px_48px] items-center border-b px-3 py-3 text-sm last:border-b-0"
              >
                <div>
                  <Badge tone={statusTone(item.action)}>{item.action}</Badge>
                </div>
                <div className="min-w-0">
                  <div className="truncate font-medium">{item.threadTitle}</div>
                  {item.wording ? <div className="mt-1 truncate text-xs text-muted-foreground">{item.wording}</div> : null}
                </div>
                <div className="text-muted-foreground">{new Date(item.createdAt).toLocaleString()}</div>
                <div className="flex justify-end">
                  <Button variant="ghost" size="icon" title="Delete history item" onClick={() => onDelete(item.id)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ))
          ) : (
            <div className="px-3 py-10 text-center text-sm text-muted-foreground">
              No history for this campaign yet.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
