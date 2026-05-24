import { Inbox, Plus } from "lucide-react";

import { Button } from "../ui/button";

export function CampaignEmptyWelcome({ onCreateCampaign }: { onCreateCampaign: () => void }) {
  return (
    <div className="flex h-full min-h-0 items-center justify-center px-6 py-10">
      <div className="grid max-w-md justify-items-center text-center">
        <span className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-md border bg-card text-muted-foreground">
          <Inbox className="h-5 w-5" aria-hidden="true" />
        </span>
        <h1 className="text-xl font-semibold">Welcome to Outreach Workbench</h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          Create your first campaign to define who you want to find, where to search, and how to review outreach
          opportunities.
        </p>
        <Button className="mt-5" onClick={onCreateCampaign}>
          <Plus className="h-4 w-4" />
          Start new campaign
        </Button>
      </div>
    </div>
  );
}
