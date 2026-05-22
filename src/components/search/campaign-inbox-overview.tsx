import { BarChart3, CalendarClock, ChevronRight, Loader2, Pencil, RefreshCcw, Search, Target } from "lucide-react";
import type { SavedSearchGroup } from "../../lib/searchRuns";
import { sourceLabels, sourceTargetLabels } from "../../lib/sourceTargets";
import type { Campaign } from "../../types";
import { CampaignIconAvatar } from "../campaign/campaign-icon";
import { SourceIcon } from "../opportunities/source-icon";
import { Button } from "../ui/button";

function formatCount(value: number) {
  return value.toLocaleString();
}

function formatCheckedAt(value?: string) {
  if (!value) return "Not checked";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not checked";
  return date.toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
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

export function CampaignInboxOverview({
  campaign,
  visibleCount,
  totalCount,
  savedSearches,
  checkCount,
  isSyncing,
  syncDisabled,
  onSyncAll,
  onEditCampaign,
  onSelectSavedSearch,
}: {
  campaign?: Campaign;
  visibleCount: number;
  totalCount: number;
  savedSearches: SavedSearchGroup[];
  checkCount: number;
  isSyncing?: boolean;
  syncDisabled?: boolean;
  onSyncAll: () => void;
  onEditCampaign: () => void;
  onSelectSavedSearch: (searchId: string) => void;
}) {
  const targetLabels = sourceTargetLabels(campaign).slice(0, 6);
  const enabledSources = campaign?.enabledSearchSources || [];
  const recentSearches = savedSearches.slice(0, 4);

  return (
    <div className="flex min-h-full justify-center p-5">
      <div className="w-full max-w-xl">
        <div className="overflow-hidden rounded-md border bg-white">
          <div className="border-b p-4">
            <div className="flex min-w-0 items-start justify-between gap-3">
              <div className="flex min-w-0 flex-1 items-start gap-3">
                {campaign ? <CampaignIconAvatar campaign={campaign} size="sm" className="h-9 w-9 rounded-md" /> : null}
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-semibold">{campaign?.name || "Campaign"}</h2>
                  <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-6 text-muted-foreground">
                    {campaign?.description || campaign?.targetAudience || "Campaign-wide inbox"}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={onEditCampaign}
                  disabled={!campaign}
                  title="Edit campaign setup"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Edit
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={onSyncAll}
                  disabled={syncDisabled || isSyncing || !savedSearches.length}
                  title="Check every saved search in this campaign and add only new thread URLs."
                >
                  {isSyncing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCcw className="h-3.5 w-3.5" />}
                  {isSyncing ? "Syncing" : "Sync all"}
                </Button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 divide-x border-b sm:grid-cols-4">
            <StatCell label="Visible" value={formatCount(visibleCount)} helper="after filters" />
            <StatCell label="Saved" value={formatCount(totalCount)} helper="campaign" />
            <StatCell label="Saved searches" value={formatCount(savedSearches.length)} helper="campaign" />
            <StatCell label="Checks" value={formatCount(checkCount)} helper="total" />
          </div>

          <div className="grid gap-5 p-4">
            <section className="grid gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                <Search className="h-3.5 w-3.5 text-muted-foreground" />
                <span>Saved searches</span>
              </div>
              {recentSearches.length ? (
                <div className="grid gap-2">
                  {recentSearches.map((search) => (
                    <button
                      key={search.id}
                      type="button"
                      title={search.originalPrompt}
                      className="group grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-md border bg-white px-3 py-2.5 text-left text-xs transition hover:bg-muted/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      onClick={() => onSelectSavedSearch(search.id)}
                    >
                      <span className="grid min-w-0 gap-1">
                        <span className="line-clamp-2 break-words font-medium leading-5 text-foreground">
                          {search.originalPrompt}
                        </span>
                        <span className="flex min-w-0 flex-wrap items-center gap-2 text-muted-foreground">
                          <span>{formatCount(search.resultCount)} saved</span>
                          <span className="h-1 w-1 rounded-full bg-muted-foreground/40" />
                          <span>{search.runs.length} check{search.runs.length === 1 ? "" : "s"}</span>
                          <span className="h-1 w-1 rounded-full bg-muted-foreground/40" />
                          <span>{formatCheckedAt(search.lastCheckedAt)}</span>
                        </span>
                      </span>
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition group-hover:text-foreground">
                        <ChevronRight className="h-4 w-4" />
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-sm leading-6 text-muted-foreground">No saved searches yet.</p>
              )}
            </section>

            <section className="grid gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                <BarChart3 className="h-3.5 w-3.5 text-muted-foreground" />
                <span>Sources</span>
              </div>
              {enabledSources.length ? (
                <div className="flex flex-wrap gap-2">
                  {enabledSources.map((source) => (
                    <span key={source} className="inline-flex max-w-full items-center gap-2 rounded-md border bg-muted/20 px-2 py-1 text-xs">
                      <SourceIcon source={sourceLabels[source] || source} compact />
                      <span className="truncate">{sourceLabels[source] || source}</span>
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-sm leading-6 text-muted-foreground">No sources enabled yet.</p>
              )}
            </section>

            <section className="grid gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                <Target className="h-3.5 w-3.5 text-muted-foreground" />
                <span>Targets</span>
              </div>
              {targetLabels.length ? (
                <div className="flex flex-wrap gap-2">
                  {targetLabels.map((target) => (
                    <span key={target} title={target} className="max-w-full truncate rounded-md border bg-muted/20 px-2 py-1 text-xs">
                      {target}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-sm leading-6 text-muted-foreground">No source targets configured yet.</p>
              )}
            </section>

            {savedSearches[0] ? (
              <section className="grid gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                  <CalendarClock className="h-3.5 w-3.5 text-muted-foreground" />
                  <span>Latest check</span>
                </div>
                <p className="text-sm leading-6 text-muted-foreground">
                  {formatCheckedAt(savedSearches[0].lastCheckedAt)} from {savedSearches[0].originalPrompt}.
                </p>
              </section>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
