import { Bug } from "lucide-react";
import type { SearchRun } from "../../types";
import { formatPipelineLogs } from "../../data/searchTrace";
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
import { AgentTracePanel } from "./agent-trace-panel";

async function copyText(text: string) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.style.position = "fixed";
  textarea.style.left = "-9999px";
  document.body.appendChild(textarea);
  textarea.focus();
  textarea.select();
  document.execCommand("copy");
  document.body.removeChild(textarea);
}

export function SearchRunDebugDialog({
  run,
  open,
  onOpenChange,
}: {
  run?: SearchRun;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const trace = run?.debugTrace || [];
  const title = run?.originalPrompt || "Search run";

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="max-w-4xl gap-3">
        <AlertDialogHeader>
          <AlertDialogTitle className="flex min-w-0 items-center gap-2">
            <Bug className="h-4 w-4 shrink-0 text-muted-foreground" />
            <span className="min-w-0 truncate">Search debug log</span>
          </AlertDialogTitle>
          <AlertDialogDescription className="line-clamp-2 break-words">
            {title}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {trace.length ? (
          <div className="max-h-[70vh] overflow-y-auto">
            <AgentTracePanel trace={trace} isRunning={false} onCopyText={copyText} />
          </div>
        ) : (
          <div className="rounded-md border bg-muted/30 p-3 text-sm text-muted-foreground">
            No debug log was saved for this run.
          </div>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel>Close</AlertDialogCancel>
          {trace.length ? (
            <Button
              type="button"
              variant="outline"
              className="inline-flex h-9 items-center justify-center rounded-md border bg-card px-3 text-sm font-medium transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              onClick={() => copyText(formatPipelineLogs(trace, false))}
            >
              Copy full log
            </Button>
          ) : null}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
