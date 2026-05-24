import { Search } from "lucide-react";
import type { Campaign } from "../../types";
import { CampaignIconAvatar } from "../campaign/campaign-icon";

export function SearchIdentityIcon({ campaign }: { campaign?: Campaign }) {
  return (
    <span className="relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border bg-muted text-muted-foreground">
      <Search className="h-4 w-4" />
      {campaign ? (
        <CampaignIconAvatar
          campaign={campaign}
          size="sm"
          className="absolute -bottom-1 -right-1 h-4 w-4 rounded-sm ring-2 ring-background"
        />
      ) : null}
    </span>
  );
}
