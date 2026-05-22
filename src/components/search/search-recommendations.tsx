import { Lightbulb, Loader2, RefreshCcw, Search, Sparkles } from "lucide-react";
import type { Campaign, SearchSuggestion, SearchSuggestionKind } from "../../types";
import { sourceLabels } from "../../lib/sourceTargets";
import { SourceIcon } from "../opportunities/source-icon";
import { Button } from "../ui/button";

const sectionLabels: Record<SearchSuggestionKind, string> = {
  core: "Core angles",
  fresh: "Fresh angles",
  source: "Source-specific",
};

function normalizePrompt(value: string) {
  return value.toLowerCase().replace(/\s+/g, " ").trim();
}

function visibleSuggestions(campaign: Campaign, existingPrompts: string[]) {
  const existing = new Set(existingPrompts.map(normalizePrompt));
  const enabledSources = new Set(campaign.enabledSearchSources || []);
  const seen = new Set<string>();
  return (campaign.searchSuggestions || []).filter((suggestion) => {
    if (suggestion.source && !enabledSources.has(suggestion.source)) return false;
    const normalized = normalizePrompt(suggestion.query);
    if (!normalized || seen.has(normalized) || existing.has(normalized)) return false;
    seen.add(normalized);
    return true;
  });
}

function groupedSuggestions(suggestions: SearchSuggestion[]) {
  return (Object.keys(sectionLabels) as SearchSuggestionKind[])
    .map((kind) => ({
      kind,
      items: suggestions.filter((item) => item.kind === kind),
    }))
    .filter((group) => group.items.length);
}

export function SearchRecommendations({
  campaign,
  existingPrompts,
  currentPrompt,
  disabled,
  isGenerating,
  error,
  onSelect,
  onGenerateMore,
}: {
  campaign?: Campaign;
  existingPrompts: string[];
  currentPrompt: string;
  disabled?: boolean;
  isGenerating?: boolean;
  error?: string;
  onSelect: (query: string) => void;
  onGenerateMore: () => void;
}) {
  if (!campaign) return null;

  const suggestions = visibleSuggestions(campaign, existingPrompts);
  const groups = groupedSuggestions(suggestions);
  const current = normalizePrompt(currentPrompt);
  const hasSuggestions = suggestions.length > 0;

  return (
    <div className="mt-5 grid gap-4">
      <div className="flex min-w-0 items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <Lightbulb className="h-4 w-4 shrink-0 text-amber-500" />
          <h2 className="truncate text-sm font-semibold">Suggested angles</h2>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled || isGenerating}
          onClick={onGenerateMore}
        >
          {isGenerating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCcw className="h-3.5 w-3.5" />}
          {hasSuggestions ? "More" : "Generate"}
        </Button>
      </div>

      {error ? (
        <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900">
          {error}
        </div>
      ) : null}

      {!hasSuggestions ? (
        <div className="rounded-md border bg-muted/25 px-4 py-5 text-sm">
          <div className="font-medium">No AI angles yet</div>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            Generate campaign-specific angles, then choose one to fill the composer.
          </p>
        </div>
      ) : (
        groups.map((group) => (
          <section key={group.kind} className="min-w-0">
            <div className="mb-2 flex items-center gap-2 text-xs font-medium text-muted-foreground">
              {group.kind === "fresh" ? <Sparkles className="h-3.5 w-3.5" /> : <Search className="h-3.5 w-3.5" />}
              <span>{sectionLabels[group.kind]}</span>
            </div>
            <div className="grid gap-2">
              {group.items.map((item) => {
                const isSelected = current === normalizePrompt(item.query);
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => onSelect(item.query)}
                    className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-md border bg-white px-3 py-2.5 text-left text-sm transition hover:bg-muted/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50"
                  >
                    {item.source ? (
                      <SourceIcon source={sourceLabels[item.source] || item.source} compact />
                    ) : (
                      <Search className="h-4 w-4 text-muted-foreground" />
                    )}
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{item.query}</span>
                      <span className="mt-0.5 block truncate text-xs text-muted-foreground">{item.reason}</span>
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground">{isSelected ? "Selected" : "Use"}</span>
                  </button>
                );
              })}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
