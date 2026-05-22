import type { LocalLeadFilters } from "../types";

export const defaultLocalLeadFilters: LocalLeadFilters = {
  preferNoWebsite: false,
  requirePhone: false,
  excludeClosed: true,
  requireCategoryMatch: false,
  requireLocationMatch: false,
};

export function hasNoWebsiteLeadIntent(value: string) {
  return /\b(?:no|without|missing|lacking)\s+(?:a\s+)?(?:web\s*sites?|sites?|online presence)\b/i.test(value) ||
    /\b(?:do|does|did|has|have|having)\s+not\s+have\s+(?:a\s+)?(?:web\s*sites?|sites?|online presence)\b/i.test(value) ||
    /\b(?:doesn't|don't|didn't|hasn't|haven't)\s+have\s+(?:a\s+)?(?:web\s*sites?|sites?|online presence)\b/i.test(value);
}

export function normalizeLocalLeadFilters(value: unknown): LocalLeadFilters {
  const input = value && typeof value === "object" ? (value as Partial<LocalLeadFilters>) : {};
  return {
    preferNoWebsite: Boolean(input.preferNoWebsite),
    requirePhone: Boolean(input.requirePhone),
    excludeClosed: input.excludeClosed === undefined ? true : Boolean(input.excludeClosed),
    requireCategoryMatch: Boolean(input.requireCategoryMatch),
    requireLocationMatch: Boolean(input.requireLocationMatch),
  };
}

export function inferLocalLeadFiltersFromText(value: string, current?: LocalLeadFilters): LocalLeadFilters {
  const filters = normalizeLocalLeadFilters(current || defaultLocalLeadFilters);
  if (hasNoWebsiteLeadIntent(value)) filters.preferNoWebsite = true;
  if (/\b(?:require|must\s+have|only\s+with|with)\s+(?:a\s+)?(?:phone|phone\s+number|telephone|call\s+number)\b/i.test(value)) {
    filters.requirePhone = true;
  }
  if (/\b(?:exclude|skip|hide)\s+(?:closed|permanently\s+closed|inactive)\b/i.test(value)) {
    filters.excludeClosed = true;
  }
  if (/\b(?:right|same|matching)\s+categor(?:y|ies)\b|\bcategory\s+must\s+match\b/i.test(value)) {
    filters.requireCategoryMatch = true;
  }
  if (/\b(?:right|same|matching)\s+locations?\b|\blocation\s+must\s+match\b|\bonly\s+in\b/i.test(value)) {
    filters.requireLocationMatch = true;
  }
  return filters;
}
