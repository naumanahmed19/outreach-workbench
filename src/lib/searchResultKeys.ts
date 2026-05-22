import type { SearchResult } from "../types";
import { normalizeDiscussionUrl } from "./discussionUrls";

export function searchResultDedupeKey(result: Pick<SearchResult, "localLead" | "source" | "title" | "url">) {
  if (result.localLead?.placeId) return `google_places:${result.localLead.placeId}`;
  if (result.source === "Local Businesses") return `local_business:${(result.url || result.title).trim().toLowerCase()}`;
  return normalizeDiscussionUrl(result.url || result.title);
}
