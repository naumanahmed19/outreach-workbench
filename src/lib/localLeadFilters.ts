import type { LocalLeadFilters } from "../types";

export const defaultLocalLeadFilters: LocalLeadFilters = {
  preferNoWebsite: false,
  requirePhone: false,
  excludeClosed: true,
  requireCategoryMatch: false,
  requireLocationMatch: false,
};

export function normalizeLocalLeadFilters(value: unknown): LocalLeadFilters {
  const input = value && typeof value === "object" ? (value as Partial<LocalLeadFilters>) : {};
  return {
    preferNoWebsite: false,
    requirePhone: Boolean(input.requirePhone),
    excludeClosed: input.excludeClosed === undefined ? true : Boolean(input.excludeClosed),
    requireCategoryMatch: false,
    requireLocationMatch: Boolean(input.requireLocationMatch),
  };
}

export function inferLocalLeadFiltersFromText(value: string, current?: LocalLeadFilters): LocalLeadFilters {
  const filters = normalizeLocalLeadFilters(current || defaultLocalLeadFilters);
  if (/\b(?:require|must\s+have|only\s+with|with)\s+(?:a\s+)?(?:phone|phone\s+number|telephone|call\s+number)\b/i.test(value)) {
    filters.requirePhone = true;
  }
  if (/\b(?:exclude|skip|hide)\s+(?:closed|permanently\s+closed|inactive)\b/i.test(value)) {
    filters.excludeClosed = true;
  }
  if (/\b(?:right|same|matching)\s+locations?\b|\blocation\s+must\s+match\b|\bonly\s+in\b/i.test(value)) {
    filters.requireLocationMatch = true;
  }
  return filters;
}
