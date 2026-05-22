import type { SearchSource, SearchSuggestion, SearchSuggestionKind } from "../types";
import { createId } from "./utils";

const allowedKinds: SearchSuggestionKind[] = ["core", "fresh", "source"];
const allowedSources: SearchSource[] = [
  "reddit",
  "hacker_news",
  "stackoverflow",
  "facebook_groups",
  "custom_web",
  "google_places",
];

function cleanString(value: unknown) {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
}

function normalizePrompt(value: string) {
  return value.toLowerCase().replace(/\s+/g, " ").trim();
}

function cleanKind(value: unknown): SearchSuggestionKind {
  return typeof value === "string" && allowedKinds.includes(value as SearchSuggestionKind)
    ? (value as SearchSuggestionKind)
    : "core";
}

function cleanSource(value: unknown): SearchSource | undefined {
  return typeof value === "string" && allowedSources.includes(value as SearchSource)
    ? (value as SearchSource)
    : undefined;
}

export function sanitizeSearchSuggestions(value: unknown, existingPrompts: string[] = []): SearchSuggestion[] {
  if (!Array.isArray(value)) return [];
  const existing = new Set(existingPrompts.map(normalizePrompt));
  const seen = new Set<string>();
  const now = new Date().toISOString();

  const suggestions: SearchSuggestion[] = [];

  for (const rawItem of value) {
    if (!rawItem || typeof rawItem !== "object") continue;
    const item = rawItem as Record<string, unknown>;
    const query = cleanString(item.query);
    const normalized = normalizePrompt(query);
    if (!query || normalized.length < 3 || seen.has(normalized) || existing.has(normalized)) continue;
    seen.add(normalized);
    suggestions.push({
      id: cleanString(item.id) || createId("suggestion"),
      query,
      reason: cleanString(item.reason) || "Suggested from campaign context",
      source: cleanSource(item.source),
      kind: cleanKind(item.kind),
      createdAt: cleanString(item.createdAt) || now,
    });
  }

  return suggestions.slice(0, 24);
}

export function mergeSearchSuggestions(current: SearchSuggestion[] = [], next: SearchSuggestion[] = []) {
  const merged: SearchSuggestion[] = [];
  const seen = new Set<string>();

  for (const suggestion of [...current, ...next]) {
    const normalized = normalizePrompt(suggestion.query);
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    merged.push(suggestion);
  }

  return merged.slice(0, 36);
}

export { searchSuggestionPrompt } from "../prompts";
