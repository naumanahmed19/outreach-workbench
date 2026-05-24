import type { SearchRun } from "../types";

export function searchRunSavedSearchId(run: Pick<SearchRun, "id" | "savedSearchId">) {
  return run.savedSearchId || run.id;
}

export function searchRunLabel(run: Pick<{ originalPrompt: string; createdAt: string }, "originalPrompt" | "createdAt">) {
  const date = new Date(run.createdAt);
  const dateLabel = Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  return `${run.originalPrompt}${dateLabel ? ` - ${dateLabel}` : ""}`;
}

export interface SavedSearchGroup {
  id: string;
  campaignId: string;
  originalPrompt: string;
  searchSources?: SearchRun["searchSources"];
  syncOnStart: boolean;
  latestRun: SearchRun;
  runs: SearchRun[];
  resultCount: number;
  lastCheckedAt: string;
}

function searchRunResultCount(runs: SearchRun[]) {
  const matchedKeys = new Set(runs.flatMap((run) => run.matchedOpportunityKeys || []));
  return matchedKeys.size || runs.reduce((total, run) => total + run.resultCount, 0);
}

export function groupSearchRunsBySavedSearch(searchRuns: SearchRun[]) {
  const groups = new Map<string, SearchRun[]>();
  for (const run of searchRuns) {
    const id = searchRunSavedSearchId(run);
    const runs = groups.get(id) || [];
    runs.push(run);
    groups.set(id, runs);
  }

  return Array.from(groups.entries())
    .map(([id, runs]) => {
      const sortedRuns = [...runs].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      const latestRun = sortedRuns[0];
      return {
        id,
        campaignId: latestRun.campaignId,
        originalPrompt: latestRun.originalPrompt,
        searchSources: latestRun.searchSources,
        syncOnStart: sortedRuns.some((run) => run.syncOnStart === true),
        latestRun,
        runs: sortedRuns,
        resultCount: searchRunResultCount(sortedRuns),
        lastCheckedAt: latestRun.createdAt,
      };
    })
    .sort((a, b) => b.lastCheckedAt.localeCompare(a.lastCheckedAt));
}
