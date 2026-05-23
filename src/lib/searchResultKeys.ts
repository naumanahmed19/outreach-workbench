import type { SearchResult } from "../types";
import { facebookCapturedDiscussionKey, normalizeDiscussionUrl } from "./discussionUrls";

export function searchResultDedupeKey(result: Pick<SearchResult, "localLead" | "source" | "title" | "url"> & Partial<Pick<SearchResult, "contentKind">>) {
  if (result.localLead?.placeId) return `google_places:${result.localLead.placeId}`;
  if (result.source === "Local Businesses") return `local_business:${(result.url || result.title).trim().toLowerCase()}`;
  if (result.contentKind === "comment") return `comment:${(result.url || result.title).trim().toLowerCase()}`;
  const facebookFallbackKey = facebookCapturedDiscussionKey(result.url || "");
  if (facebookFallbackKey) return facebookFallbackKey;
  return normalizeDiscussionUrl(result.url || result.title);
}
