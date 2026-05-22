import { Bot } from "lucide-react";
import { providerLabel } from "../../lib/providerLabels";
import { nowIso } from "../../lib/utils";
import { useWorkbenchAppState, useWorkbenchUiField } from "../../store/workbenchStore";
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

export function StartAiAnalysisDialog() {
  const [state, setState] = useWorkbenchAppState();
  const [prompt, setPrompt] = useWorkbenchUiField("pendingAiAnalysisPrompt");
  const campaign = prompt ? state.campaigns.find((item) => item.id === prompt.campaignId) : undefined;
  const opportunityIdSet = new Set(prompt?.opportunityIds || []);
  const startableCount = prompt
    ? state.opportunities.filter(
        (opportunity) =>
          opportunityIdSet.has(opportunity.id) &&
          opportunity.analysisStatus !== "pending_ai" &&
          opportunity.analysisStatus !== "analyzing_ai" &&
          opportunity.analysisStatus !== "ai_complete",
      ).length
    : 0;
  const providerName = providerLabel(state.settings.provider);
  const modelName = state.settings.llmModel?.trim() || "default";
  const open = Boolean(prompt && startableCount);

  function close() {
    setPrompt(undefined);
  }

  function startAnalysis() {
    if (!prompt) return;
    const idSet = new Set(prompt.opportunityIds);
    const now = nowIso();
    setState((current) => ({
      ...current,
      opportunities: current.opportunities.map((opportunity) =>
        idSet.has(opportunity.id) &&
        opportunity.analysisStatus !== "pending_ai" &&
        opportunity.analysisStatus !== "analyzing_ai" &&
        opportunity.analysisStatus !== "ai_complete"
          ? {
              ...opportunity,
              analysisStatus: "pending_ai",
              analysisError: undefined,
              updatedAt: now,
            }
          : opportunity,
      ),
    }));
    close();
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) close();
      }}
    >
      <AlertDialogContent className="max-w-md gap-3">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-violet-200 bg-violet-50 text-violet-700">
            <Bot className="h-5 w-5" />
          </div>
          <AlertDialogHeader className="min-w-0 gap-1">
            <AlertDialogTitle>Start AI analysis?</AlertDialogTitle>
            <AlertDialogDescription className="text-xs leading-5">
              Let AI review the saved results after the fast local ranking. It will improve summaries, match reasons,
              and relevance signals.
            </AlertDialogDescription>
          </AlertDialogHeader>
        </div>
        <dl className="grid gap-2 rounded-md border bg-muted/30 p-3 text-xs">
          <div className="grid grid-cols-[5rem_minmax(0,1fr)] gap-3">
            <dt className="text-muted-foreground">Results</dt>
            <dd className="font-medium text-foreground">
              {startableCount} saved result{startableCount === 1 ? "" : "s"}
            </dd>
          </div>
          <div className="grid grid-cols-[5rem_minmax(0,1fr)] gap-3">
            <dt className="text-muted-foreground">Campaign</dt>
            <dd className="min-w-0 truncate font-medium text-foreground" title={campaign?.name || "This campaign"}>
              {campaign?.name || "This campaign"}
            </dd>
          </div>
          <div className="grid grid-cols-[5rem_minmax(0,1fr)] gap-3">
            <dt className="text-muted-foreground">Provider</dt>
            <dd className="min-w-0 truncate font-medium text-foreground" title={`${providerName} / ${modelName}`}>
              {providerName} / {modelName}
            </dd>
          </div>
        </dl>
        <AlertDialogFooter>
          <AlertDialogCancel>Not now</AlertDialogCancel>
          <Button onClick={startAnalysis}>
            <Bot className="h-4 w-4" />
            Start analysis
          </Button>
        </AlertDialogFooter>
        <p className="text-center text-[11px] leading-4 text-muted-foreground">
          This will use your AI provider tokens or credits.
        </p>
      </AlertDialogContent>
    </AlertDialog>
  );
}
