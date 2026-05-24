import { CalendarClock, Loader2, RefreshCcw, Search } from "lucide-react";
import type { SavedSearchGroup } from "../../lib/searchRuns";
import type { Campaign, SearchRun } from "../../types";
import { cn } from "../../lib/utils";
import { Button } from "../ui/button";
import { SearchIdentityIcon } from "./search-identity-icon";

function formatCount(value: number) {
  return value.toLocaleString();
}

function formatCheckedAt(value?: string) {
  if (!value) return "Not checked";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not checked";
  return date.toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

function uniqueLimited(values: string[], limit: number) {
  const seen = new Set<string>();
  const next: string[] = [];
  for (const value of values) {
    const trimmed = value.replace(/\s+/g, " ").trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    next.push(trimmed);
    if (next.length >= limit) break;
  }
  return next;
}

function StatCell({ label, value, helper }: { label: string; value: string; helper?: string }) {
  return (
    <div className="min-w-0 p-3">
      <div title={label} className="truncate text-xs text-muted-foreground">{label}</div>
      <div title={value} className="mt-1 truncate text-sm font-semibold tabular-nums">{value}</div>
      {helper ? <div title={helper} className="mt-0.5 truncate text-[11px] text-muted-foreground">{helper}</div> : null}
    </div>
  );
}

export function SavedSearchOverview({
  campaign,
  latestRun,
  savedSearch,
  visibleCount,
  totalCount,
  isSyncing,
  syncDisabled,
  syncOnStart,
  onSyncSearch,
  onToggleSyncOnStart,
}: {
  campaign?: Campaign;
  latestRun?: SearchRun;
  savedSearch?: SavedSearchGroup;
  visibleCount: number;
  totalCount: number;
  isSyncing?: boolean;
  syncDisabled?: boolean;
  syncOnStart?: boolean;
  onSyncSearch: () => void;
  onToggleSyncOnStart: (enabled: boolean) => void;
}) {
  const prompt = latestRun?.originalPrompt.trim() || savedSearch?.originalPrompt || "Saved search";
  const queries = uniqueLimited(latestRun?.generatedQueries || [], 8);
  const checkCount = savedSearch?.runs.length || (latestRun ? 1 : 0);

  return (
    <div className="min-h-full w-full bg-background">
      <div className="px-5 py-4">
        <div className="flex min-w-0 items-start justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <SearchIdentityIcon campaign={campaign} />
            <div className="min-w-0">
              <h2 className="text-sm font-semibold">Search details</h2>
              <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-6 text-muted-foreground">
                {prompt}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className={cn(
                "shrink-0",
                syncOnStart && "border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100",
              )}
              onClick={() => onToggleSyncOnStart(!syncOnStart)}
              disabled={!savedSearch}
              title={syncOnStart ? "Disable checking this saved search when the app starts." : "Check this saved search when the app starts."}
            >
              <CalendarClock className="h-3.5 w-3.5" />
              {syncOnStart ? "Start on" : "Sync on start"}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="shrink-0"
              onClick={onSyncSearch}
              disabled={syncDisabled || isSyncing || !latestRun?.originalPrompt}
              title="Check this saved search and add only new thread URLs to this search inbox."
            >
              {isSyncing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCcw className="h-3.5 w-3.5" />}
              {isSyncing ? "Syncing" : "Sync this"}
            </Button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 divide-x border-y sm:grid-cols-4">
        <StatCell label="Visible" value={formatCount(visibleCount)} helper="after filters" />
        <StatCell label="Saved" value={formatCount(totalCount)} helper="this search" />
        <StatCell label="Checks" value={formatCount(checkCount)} helper="this search" />
        <StatCell label="Last check" value={formatCheckedAt(latestRun?.createdAt)} helper="latest" />
      </div>

      <div className="grid gap-5 px-5 py-5">
        <section className="grid gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
            <Search className="h-3.5 w-3.5 text-muted-foreground" />
            <span>Generated queries</span>
          </div>
          {queries.length ? (
            <div className="grid overflow-hidden rounded-md border">
              {queries.map((query, index) => (
                <div key={query} className={cn("min-w-0 px-3 py-2 text-xs leading-5", index > 0 && "border-t")}>
                  <div className="whitespace-pre-wrap break-words">{query}</div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm leading-6 text-muted-foreground">No generated queries saved for this search yet.</p>
          )}
        </section>

        {latestRun ? (
          <section className="grid gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
              <CalendarClock className="h-3.5 w-3.5 text-muted-foreground" />
              <span>Latest check</span>
            </div>
            <p className="text-sm leading-6 text-muted-foreground">
              {formatCheckedAt(latestRun.createdAt)} with {formatCount(latestRun.resultCount)} new saved result
              {latestRun.resultCount === 1 ? "" : "s"}.
            </p>
          </section>
        ) : null}
      </div>
    </div>
  );
}
