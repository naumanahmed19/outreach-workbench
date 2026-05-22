import type { OpportunityRelevance } from "../../types";
import { normalizeRelevance } from "../../lib/opportunityScoring";
import { cn } from "../../lib/utils";

function scoreToneClass(score: number) {
  if (score >= 75) return "bg-emerald-500";
  if (score >= 55) return "bg-amber-500";
  return "bg-red-500";
}

function SignalList({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;

  return (
    <div>
      <div className="text-[11px] font-medium uppercase tracking-normal text-muted-foreground">{title}</div>
      <div className="mt-1 flex flex-wrap gap-1.5">
        {items.map((item) => (
          <span key={item} className="max-w-full truncate rounded-md bg-muted px-2 py-1 text-xs text-muted-foreground">
            {item}
          </span>
        ))}
      </div>
    </div>
  );
}

export function OpportunityRelevanceMatrix({
  relevance,
  fitScore,
  riskScore,
}: {
  relevance?: OpportunityRelevance;
  fitScore: number;
  riskScore: number;
}) {
  const normalized = normalizeRelevance(relevance, { fitScore, riskScore });

  return (
    <div className="grid gap-3">
      <div>
        <div className="text-xs font-medium uppercase tracking-normal text-muted-foreground">Relevancy matrix</div>
        <div className="mt-2 grid gap-2">
          {normalized.dimensions.map((item) => (
            <div key={item.key} className="grid grid-cols-[92px_minmax(0,1fr)_34px] items-center gap-2 text-xs">
              <span className="truncate font-medium text-foreground">{item.label}</span>
              <span className="min-w-0">
                <span className="block h-1.5 overflow-hidden rounded-full bg-muted">
                  <span
                    className={cn("block h-full rounded-full", scoreToneClass(item.score))}
                    style={{ width: `${item.score}%` }}
                  />
                </span>
                <span className="mt-1 block truncate text-muted-foreground" title={item.evidence}>
                  {item.evidence}
                </span>
              </span>
              <span className="text-right font-semibold tabular-nums">{item.score}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="grid gap-3 border-t pt-3">
        <SignalList title="Matched signals" items={normalized.positiveSignals} />
        <SignalList title="Concerns" items={normalized.concerns} />
      </div>
    </div>
  );
}
