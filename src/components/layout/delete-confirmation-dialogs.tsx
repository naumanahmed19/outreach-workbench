import { Trash2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "../ui/alert-dialog";
import { Button } from "../ui/button";

export function DeleteConfirmationDialogs({
  searchRunOpen,
  onSearchRunOpenChange,
  searchPrompt,
  searchResultCount,
  searchDraftCount,
  onConfirmSearchRun,
  campaignOpen,
  onCampaignOpenChange,
  campaignName,
  campaignSearchCount,
  campaignResultCount,
  campaignDraftCount,
  campaignHistoryCount,
  onConfirmCampaign,
}: {
  searchRunOpen: boolean;
  onSearchRunOpenChange: (open: boolean) => void;
  searchPrompt?: string;
  searchResultCount: number;
  searchDraftCount: number;
  onConfirmSearchRun: () => void;
  campaignOpen: boolean;
  onCampaignOpenChange: (open: boolean) => void;
  campaignName?: string;
  campaignSearchCount: number;
  campaignResultCount: number;
  campaignDraftCount: number;
  campaignHistoryCount: number;
  onConfirmCampaign: () => void;
}) {
  return (
    <>
      <AlertDialog open={searchRunOpen} onOpenChange={onSearchRunOpenChange}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove saved search?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes the saved search{searchPrompt ? ` "${searchPrompt}"` : ""} and {searchResultCount} saved
              result{searchResultCount === 1 ? "" : "s"}
              {searchDraftCount ? `, including ${searchDraftCount} draft${searchDraftCount === 1 ? "" : "s"}` : ""}.
              History and link usage stay saved for duplicate checks.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <Button variant="destructive" onClick={onConfirmSearchRun}>
              <Trash2 className="h-4 w-4" />
              Remove saved search
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={campaignOpen} onOpenChange={onCampaignOpenChange}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete campaign?</AlertDialogTitle>
            <AlertDialogDescription>
              This will delete {campaignName ? `"${campaignName}"` : "this campaign"} and remove {campaignSearchCount} saved
              search{campaignSearchCount === 1 ? "" : "es"}, {campaignResultCount} saved result
              {campaignResultCount === 1 ? "" : "s"}
              {campaignDraftCount ? `, ${campaignDraftCount} draft${campaignDraftCount === 1 ? "" : "s"}` : ""}
              {campaignHistoryCount ? `, and ${campaignHistoryCount} history item${campaignHistoryCount === 1 ? "" : "s"}` : ""}.
              This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <Button variant="destructive" onClick={onConfirmCampaign}>
              <Trash2 className="h-4 w-4" />
              Delete campaign
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
