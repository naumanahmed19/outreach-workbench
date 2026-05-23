import { facebookCapturedDiscussionKey, normalizeDiscussionUrl } from "./discussionUrls";
import type { Campaign, HistoryItem, Opportunity, OpportunityStatus } from "../types";

export function opportunityActivityValue(activityLabel: string) {
  const numbers = activityLabel.match(/\d+/g)?.map(Number) || [];
  return numbers.reduce((total, value) => total + value, 0);
}

function campaignExclusionPatterns(campaign?: Pick<Campaign, "excludedThreadPatterns">) {
  return (campaign?.excludedThreadPatterns || [])
    .map((pattern) => pattern.trim().toLowerCase())
    .filter((pattern) => pattern.length > 1);
}

export function opportunityMatchesCampaignExclusion(opportunity: Opportunity, campaign?: Pick<Campaign, "excludedThreadPatterns">) {
  const patterns = campaignExclusionPatterns(campaign);
  if (!patterns.length) return false;
  const text = [
    opportunity.title,
    opportunity.source,
    opportunity.community,
    opportunity.url,
    opportunity.summary,
    opportunity.matchReason,
  ].join(" ").toLowerCase();
  return patterns.some((pattern) => text.includes(pattern));
}

function normalizeLocalBusinessUrl(rawUrl: string) {
  const trimmed = rawUrl.trim();
  if (!trimmed) return "";

  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    const isGoogleMapsUrl =
      host === "maps.google.com" ||
      (host === "google.com" && parsed.pathname.toLowerCase().startsWith("/maps"));
    if (!isGoogleMapsUrl) return "";

    const cid = parsed.searchParams.get("cid");
    if (cid) return `google_maps:cid:${cid.trim().toLowerCase()}`;

    const placeId = parsed.searchParams.get("query_place_id") || parsed.searchParams.get("place_id");
    if (placeId) return `google_maps:place:${placeId.trim().toLowerCase()}`;

    const query = parsed.searchParams.get("query");
    if (query) return `google_maps:query:${query.trim().toLowerCase()}`;

    return `google_maps:url:${trimmed.toLowerCase().replace(/\/$/, "")}`;
  } catch {
    return "";
  }
}

export function opportunityKey(opportunity: Pick<Opportunity, "url" | "title"> & Partial<Pick<Opportunity, "contentKind">>) {
  const url = opportunity.url || "";
  if (opportunity.contentKind === "comment") return `comment:${(url || opportunity.title).trim().toLowerCase()}`;
  return normalizeLocalBusinessUrl(url) || facebookCapturedDiscussionKey(url) || normalizeDiscussionUrl(url || opportunity.title);
}

function opportunityStatusRank(status: OpportunityStatus) {
  const ranks: Record<OpportunityStatus, number> = {
    new: 0,
    reviewed: 1,
    opened: 2,
    drafted: 3,
    copied: 4,
    approved: 5,
    manual_posted: 6,
    skipped: 7,
    archived: 8,
  };
  return ranks[status] ?? 0;
}

function chooseInboxOpportunity(current: Opportunity, next: Opportunity) {
  const currentRank = opportunityStatusRank(current.status);
  const nextRank = opportunityStatusRank(next.status);
  if (nextRank !== currentRank) return nextRank > currentRank ? next : current;
  if (next.fitScore !== current.fitScore) return next.fitScore > current.fitScore ? next : current;
  return next.createdAt.localeCompare(current.createdAt) > 0 ? next : current;
}

export function uniqueCampaignOpportunities(opportunities: Opportunity[]) {
  const byUrl = new Map<string, Opportunity>();
  for (const opportunity of opportunities) {
    const key = opportunityKey(opportunity);
    const existing = byUrl.get(key);
    byUrl.set(key, existing ? chooseInboxOpportunity(existing, opportunity) : opportunity);
  }
  return Array.from(byUrl.values());
}

export function hasLink(text: string) {
  return /https?:\/\/\S+/i.test(text);
}

function normalizeWording(text: string) {
  return text.toLowerCase().replace(/https?:\/\/\S+/g, "").replace(/[^a-z0-9]+/g, " ").trim();
}

export function isLikelyDuplicateWording(text: string, history: HistoryItem[]) {
  const normalized = normalizeWording(text);
  if (!normalized) return false;
  return history.some((item) => {
    if (!item.wording) return false;
    const previous = normalizeWording(item.wording);
    if (!previous) return false;
    return previous === normalized || previous.includes(normalized.slice(0, 120));
  });
}
