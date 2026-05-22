import { sourceTargetsForSource } from "../lib/sourceTargets";
import { hasNoWebsiteLeadIntent, inferLocalLeadFiltersFromText, normalizeLocalLeadFilters } from "../lib/localLeadFilters";
import { compactText, uniqueStrings } from "../lib/utils";
import type { AppSettings, Campaign, LocalLeadContact, LocalLeadSearchData, SearchResult } from "../types";
import type { JsonRequestOptions } from "./httpClient";
import { requestJson } from "./httpClient";
import type { SearchProvider } from "./interfaces";

interface GooglePlaceSearchItem {
  place_id?: string;
  name?: string;
  formatted_address?: string;
  business_status?: string;
  rating?: number;
  user_ratings_total?: number;
  types?: string[];
  website?: string;
  websiteUri?: string;
  website_uri?: string;
}

interface GooglePlaceDetails {
  place_id?: string;
  name?: string;
  formatted_address?: string;
  formatted_phone_number?: string;
  international_phone_number?: string;
  website?: string;
  websiteUri?: string;
  website_uri?: string;
  rating?: number;
  user_ratings_total?: number;
  business_status?: string;
  url?: string;
  types?: string[];
}

interface GooglePlacesSearchResponse {
  results?: GooglePlaceSearchItem[];
  next_page_token?: string;
  status?: string;
  error_message?: string;
}

interface GooglePlaceDetailsResponse {
  result?: GooglePlaceDetails;
  status?: string;
  error_message?: string;
}

const ignoredPlaceTypes = new Set([
  "establishment",
  "point_of_interest",
  "premise",
  "political",
]);

function requestOptions(timeoutMs: number): JsonRequestOptions {
  return {
    timeoutMs: Math.min(Math.max(timeoutMs || 12000, 3000), 20000),
    useDevProxy: true,
    headers: {
      Accept: "application/json,text/plain,*/*",
    },
  };
}

function normalizeWebsite(value?: string) {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

function websiteForPlace(place: GooglePlaceSearchItem | GooglePlaceDetails) {
  return normalizeWebsite(place.website || place.websiteUri || place.website_uri);
}

function cleanPromptForPlaceSearch(value: string) {
  return value
    .replace(/^find\s+(?:local\s+)?(?:businesses|places|leads)\s*:?\s*/i, "")
    .replace(/^local\s+business(?:es)?\s*:?\s*/i, "")
    .replace(/\b(?:business(?:es)?|individuals?|companies?)\s+(?:who|that|which)\s+(?:do|does|did)\s+not\s+have\s+(?:a\s+)?(?:web\s*sites?|sites?|online presence)(?:\s+listed\s+on\s+google\s+maps?)?\b/gi, "businesses")
    .replace(/\b(?:who|that|which)\s+(?:do|does|did)\s+not\s+have\s+(?:a\s+)?(?:web\s*sites?|sites?|online presence)(?:\s+listed\s+on\s+google\s+maps?)?\b/gi, "")
    .replace(/\b(?:do|does|did|has|have|having)\s+not\s+have\s+(?:a\s+)?(?:web\s*sites?|sites?|online presence)(?:\s+listed\s+on\s+google\s+maps?)?\b/gi, "")
    .replace(/\b(?:doesn't|don't|didn't|hasn't|haven't)\s+have\s+(?:a\s+)?(?:web\s*sites?|sites?|online presence)(?:\s+listed\s+on\s+google\s+maps?)?\b/gi, "")
    .replace(/\b(?:without|with no|no|missing|lacking)\s+(?:a\s+)?(?:web\s*sites?|sites?|online presence)\b/gi, "")
    .replace(/\b(?:listed\s+on\s+)?google\s+(?:maps|places)\b/gi, "")
    .replace(/\b(?:with|must have)\s+(?:website|phone|reviews?|rating)\b.*$/i, "")
    .replace(/\b(?:right|same|matching)\s+categor(?:y|ies)\b/gi, "")
    .replace(/\bcategory\s+must\s+match\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

function hasAmbiguousLocalLocation(value: string) {
  return /\b(?:near me|nearby|around me|close to me|in my area|local area|user'?s local area)\b/i.test(value);
}

function applyDefaultLocation(value: string, location: string) {
  const trimmedLocation = location.trim();
  if (!trimmedLocation) return value;
  return value
    .replace(/\b(?:near me|nearby|around me|close to me|in my area)\b/gi, `in ${trimmedLocation}`)
    .replace(/\bin\s+(?:the\s+)?user'?s\s+local\s+area\b/gi, `in ${trimmedLocation}`)
    .replace(/\b(?:the\s+)?user'?s\s+local\s+area\b/gi, trimmedLocation)
    .replace(/\s+/g, " ")
    .trim();
}

function wait(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function explicitLocationHintsFromText(value: string) {
  return Array.from(
    value.matchAll(
      /\b(?:in|near|around)\s+([^,.;]+?)(?=\s+(?:with|without|who|that|which|must|has|have|does|do|only|right|same|matching|category)\b|$)/gi,
    ),
  )
    .map((match) => match[1].trim())
    .filter((hint) => hint && !/^(?:me|my area|local area)$/i.test(hint));
}

function hasExplicitLocation(value: string) {
  return explicitLocationHintsFromText(value).length > 0;
}

function shouldUseCampaignContextQueries(query: string) {
  const cleaned = cleanPromptForPlaceSearch(query);
  return !cleaned || /^find relevant local businesses for\b/i.test(query.trim());
}

function queryWithLocation(value: string, location: string, appendWhenMissing: boolean) {
  const cleaned = cleanPromptForPlaceSearch(value);
  if (!cleaned) return "";
  const located = applyDefaultLocation(cleaned, location);
  if (appendWhenMissing && location && !hasExplicitLocation(located)) {
    return `${located} in ${location}`.replace(/\s+/g, " ").trim();
  }
  return located;
}

function categoryPartFromQuery(value: string) {
  return cleanPromptForPlaceSearch(value)
    .replace(/\b(?:in|near|around)\s+.+$/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizedCategoryPhrase(value: string) {
  return value
    .toLowerCase()
    .replace(/[-_/]+/g, " ")
    .split(/\s+/)
    .map((word) => normalizeCategoryToken(word))
    .filter(Boolean)
    .join(" ")
    .trim();
}

function locationForQuery(query: string, fallbackLocation: string) {
  return explicitLocationHintsFromText(query)[0] || fallbackLocation;
}

function normalizedQueryVariants(query: string, preferredLocation: string) {
  const location = locationForQuery(query, preferredLocation);
  if (!location) return [];
  const category = categoryPartFromQuery(query);
  const normalizedCategory = normalizedCategoryPhrase(category);
  if (!normalizedCategory || normalizedCategory === category.toLowerCase()) return [];

  return uniqueStrings([
    `${normalizedCategory} in ${location}`,
    `${normalizedCategory} services in ${location}`,
    `${normalizedCategory} providers in ${location}`,
    `${normalizedCategory} businesses in ${location}`,
  ]);
}

function humanizePlaceType(value?: string) {
  const type = value
    ?.split(",")[0]
    ?.trim()
    .toLowerCase();
  if (!type) return "Local business";
  return type
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function categoryFromPlace(place: GooglePlaceSearchItem | GooglePlaceDetails) {
  const type = place.types?.find((item) => !ignoredPlaceTypes.has(item));
  return humanizePlaceType(type);
}

function mapsUrlForPlace(place: GooglePlaceSearchItem | GooglePlaceDetails) {
  if ("url" in place && place.url) return place.url;
  const placeId = place.place_id;
  const name = place.name || "Business";
  if (placeId) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name)}&query_place_id=${encodeURIComponent(placeId)}`;
  }
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name)}`;
}

function activityLabel(place: GooglePlaceSearchItem | GooglePlaceDetails) {
  const parts = [
    typeof place.rating === "number" ? `${place.rating.toFixed(1)} stars` : "",
    typeof place.user_ratings_total === "number" ? `${place.user_ratings_total} reviews` : "",
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : "Business listing";
}

function contactId(kind: LocalLeadContact["kind"], value: string) {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  }
  return `contact_${kind}_${hash.toString(36)}`;
}

function contactsForPlace(place: GooglePlaceDetails, mapsUrl: string): LocalLeadContact[] {
  const contacts: LocalLeadContact[] = [];
  const website = websiteForPlace(place);
  const phone = place.formatted_phone_number || place.international_phone_number;

  if (website) {
    contacts.push({
      id: contactId("website", website),
      kind: "website",
      label: "Website",
      value: website,
      source: "google_places",
      confidence: 82,
    });
  }
  if (phone) {
    contacts.push({
      id: contactId("phone", phone),
      kind: "phone",
      label: "Phone",
      value: phone,
      source: "google_places",
      confidence: 78,
    });
  }
  contacts.push({
    id: contactId("maps", mapsUrl),
    kind: "maps",
    label: "Google Maps",
    value: mapsUrl,
    source: "google_places",
    confidence: 90,
  });

  return contacts;
}

function localLeadContent(profile: LocalLeadSearchData) {
  return [
    `${profile.businessName} is a local business lead from Google Places.`,
    `Category: ${profile.category}.`,
    profile.address ? `Address: ${profile.address}.` : "",
    profile.website ? `Website: ${profile.website}.` : "",
    profile.phone ? `Phone: ${profile.phone}.` : "",
    typeof profile.rating === "number" ? `Rating: ${profile.rating.toFixed(1)} from ${profile.reviewCount || 0} reviews.` : "",
    profile.businessStatus ? `Business status: ${profile.businessStatus}.` : "",
    `Source query: ${profile.sourceQuery}.`,
  ]
    .filter(Boolean)
    .join("\n");
}

async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  mapper: (item: T, index: number) => Promise<R>,
) {
  const results: R[] = new Array(items.length);
  let nextIndex = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (nextIndex < items.length) {
      const index = nextIndex;
      nextIndex += 1;
      results[index] = await mapper(items[index], index);
    }
  });
  await Promise.all(workers);
  return results;
}

function queryFromTargetLabel(label: string) {
  return cleanPromptForPlaceSearch(label);
}

function placeQueries(query: string, campaign: Campaign | undefined, defaultLocation: string) {
  const promptLocation = explicitLocationHintsFromText(query)[0];
  const preferredLocation = promptLocation || defaultLocation;
  const appendPreferredLocation = Boolean(preferredLocation);
  const promptQuery = queryWithLocation(query, preferredLocation, appendPreferredLocation);
  const promptVariants = normalizedQueryVariants(query, preferredLocation);
  const useCampaignContext = shouldUseCampaignContextQueries(query);
  const targets = useCampaignContext
    ? sourceTargetsForSource(campaign, "google_places")
      .map((target) => queryWithLocation(queryFromTargetLabel(target.label || target.url || ""), preferredLocation, appendPreferredLocation))
      .filter(Boolean)
    : [];
  const campaignHints = [
    campaign?.targetTopics?.[0],
    campaign?.positiveSignals?.[0],
    campaign?.targetAudience,
  ]
    .map((item) => queryWithLocation(item || "", preferredLocation, Boolean(promptLocation)))
    .filter((item) => item.length > 3);

  return uniqueStrings([
    promptQuery,
    ...promptVariants,
    ...targets,
    ...(useCampaignContext ? campaignHints : []),
  ].filter(Boolean)).slice(0, targets.length ? 8 : 5);
}

const filterStopWords = new Set([
  "around",
  "business",
  "businesses",
  "companies",
  "did",
  "do",
  "does",
  "find",
  "have",
  "has",
  "having",
  "individuals",
  "listed",
  "listing",
  "local",
  "near",
  "not",
  "only",
  "online",
  "presence",
  "site",
  "sites",
  "services",
  "that",
  "website",
  "websites",
  "which",
  "who",
  "with",
  "without",
]);

function searchableLeadText(result: SearchResult) {
  const lead = result.localLead;
  return [
    result.title,
    result.community,
    lead?.businessName,
    lead?.category,
    lead?.address,
    lead?.businessStatus,
  ].filter(Boolean).join(" ").toLowerCase();
}

function categoryTermsFromQueries(values: string[]) {
  return uniqueStrings(
    values
      .map((value) => cleanPromptForPlaceSearch(value).replace(/\b(?:in|near|around)\s+.+$/i, ""))
      .flatMap(categoryTokens),
  ).slice(0, 18);
}

function categoryTokens(value: string) {
  return value
    .toLowerCase()
    .replace(/[-_/]+/g, " ")
    .split(/\s+/)
    .map((raw) => ({
      raw: raw.replace(/[^a-z0-9]/g, ""),
      normalized: normalizeCategoryToken(raw),
    }))
    .filter(({ raw, normalized }) =>
      normalized.length > 2 && !filterStopWords.has(raw) && !filterStopWords.has(normalized),
    )
    .map(({ normalized }) => normalized);
}

function normalizeCategoryToken(value: string) {
  const token = value.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (token.endsWith("ies") && token.length > 4) return `${token.slice(0, -3)}y`;
  if (token.endsWith("es") && token.length > 4) return token.slice(0, -2);
  if (token.endsWith("s") && token.length > 3) return token.slice(0, -1);
  return token;
}

function locationHintsFromQueries(values: string[], defaultLocation: string) {
  const explicitHints = values.flatMap(explicitLocationHintsFromText);
  const hints = explicitHints.length ? explicitHints : [defaultLocation];
  return uniqueStrings(hints.filter(Boolean))
    .filter((hint) => !/^(?:me|my area|local area)$/i.test(hint))
    .slice(0, 8);
}

function hasAnyTerm(text: string, terms: string[]) {
  const normalizedText = text.toLowerCase();
  const compactText = normalizedText.replace(/[^a-z0-9]+/g, "");
  return terms.some((term) => {
    const normalizedTerm = term.toLowerCase();
    const compactTerm = normalizedTerm.replace(/[^a-z0-9]+/g, "");
    return normalizedText.includes(normalizedTerm) || Boolean(compactTerm && compactText.includes(compactTerm));
  });
}

function hasCategoryTermMatch(text: string, terms: string[]) {
  if (!terms.length) return true;
  const textTerms = new Set(categoryTokens(text));
  const matchedCount = uniqueStrings(terms)
    .map(normalizeCategoryToken)
    .filter((term) => textTerms.has(term)).length;
  return matchedCount >= (terms.length <= 2 ? 1 : 2);
}

function filterLocalLeadResults(
  results: SearchResult[],
  campaign: Campaign | undefined,
  query: string,
  queries: string[],
  defaultLocation: string,
) {
  const filterSourceText = [
    query,
    campaign?.description,
    campaign?.targetAudience,
    ...(campaign?.targetTopics || []),
    ...(campaign?.positiveSignals || []),
    ...(campaign?.negativeSignals || []),
  ].filter(Boolean).join(" ");
  const filters = inferLocalLeadFiltersFromText(filterSourceText, normalizeLocalLeadFilters(campaign?.localLeadFilters));
  const categoryTerms = categoryTermsFromQueries([query]);
  const locationHints = locationHintsFromQueries([query, ...queries], defaultLocation);
  const requireNoWebsite = filters.preferNoWebsite || hasNoWebsiteLeadIntent(filterSourceText);
  const requireCategoryMatch = filters.requireCategoryMatch;
  const requireLocationMatch = filters.requireLocationMatch || locationHints.length > 0;
  const removed = {
    closed: 0,
    hasWebsite: 0,
    missingPhone: 0,
    categoryMismatch: 0,
    locationMismatch: 0,
  };

  const kept = results.filter((result) => {
    const lead = result.localLead;
    if (!lead) return true;
    const text = searchableLeadText(result);
    const status = lead.businessStatus?.toUpperCase();

    if (filters.excludeClosed && status && status !== "OPERATIONAL") {
      removed.closed += 1;
      return false;
    }
    if (requireNoWebsite && lead.website) {
      removed.hasWebsite += 1;
      return false;
    }
    if (filters.requirePhone && !lead.phone) {
      removed.missingPhone += 1;
      return false;
    }
    if (requireCategoryMatch && categoryTerms.length && !hasCategoryTermMatch(text, categoryTerms)) {
      removed.categoryMismatch += 1;
      return false;
    }
    if (requireLocationMatch && locationHints.length && !hasAnyTerm(`${lead.address || ""} ${result.community}`.toLowerCase(), locationHints)) {
      removed.locationMismatch += 1;
      return false;
    }
    return true;
  });

  return {
    results: filters.preferNoWebsite
      ? [...kept].sort((left, right) => Number(Boolean(left.localLead?.website)) - Number(Boolean(right.localLead?.website)))
      : kept,
    filters,
    hardFilters: {
      requireNoWebsite,
      requireCategoryMatch,
      requireLocationMatch,
    },
    categoryTerms,
    locationHints,
    removed,
  };
}

export class GooglePlacesProvider implements SearchProvider {
  id = "google-places";
  private debugSnapshot: unknown;
  private static detailsCache = new Map<string, Promise<GooglePlaceDetails | undefined>>();
  private static searchCache = new Map<string, Promise<GooglePlaceSearchItem[]>>();

  constructor(private settings: AppSettings) {}

  getDebugSnapshot() {
    return this.debugSnapshot;
  }

  async search(query: string, campaign?: Campaign): Promise<SearchResult[]> {
    const apiKey = this.settings.googlePlacesApiKey.trim();
    const defaultLocation = (this.settings.localBusinessDefaultLocation || "").trim();
    const queries = placeQueries(query, campaign, defaultLocation);
    const prospectiveLocationWarning = !defaultLocation && queries.some(hasAmbiguousLocalLocation)
      ? 'Search contains "near me" or "local area", but no default local search location is set.'
      : undefined;
    const maxResults = Math.min(Math.max(this.settings.maxSearchResults || 18, 1), 20);
    const filterSourceText = [
      query,
      campaign?.description,
      campaign?.targetAudience,
      ...(campaign?.targetTopics || []),
      ...(campaign?.positiveSignals || []),
      ...(campaign?.negativeSignals || []),
    ].filter(Boolean).join(" ");
    const searchFilters = inferLocalLeadFiltersFromText(filterSourceText, normalizeLocalLeadFilters(campaign?.localLeadFilters));
    const wantsNoWebsite = searchFilters.preferNoWebsite || hasNoWebsiteLeadIntent(filterSourceText);
    const searchPageCount = wantsNoWebsite ? 3 : 2;
    const candidateLimit = wantsNoWebsite
      ? Math.min(80, Math.max(maxResults * 8, 40))
      : Math.min(45, Math.max(maxResults * 3, maxResults));
    const attempts: Array<{ query: string; count: number; error?: string }> = [];

    if (!apiKey) {
      this.debugSnapshot = {
        error: "Google Places API key missing",
        queries,
        locationWarning: prospectiveLocationWarning,
      };
      throw new Error("Google Places API key missing. Add it in Settings > Search.");
    }
    if (!queries.length) {
      this.debugSnapshot = {
        error: "No local business query",
        queries,
        locationWarning: prospectiveLocationWarning,
      };
      return [];
    }

    const rawPlaces: GooglePlaceSearchItem[] = [];
    for (const placeQuery of queries) {
      try {
        const results = await this.searchPlaces(placeQuery, apiKey, searchPageCount);
        attempts.push({ query: placeQuery, count: results.length });
        rawPlaces.push(...results.map((place) => ({ ...place, name: place.name || placeQuery })));
      } catch (error) {
        attempts.push({ query: placeQuery, count: 0, error: error instanceof Error ? error.message : String(error) });
      }
      if (this.dedupePlaces(rawPlaces).length >= candidateLimit) break;
    }

    const uniquePlaces = this.dedupePlaces(rawPlaces).slice(0, candidateLimit);
    let detailsResolvedCount = 0;
    let detailsMissingCount = 0;
    const results = (await mapWithConcurrency(uniquePlaces, 6, async (place): Promise<SearchResult | undefined> => {
      const details = place.place_id ? await this.placeDetails(place.place_id, apiKey) : undefined;
      if (details) {
        detailsResolvedCount += 1;
      } else {
        detailsMissingCount += 1;
      }
      if (wantsNoWebsite && !details) return undefined;
      const merged = { ...place, ...(details || {}) };
      const placeId = merged.place_id;
      if (!placeId || !merged.name) return undefined;

      const mapsUrl = mapsUrlForPlace(merged);
      const website = websiteForPlace(merged);
      const phone = merged.formatted_phone_number || merged.international_phone_number;
      const localLead: LocalLeadSearchData = {
        placeId,
        businessName: merged.name,
        category: categoryFromPlace(merged),
        address: merged.formatted_address,
        website,
        phone,
        rating: merged.rating,
        reviewCount: merged.user_ratings_total,
        businessStatus: merged.business_status,
        mapsUrl,
        sourceQuery: attempts.find((attempt) => attempt.count)?.query || queries[0],
        contacts: contactsForPlace(merged, mapsUrl),
        enrichmentStatus: website ? "website_pending" : "places_only",
      };

      return {
        title: merged.name,
        url: mapsUrl,
        source: "Local Businesses",
        community: [localLead.category, localLead.address?.split(",").slice(-2).join(", ").trim()]
          .filter(Boolean)
          .join(" · ") || "Google Places",
        ageLabel: "live Places",
        activityLabel: activityLabel(merged),
        content: compactText(localLeadContent(localLead), 900),
        localLead,
      };
    })).filter((result): result is SearchResult => Boolean(result));

    const attemptedQueries = attempts.map((attempt) => attempt.query);
    const locationWarning = !defaultLocation && (attemptedQueries.length ? attemptedQueries : queries).some(hasAmbiguousLocalLocation)
      ? 'Search contains "near me" or "local area", but no default local search location is set.'
      : undefined;
    const filtered = filterLocalLeadResults(results, campaign, query, queries, defaultLocation);
    const finalResults = filtered.results.slice(0, maxResults);

    this.debugSnapshot = {
      queries,
      defaultLocation: defaultLocation || undefined,
      locationWarning,
      filters: filtered.filters,
      hardFilters: filtered.hardFilters,
      categoryTerms: filtered.categoryTerms,
      locationHints: filtered.locationHints,
      searchPageCount,
      candidateLimit,
      attempts,
      rawCount: rawPlaces.length,
      uniqueCount: uniquePlaces.length,
      detailsResolvedCount,
      detailsMissingCount,
      preFilterCount: results.length,
      removedByFilters: filtered.removed,
      filteredCount: filtered.results.length,
      resultCount: finalResults.length,
      websiteCount: finalResults.filter((result) => Boolean(result.localLead?.website)).length,
      noWebsiteCount: finalResults.filter((result) => !result.localLead?.website).length,
      sample: finalResults.slice(0, 5).map((result) => ({
        title: result.title,
        url: result.url,
        activityLabel: result.activityLabel,
      })),
    };

    return finalResults;
  }

  normalizeResults(results: SearchResult[]): SearchResult[] {
    const seen = new Set<string>();
    return results.filter((result) => {
      const key = result.localLead?.placeId || result.url || result.title;
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  private dedupePlaces(places: GooglePlaceSearchItem[]) {
    const seen = new Set<string>();
    return places.filter((place) => {
      const key = place.place_id || `${place.name}:${place.formatted_address}`;
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  private async searchPlaces(query: string, apiKey: string, maxPages = 1) {
    const key = `search:${query}:${maxPages}`;
    const cached = GooglePlacesProvider.searchCache.get(key);
    if (cached) return cached;
    const promise = (async () => {
      const results: GooglePlaceSearchItem[] = [];
      let nextPageToken: string | undefined;

      for (let page = 0; page < maxPages; page += 1) {
        if (page > 0) {
          if (!nextPageToken) break;
          await wait(2500);
        }
        let data: GooglePlacesSearchResponse;
        try {
          data = await this.searchPlacesPage(apiKey, page === 0 ? { query } : { pageToken: nextPageToken });
        } catch (error) {
          if (page > 0 && results.length) break;
          throw error;
        }
        results.push(...(data.results || []));
        nextPageToken = data.next_page_token;
        if (!nextPageToken) break;
      }

      return this.dedupePlaces(results);
    })();
    GooglePlacesProvider.searchCache.set(key, promise);
    return promise;
  }

  private async searchPlacesPage(apiKey: string, input: { query?: string; pageToken?: string }) {
    const url = input.pageToken
      ? `https://maps.googleapis.com/maps/api/place/textsearch/json?pagetoken=${encodeURIComponent(input.pageToken)}&key=${encodeURIComponent(apiKey)}`
      : `https://maps.googleapis.com/maps/api/place/textsearch/json?query=${encodeURIComponent(input.query || "")}&key=${encodeURIComponent(apiKey)}`;
    const retries = input.pageToken ? 3 : 1;

    for (let attempt = 0; attempt < retries; attempt += 1) {
      const data = await requestJson<GooglePlacesSearchResponse>(url, requestOptions(this.settings.requestTimeoutMs));
      if (data.status === "INVALID_REQUEST" && input.pageToken && attempt < retries - 1) {
        await wait(1500);
        continue;
      }
      if (data.status === "INVALID_REQUEST" && input.pageToken) {
        return { results: [], status: "ZERO_RESULTS" } satisfies GooglePlacesSearchResponse;
      }
      if (data.status && data.status !== "OK" && data.status !== "ZERO_RESULTS") {
        throw new Error(data.error_message || `Google Places search failed with ${data.status}`);
      }
      return data;
    }

    return { results: [], status: "ZERO_RESULTS" } satisfies GooglePlacesSearchResponse;
  }

  private async placeDetails(placeId: string, apiKey: string) {
    const cached = GooglePlacesProvider.detailsCache.get(placeId);
    if (cached) return cached;
    const fields = [
      "place_id",
      "name",
      "formatted_address",
      "formatted_phone_number",
      "international_phone_number",
      "website",
      "rating",
      "user_ratings_total",
      "business_status",
      "url",
      "types",
    ].join(",");
    const url = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${encodeURIComponent(placeId)}&fields=${encodeURIComponent(fields)}&key=${encodeURIComponent(apiKey)}`;
    const promise = requestJson<GooglePlaceDetailsResponse>(url, requestOptions(this.settings.requestTimeoutMs)).then((data) => {
      if (data.status && data.status !== "OK" && data.status !== "ZERO_RESULTS") {
        throw new Error(data.error_message || `Google Places details failed with ${data.status}`);
      }
      return data.result;
    });
    GooglePlacesProvider.detailsCache.set(placeId, promise);
    return promise;
  }
}
