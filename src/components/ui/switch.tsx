import * as React from "react";
import { Check } from "lucide-react";
import { cn } from "../../lib/utils";

export function Switch({
  checked,
  onCheckedChange,
  label,
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={checked}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        "inline-flex h-7 items-center gap-2 rounded-md border px-2 text-xs font-medium transition",
        checked ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "bg-card text-muted-foreground",
      )}
    >
      <span
        className={cn(
          "flex h-4 w-4 items-center justify-center rounded-sm border",
          checked ? "border-emerald-300 bg-emerald-500 text-white" : "bg-white",
        )}
      >
        {checked ? <Check className="h-3 w-3" /> : null}
      </span>
      {label}
    </button>
  );
}
