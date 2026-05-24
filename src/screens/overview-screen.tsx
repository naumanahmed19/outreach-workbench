import type { ReactNode } from "react";
import { Inbox, type LucideIcon } from "lucide-react";

import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { CampaignEmptyWelcome } from "../components/campaign/campaign-empty-welcome";
import { CampaignRow } from "../components/campaign/campaign-row";
import { groupSearchRunsBySavedSearch, type SavedSearchGroup } from "../lib/searchRuns";
import { statusTone } from "../lib/statusTone";
import type { Campaign, Draft, Opportunity, SearchRun, SearchTraceItem } from "../types";

type SearchAttentionItem = {
  campaign?: Campaign;
  search: SavedSearchGroup;
  issue: string;
};

type PipelineStage = {
  key: string;
  label: string;
  statuses: Opportunity["status"][];
  barClassName: string;
  dotClassName: string;
};

const pipelineStages: PipelineStage[] = [
  {
    key: "new",
    label: "New",
    statuses: ["new"],
    barClassName: "bg-slate-400",
    dotClassName: "bg-slate-400",
  },
  {
    key: "reviewed",
    label: "Reviewed",
    statuses: ["reviewed", "opened"],
    barClassName: "bg-blue-500",
    dotClassName: "bg-blue-500",
  },
  {
    key: "drafted",
    label: "Drafted",
    statuses: ["drafted", "approved"],
    barClassName: "bg-violet-500",
    dotClassName: "bg-violet-500",
  },
  {
    key: "copied",
    label: "Copied",
    statuses: ["copied"],
    barClassName: "bg-cyan-500",
    dotClassName: "bg-cyan-500",
  },
  {
    key: "posted",
    label: "Posted",
    statuses: ["manual_posted"],
    barClassName: "bg-emerald-500",
    dotClassName: "bg-emerald-500",
  },
  {
    key: "skipped",
    label: "Skipped",
    statuses: ["skipped"],
    barClassName: "bg-amber-500",
    dotClassName: "bg-amber-500",
  },
  {
    key: "archived",
    label: "Archived",
    statuses: ["archived"],
    barClassName: "bg-zinc-400",
    dotClassName: "bg-zinc-400",
  },
];

function formatCount(value: number) {
  return value.toLocaleString();
}

function formatDate(value?: string) {
  if (!value) return "Never";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Never";
  return date.toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

function isToday(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return false;
  const now = new Date();
  return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth() && date.getDate() === now.getDate();
}

function isRecentActivity(value?: string) {
  if (!value) return false;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return false;
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
  return Date.now() - date.getTime() <= sevenDaysMs;
}

function statusLabel(status: string) {
  return status.replace(/_/g, " ");
}

const tinyBadgeClassName = "h-5 rounded px-1.5 text-[10px] leading-none";

function traceIssue(trace?: SearchTraceItem[]) {
  if (!trace?.length) return undefined;
  const problem = [...trace].reverse().find((event) => event.status === "error" || event.status === "warning");
  if (!problem) return undefined;
  return problem.detail || problem.title || "Needs review";
}

function byNewest<T extends { createdAt?: string; updatedAt?: string }>(left: T, right: T) {
  const rightDate = new Date(right.updatedAt || right.createdAt || "").getTime();
  const leftDate = new Date(left.updatedAt || left.createdAt || "").getTime();
  return (Number.isNaN(rightDate) ? 0 : rightDate) - (Number.isNaN(leftDate) ? 0 : leftDate);
}

function MetricCard({
  label,
  value,
  helper,
}: {
  label: string;
  value: number;
  helper: string;
}) {
  return (
    <div className="min-w-0 rounded-md border bg-card p-3">
      <div className="truncate text-sm font-medium text-foreground">{label}</div>
      <div className="mt-2 text-2xl font-semibold tabular-nums">{formatCount(value)}</div>
      <div className="mt-0.5 truncate text-xs text-muted-foreground">{helper}</div>
    </div>
  );
}

function EmptyState({
  title,
  description,
  icon: Icon = Inbox,
}: {
  title: string;
  description: string;
  icon?: LucideIcon;
}) {
  return (
    <div className="flex h-full min-h-[180px] flex-col items-center justify-center px-4 py-8 text-center">
      <span className="mb-3 inline-flex h-9 w-9 items-center justify-center text-muted-foreground">
        <Icon className="h-4 w-4" aria-hidden="true" />
      </span>
      <div className="text-base font-semibold">{title}</div>
      <div className="mt-1 text-sm text-muted-foreground">{description}</div>
    </div>
  );
}

function SectionTitle({
  title,
  helper,
  action,
}: {
  title: string;
  helper?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex min-w-0 items-center justify-between gap-3">
      <div className="min-w-0">
        <h2 className="truncate text-[15px] font-semibold leading-5">{title}</h2>
        {helper ? <p className="truncate text-xs text-muted-foreground">{helper}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

function OverviewWidget({
  title,
  helper,
  action,
  children,
}: {
  title: string;
  helper?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="flex h-[320px] min-w-0 flex-col overflow-hidden rounded-md border bg-card">
      <div className="border-b px-3 py-3">
        <SectionTitle title={title} helper={helper} action={action} />
      </div>
      <div className="scrollbar-soft min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-3 py-2">{children}</div>
    </section>
  );
}

function OverviewWidgetRow({ children, onClick }: { children: ReactNode; onClick?: () => void }) {
  if (onClick) {
    return (
      <button
        type="button"
        className="min-w-0 w-full overflow-hidden border-b py-3 text-left transition hover:bg-muted/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        onClick={onClick}
      >
        {children}
      </button>
    );
  }

  return <article className="min-w-0 overflow-hidden border-b py-3 transition hover:bg-muted/35">{children}</article>;
}

function OverviewWidgetGrid({
  children,
  columns = "two",
}: {
  children: ReactNode;
  columns?: "one" | "two";
}) {
  return <div className={columns === "two" ? "grid gap-x-10 md:grid-cols-2" : "grid"}>{children}</div>;
}

function PipelineChart({ opportunities }: { opportunities: Opportunity[] }) {
  const total = opportunities.length;
  const rows = pipelineStages.map((stage) => {
    const count = opportunities.filter((opportunity) => stage.statuses.includes(opportunity.status)).length;
    return {
      ...stage,
      count,
      percent: total ? Math.round((count / total) * 100) : 0,
    };
  });

  return (
    <OverviewWidget
      title="Outreach pipeline"
      helper={`${formatCount(total)} saved opportunities`}
    >
      {total ? (
        <div className="grid gap-2">
          {rows.map((row) => (
            <div key={row.key} className="grid gap-1">
              <div className="flex min-w-0 items-center gap-2 text-xs">
                <span className={`h-2 w-2 shrink-0 rounded-full ${row.dotClassName}`} />
                <span className="min-w-0 flex-1 truncate font-medium">{row.label}</span>
                <span className="shrink-0 tabular-nums text-muted-foreground">
                  {formatCount(row.count)} · {row.percent}%
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                <div
                  className={`h-full ${row.barClassName}`}
                  title={`${row.label}: ${formatCount(row.count)} (${row.percent}%)`}
                  style={{ width: `${row.percent}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState
          title="No pipeline data yet"
          description="Saved opportunities will appear here after the first search."
        />
      )}
    </OverviewWidget>
  );
}

export function OverviewScreen({
  campaigns,
  searchRuns,
  opportunities,
  drafts,
  onSelectCampaign,
  onSelectSearchRun,
  onSelectOpportunity,
  onCreateCampaign,
  onOpenDrafts,
}: {
  campaigns: Campaign[];
  searchRuns: SearchRun[];
  opportunities: Opportunity[];
  drafts: Draft[];
  onSelectCampaign: (campaignId: string) => void;
  onSelectSearchRun: (campaignId: string, searchId: string) => void;
  onSelectOpportunity: (campaignId: string, searchRunId: string, opportunityId: string) => void;
  onCreateCampaign: () => void;
  onOpenDrafts: () => void;
}) {
  if (!campaigns.length) {
    return <CampaignEmptyWelcome onCreateCampaign={onCreateCampaign} />;
  }

  const campaignById = new Map(campaigns.map((campaign) => [campaign.id, campaign]));
  const opportunityById = new Map(opportunities.map((opportunity) => [opportunity.id, opportunity]));
  const savedSearches = campaigns.flatMap((campaign) =>
    groupSearchRunsBySavedSearch(searchRuns.filter((run) => run.campaignId === campaign.id)),
  );
  const startupSearches = savedSearches.filter((search) => search.syncOnStart);
  const pendingDrafts = drafts.filter((draft) => draft.status === "pending");
  const todayOpportunities = opportunities.filter((opportunity) => isToday(opportunity.createdAt));
  const aiFailures = opportunities.filter((opportunity) => opportunity.analysisStatus === "ai_failed");
  const recentDrafts = [...drafts]
    .filter((draft) => draft.status !== "archived")
    .sort(byNewest)
    .slice(0, 4);
  const attentionSearches: SearchAttentionItem[] = savedSearches
    .map((search) => ({
      campaign: campaignById.get(search.campaignId),
      search,
      issue: traceIssue(search.latestRun.debugTrace) || "",
    }))
    .filter((item) => item.issue)
    .slice(0, 4);
  const campaignActivity = campaigns
    .map((campaign) => {
      const campaignSearches = savedSearches.filter((search) => search.campaignId === campaign.id);
      const campaignOpportunities = opportunities.filter((opportunity) => opportunity.campaignId === campaign.id);
      const campaignDrafts = drafts.filter((draft) => draft.campaignId === campaign.id);
      const newCount = campaignOpportunities.filter((opportunity) => opportunity.status === "new").length;
      const pendingDraftCount = campaignDrafts.filter((draft) => draft.status === "pending").length;
      const latestActivityAt = [
        campaign.updatedAt,
        ...campaignSearches.map((search) => search.lastCheckedAt),
        ...campaignOpportunities.map((opportunity) => opportunity.updatedAt || opportunity.createdAt),
        ...campaignDrafts.map((draft) => draft.updatedAt || draft.createdAt),
      ].sort((left, right) => right.localeCompare(left))[0];
      return {
        campaign,
        searches: campaignSearches.length,
        results: campaignOpportunities.length,
        newCount,
        pendingDraftCount,
        latestActivityAt,
      };
    })
    .filter((item) => item.newCount || item.pendingDraftCount || isRecentActivity(item.latestActivityAt))
    .sort((left, right) => (right.latestActivityAt || "").localeCompare(left.latestActivityAt || ""))
    .slice(0, 6);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="scrollbar-soft min-h-0 flex-1 overflow-y-auto px-5 pb-5 pt-[100px]">
        <div className="mx-auto grid w-full max-w-[1180px] gap-12">
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
            <MetricCard
              label="Active campaigns"
              value={campaigns.filter((campaign) => campaign.enabled).length}
              helper={`${campaigns.length} total`}
            />
            <MetricCard
              label="New today"
              value={todayOpportunities.length}
              helper="saved opportunities"
            />
            <MetricCard
              label="Pending drafts"
              value={pendingDrafts.length}
              helper={`${drafts.length} total drafts`}
            />
            <MetricCard
              label="Startup syncs"
              value={startupSearches.length}
              helper="saved searches enabled"
            />
            <MetricCard
              label="Needs attention"
              value={aiFailures.length + attentionSearches.length}
              helper="AI or search issues"
            />
          </div>

          <div className="grid gap-10 lg:grid-cols-2">
            <OverviewWidget
              title="Sync on start"
              helper="Saved searches that will check automatically on launch."
            >
              {startupSearches.length ? (
                <OverviewWidgetGrid columns="one">
                  {startupSearches.slice(0, 5).map((search) => {
                    const campaign = campaignById.get(search.campaignId);
                    return (
                      <OverviewWidgetRow key={search.id}>
                        <div className="flex min-w-0 items-start gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="line-clamp-1 text-[13px] font-medium leading-5">{search.originalPrompt}</div>
                            <div className="mt-1 truncate text-xs text-muted-foreground">
                              {campaign?.name || "Unknown campaign"} - checked {formatDate(search.lastCheckedAt)}
                            </div>
                          </div>
                          <Button variant="ghost" size="sm" onClick={() => onSelectSearchRun(search.campaignId, search.id)}>
                            Open
                          </Button>
                        </div>
                      </OverviewWidgetRow>
                    );
                  })}
                </OverviewWidgetGrid>
              ) : (
                <EmptyState
                  title="No startup syncs"
                  description="Open a saved search and enable Sync on start beside Sync this."
                />
              )}
            </OverviewWidget>

            <PipelineChart opportunities={opportunities} />
          </div>

          <div className="grid gap-12">
            <div className="grid gap-10 lg:grid-cols-2">
              <OverviewWidget
                title="Draft queue"
                helper="Replies waiting for final manual review."
                action={
                  <Button variant="outline" size="sm" onClick={onOpenDrafts}>
                    Open
                  </Button>
                }
              >
                {recentDrafts.length ? (
                  <OverviewWidgetGrid columns="one">
                    {recentDrafts.map((draft) => {
                      const campaign = campaignById.get(draft.campaignId);
                      const opportunity = opportunityById.get(draft.opportunityId);
                      return (
                        <OverviewWidgetRow key={draft.id}>
                          <div className="flex min-w-0 items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="line-clamp-2 text-[13px] font-medium leading-5">{draft.threadTitle}</div>
                              <div className="mt-1 truncate text-xs text-muted-foreground">
                                {campaign?.name || "Unknown campaign"} - updated {formatDate(draft.updatedAt)}
                              </div>
                              {opportunity ? (
                                <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                                  <span>{opportunity.fitScore} fit</span>
                                  <span>-</span>
                                  <span>{opportunity.riskLabel} risk</span>
                                </div>
                              ) : null}
                            </div>
                            <Badge className={tinyBadgeClassName} tone={statusTone(draft.status)}>
                              {statusLabel(draft.status)}
                            </Badge>
                          </div>
                        </OverviewWidgetRow>
                      );
                    })}
                  </OverviewWidgetGrid>
                ) : (
                  <EmptyState
                    title="No drafts waiting"
                    description="Prepared replies will appear here before posting."
                  />
                )}
              </OverviewWidget>

              <OverviewWidget
                title="Needs attention"
              >
                {aiFailures.length || attentionSearches.length ? (
                  <OverviewWidgetGrid columns="one">
                    {aiFailures.slice(0, 3).map((opportunity) => {
                      return (
                        <OverviewWidgetRow
                          key={opportunity.id}
                          onClick={() => onSelectOpportunity(opportunity.campaignId, opportunity.searchRunId, opportunity.id)}
                        >
                          <div className="flex min-w-0 items-start gap-3">
                            <div className="min-w-0 flex-1">
                              <div className="line-clamp-1 text-[13px] font-medium leading-5">{opportunity.title}</div>
                            </div>
                            <div className="shrink-0">
                              <Badge className={tinyBadgeClassName} tone="destructive">
                                AI failed
                              </Badge>
                            </div>
                          </div>
                        </OverviewWidgetRow>
                      );
                    })}
                    {attentionSearches.map(({ search }) => (
                      <OverviewWidgetRow key={search.id} onClick={() => onSelectSearchRun(search.campaignId, search.id)}>
                        <div className="flex min-w-0 items-start gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="line-clamp-1 text-[13px] font-medium leading-5">{search.originalPrompt}</div>
                          </div>
                          <div className="shrink-0">
                            <Badge className={tinyBadgeClassName} tone="warning">
                              Warning
                            </Badge>
                          </div>
                        </div>
                      </OverviewWidgetRow>
                    ))}
                  </OverviewWidgetGrid>
                ) : (
                  <EmptyState
                    title="Nothing needs attention"
                    description="Search and AI issues will show here when a check needs review."
                  />
                )}
              </OverviewWidget>
            </div>

          </div>

          <section className="grid gap-3">
            <SectionTitle
              title="Recent campaign activity"
              helper="Campaigns with new results, pending drafts, or recent checks."
            />
            {campaignActivity.length ? (
              <div className="grid gap-x-10 md:grid-cols-2">
                {campaignActivity.map(({ campaign, searches, results, newCount, pendingDraftCount, latestActivityAt }) => {
                  return (
                    <CampaignRow
                      key={campaign.id}
                      campaign={campaign}
                      onSelect={() => onSelectCampaign(campaign.id)}
                      meta={
                        <>
                          {newCount ? (
                            <>
                              <span>{newCount} new</span>
                              <span aria-hidden="true">·</span>
                            </>
                          ) : null}
                          {pendingDraftCount ? (
                            <>
                              <span>{pendingDraftCount} draft{pendingDraftCount === 1 ? "" : "s"}</span>
                              <span aria-hidden="true">·</span>
                            </>
                          ) : null}
                          <span>{searches} search{searches === 1 ? "" : "es"}</span>
                          <span aria-hidden="true">·</span>
                          <span>{results} result{results === 1 ? "" : "s"}</span>
                        </>
                      }
                      sourceSummary={`Updated ${formatDate(latestActivityAt)}`}
                      action={
                        <Button variant="ghost" size="sm" className="mt-0.5" onClick={() => onSelectCampaign(campaign.id)}>
                          Open
                        </Button>
                      }
                    />
                  );
                })}
              </div>
            ) : (
              <EmptyState
                title="No recent campaign activity"
                description="Campaigns will appear here after new results, drafts, or checks."
              />
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
