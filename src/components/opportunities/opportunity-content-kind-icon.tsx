import { FileText, MessageSquareText } from "lucide-react";
import { normalizeOpportunityContentKind } from "../../lib/facebookCapture";
import { cn } from "../../lib/utils";
import type { OpportunityContentKind } from "../../types";

export function OpportunityContentKindIcon({
  contentKind,
  compact = false,
}: {
  contentKind?: OpportunityContentKind;
  compact?: boolean;
}) {
  const kind = normalizeOpportunityContentKind(contentKind);
  const isComment = kind === "comment";
  const Icon = isComment ? MessageSquareText : FileText;
  const label = isComment ? "Comment" : "Post";

  return (
    <span
      aria-label={label}
      title={label}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-md ring-1",
        compact ? "h-4 w-4" : "h-5 w-5",
        isComment
          ? "bg-sky-50 text-sky-700 ring-sky-200"
          : "bg-zinc-50 text-zinc-700 ring-zinc-200",
      )}
    >
      <Icon className={compact ? "h-3 w-3" : "h-3.5 w-3.5"} />
    </span>
  );
}
