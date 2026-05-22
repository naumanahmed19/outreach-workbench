import { AlertTriangle, Bot, Check } from "lucide-react";
import { cn } from "../../lib/utils";
import type { CampaignAssistantTaskStatus } from "../../types";

export function AssistantTaskIndicator({
  status,
  className,
}: {
  status: CampaignAssistantTaskStatus;
  className?: string;
}) {
  if (status === "running") {
    return (
      <span
        className={cn(
          "relative flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-600",
          className,
        )}
        title="AI is working"
        aria-label="AI is working"
      >
        <span className="absolute inset-0 rounded-full bg-blue-400/25 animate-ping" />
        <span className="absolute inset-0 rounded-full border border-blue-200" />
        <Bot className="relative h-3 w-3 animate-pulse" aria-hidden="true" />
      </span>
    );
  }

  if (status === "error") {
    return <AlertTriangle className={cn("h-3.5 w-3.5 shrink-0 text-destructive", className)} />;
  }

  return <Check className={cn("h-3.5 w-3.5 shrink-0 text-emerald-600", className)} />;
}
