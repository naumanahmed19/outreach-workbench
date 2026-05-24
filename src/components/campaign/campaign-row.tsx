import type { ReactNode } from "react";
import { CampaignIconAvatar } from "./campaign-icon";
import { cn } from "../../lib/utils";
import type { Campaign } from "../../types";

export function CampaignRow({
  campaign,
  meta,
  sourceSummary,
  action,
  children,
  className,
  onSelect,
}: {
  campaign: Pick<Campaign, "name" | "iconUrl" | "websiteUrl" | "allowedLinks">;
  meta?: ReactNode;
  sourceSummary?: ReactNode;
  action?: ReactNode;
  children?: ReactNode;
  className?: string;
  onSelect: () => void;
}) {
  return (
    <div className={cn("min-w-0 border-b py-4", className)}>
      <div className="flex min-w-0 items-start gap-3">
        <button
          type="button"
          className="flex min-w-0 flex-1 items-start gap-3 overflow-hidden rounded-md text-left outline-none transition hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          onClick={onSelect}
        >
          <CampaignIconAvatar campaign={campaign} size="md" className="mt-0.5" />
          <span className="grid min-w-0 flex-1 gap-1 overflow-hidden">
            <span className="min-w-0 truncate text-sm font-semibold">{campaign.name}</span>
            {meta ? (
              <span className="flex min-w-0 max-w-full flex-wrap gap-x-2 gap-y-1 overflow-hidden text-xs text-muted-foreground">
                {meta}
              </span>
            ) : null}
            {sourceSummary ? (
              <span className="min-w-0 truncate text-xs text-muted-foreground">{sourceSummary}</span>
            ) : null}
          </span>
        </button>
        {action}
      </div>
      {children}
    </div>
  );
}
