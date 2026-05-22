import type { Opportunity } from "../../types";
import { cn, scoreLabel } from "../../lib/utils";
import { Card } from "../ui/card";

type OpportunityMetricCardProps = Pick<Opportunity, "ageLabel" | "fitScore"> & {
  className?: string;
};

export function OpportunityMetricCard({ ageLabel, fitScore, className }: OpportunityMetricCardProps) {
  const label = scoreLabel(fitScore);

  return (
    <Card
      className={cn("w-[70px] overflow-hidden rounded-md border-border/70 bg-muted/20 text-center shadow-none", className)}
      aria-label={`Fit score ${fitScore}. ${label}. ${ageLabel}.`}
    >
      <div className="truncate border-b bg-background/60 px-2 py-1 text-[11px] font-medium leading-none text-muted-foreground tabular-nums">
        {ageLabel}
      </div>
      <div className="flex h-11 items-center justify-center px-2">
        <span className="block text-xl font-semibold leading-none tabular-nums">{fitScore}</span>
      </div>
      <div className="truncate border-t bg-background/60 px-2 py-1 text-[11px] font-medium leading-none text-muted-foreground">
        {label}
      </div>
    </Card>
  );
}
