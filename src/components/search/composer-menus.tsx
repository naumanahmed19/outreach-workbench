import { useState } from "react";
import { Popover as BasePopover } from "@base-ui-components/react/popover";
import { Bot, Check, ChevronDown, Flag, Search, SlidersHorizontal } from "lucide-react";
import { Input } from "../ui/input";
import { defaultOpenAiModel, fallbackCodexModelOptions, providerOptions, searchDateRangeOptions, searchProviderOptions, searchResultLimitOptions, searchSortOptions, searchSourceOptions } from "../../data/appOptions";
import { campaignTypeLabel, campaignTypeOptions } from "../../data/campaignTypes";
import { providerLabel } from "../../lib/providerLabels";
import { cn } from "../../lib/utils";
import type { AppSettings, Campaign, CampaignType, SearchDateRange, SearchSort, SearchSource } from "../../types";

function selectedCampaignSources(campaign?: Campaign) {
  return campaign?.enabledSearchSources || [];
}

function sourceSelectionSummary(campaign?: Campaign, selectedSource?: SearchSource) {
  if (selectedSource) {
    return searchSourceOptions.find((source) => source.id === selectedSource)?.label || selectedSource;
  }
  const sources = selectedCampaignSources(campaign);
  if (!sources.length) return "No sources";
  if (sources.length === searchSourceOptions.length) return "All sources";
  if (sources.length === 1) {
    return searchSourceOptions.find((source) => source.id === sources[0])?.label || sources[0];
  }
  return `${sources.length} sources`;
}

function searchDateRangeLabel(value: SearchDateRange) {
  return searchDateRangeOptions.find((option) => option.id === value)?.label || "1y";
}

function searchSortLabel(value: SearchSort) {
  return searchSortOptions.find((option) => option.id === value)?.label || "Best match";
}

function composerProviderSummary(settings: AppSettings) {
  const parts = [providerLabel(settings.provider)];
  if (settings.llmModel) parts.push(settings.llmModel);
  if (settings.provider !== "codex") parts.push(providerLabel(settings.searchProvider));
  parts.push(settings.enableAiScoring ? "AI score" : "Fast score");
  return parts.join(" · ");
}

function composerSearchOptionsSummary(settings: AppSettings) {
  return `${settings.maxSearchResults} results · ${searchDateRangeLabel(settings.searchDateRange)} · ${searchSortLabel(settings.searchSort)}`;
}

export function CampaignTypeMenu({
  campaign,
  onUpdateCampaign,
}: {
  campaign: Campaign;
  onUpdateCampaign: (campaign: Campaign) => void;
}) {
  const [open, setOpen] = useState(false);

  function setCampaignType(type: CampaignType) {
    onUpdateCampaign({ ...campaign, type });
    setOpen(false);
  }

  return (
    <BasePopover.Root open={open} onOpenChange={setOpen} modal={false}>
      <BasePopover.Trigger
        type="button"
        aria-label="Campaign type"
        className="inline-flex h-8 max-w-[220px] items-center gap-1.5 rounded-md px-2 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Flag className="h-3.5 w-3.5 shrink-0" />
        <span className="min-w-0 truncate">{campaignTypeLabel(campaign.type)}</span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
      </BasePopover.Trigger>
      <BasePopover.Portal>
        <BasePopover.Positioner sideOffset={8} align="start" className="z-50">
          <BasePopover.Popup className="w-80 rounded-md border bg-popover p-2 text-popover-foreground shadow-lg outline-none">
            <div className="px-2 pb-1 text-[11px] font-medium uppercase tracking-normal text-muted-foreground">
              Campaign type
            </div>
            <div className="grid gap-1">
              {campaignTypeOptions.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setCampaignType(option.id)}
                  className={cn(
                    "flex items-start justify-between gap-3 rounded-sm px-2 py-2 text-left text-xs transition hover:bg-muted",
                    campaign.type === option.id && "bg-muted text-foreground",
                  )}
                >
                  <span className="min-w-0">
                    <span className="block font-medium">{option.label}</span>
                    <span className="mt-0.5 block leading-4 text-muted-foreground">{option.description}</span>
                  </span>
                  {campaign.type === option.id ? <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" /> : null}
                </button>
              ))}
            </div>
          </BasePopover.Popup>
        </BasePopover.Positioner>
      </BasePopover.Portal>
    </BasePopover.Root>
  );
}

export function ComposerProviderMenu({
  settings,
  codexModels,
  openCodeModels,
  openCodeStatus,
  ollamaModels,
  ollamaStatus,
  onUpdateSettings,
}: {
  settings: AppSettings;
  codexModels: string[];
  openCodeModels: string[];
  openCodeStatus: string;
  ollamaModels: string[];
  ollamaStatus: string;
  onUpdateSettings: (settings: Partial<AppSettings>) => void;
}) {
  const codexOptions = codexModels.length ? codexModels : fallbackCodexModelOptions;
  const openCodeOptions = openCodeModels.includes(settings.llmModel)
    ? openCodeModels
    : [settings.llmModel, ...openCodeModels].filter(Boolean);
  const ollamaOptions = ollamaModels.includes(settings.llmModel)
    ? ollamaModels
    : [settings.llmModel, ...ollamaModels].filter(Boolean);
  const [open, setOpen] = useState(false);

  return (
    <BasePopover.Root open={open} onOpenChange={setOpen} modal={false}>
      <BasePopover.Trigger
        type="button"
        aria-label="Provider and model"
        className="inline-flex h-8 max-w-[360px] items-center gap-1.5 rounded-md px-2 text-xs text-blue-600 transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Bot className="h-3.5 w-3.5 shrink-0" />
        <span className="min-w-0 truncate">{composerProviderSummary(settings)}</span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
      </BasePopover.Trigger>
      <BasePopover.Portal>
        <BasePopover.Positioner sideOffset={8} align="start" className="z-50">
          <BasePopover.Popup className="w-72 rounded-md border bg-popover p-2 text-popover-foreground shadow-lg outline-none">
            <div className="px-2 pb-1 text-[11px] font-medium uppercase tracking-normal text-muted-foreground">
              Provider
            </div>
            <div className="grid gap-1">
              {providerOptions.map((provider) => (
                <button
                  key={provider}
                  type="button"
                  onClick={() => onUpdateSettings({ provider })}
                  className={cn(
                    "flex h-8 items-center justify-between rounded-sm px-2 text-left text-xs transition hover:bg-muted",
                    settings.provider === provider && "bg-muted text-foreground",
                  )}
                >
                  <span>{providerLabel(provider)}</span>
                  {settings.provider === provider ? <Check className="h-3.5 w-3.5" /> : null}
                </button>
              ))}
            </div>

            <div className="mt-3 border-t pt-3">
              <div className="px-2 pb-1 text-[11px] font-medium uppercase tracking-normal text-muted-foreground">
                Model
              </div>
              {settings.provider === "codex" ? (
                <div className="grid gap-1">
                  {codexOptions.map((model) => (
                    <button
                      key={model}
                      type="button"
                      onClick={() => {
                        onUpdateSettings({ llmModel: model });
                        setOpen(false);
                      }}
                      className={cn(
                        "flex h-8 items-center justify-between rounded-sm px-2 text-left text-xs transition hover:bg-muted",
                        settings.llmModel === model && "bg-muted text-foreground",
                      )}
                    >
                      <span>{model}</span>
                      {settings.llmModel === model ? <Check className="h-3.5 w-3.5" /> : null}
                    </button>
                  ))}
                </div>
              ) : settings.provider === "opencode" && openCodeOptions.length ? (
                <div className="grid gap-1">
                  {openCodeOptions.map((model) => (
                    <button
                      key={model}
                      type="button"
                      onClick={() => {
                        onUpdateSettings({ llmModel: model });
                        setOpen(false);
                      }}
                      className={cn(
                        "flex h-8 items-center justify-between rounded-sm px-2 text-left text-xs transition hover:bg-muted",
                        settings.llmModel === model && "bg-muted text-foreground",
                      )}
                    >
                      <span className="truncate">{model}</span>
                      {settings.llmModel === model ? <Check className="h-3.5 w-3.5" /> : null}
                    </button>
                  ))}
                  {openCodeStatus ? (
                    <div className="px-2 pt-1 text-xs text-muted-foreground">{openCodeStatus}</div>
                  ) : null}
                </div>
              ) : settings.provider === "ollama" && ollamaOptions.length ? (
                <div className="grid gap-1">
                  {ollamaOptions.map((model) => (
                    <button
                      key={model}
                      type="button"
                      onClick={() => {
                        onUpdateSettings({ llmModel: model });
                        setOpen(false);
                      }}
                      className={cn(
                        "flex h-8 items-center justify-between rounded-sm px-2 text-left text-xs transition hover:bg-muted",
                        settings.llmModel === model && "bg-muted text-foreground",
                      )}
                    >
                      <span className="truncate">{model}</span>
                      {settings.llmModel === model ? <Check className="h-3.5 w-3.5" /> : null}
                    </button>
                  ))}
                  {ollamaStatus ? <div className="px-2 pt-1 text-xs text-muted-foreground">{ollamaStatus}</div> : null}
                </div>
              ) : (
                <div className="grid gap-1">
                  <Input
                    aria-label="LLM model"
                    value={settings.llmModel}
                    onChange={(event) => onUpdateSettings({ llmModel: event.target.value })}
                    placeholder={settings.provider === "ollama" ? "llama3.1, qwen3-coder:latest" : settings.provider === "openai" ? defaultOpenAiModel : "local-model"}
                    className="h-8 text-xs"
                  />
                  {settings.provider === "opencode" && openCodeStatus ? (
                    <div className="px-1 text-xs text-muted-foreground">{openCodeStatus}</div>
                  ) : null}
                  {settings.provider === "ollama" && ollamaStatus ? (
                    <div className="px-1 text-xs text-muted-foreground">{ollamaStatus}</div>
                  ) : null}
                </div>
              )}
            </div>

            <div className="mt-3 border-t pt-3">
              <div className="px-2 pb-1 text-[11px] font-medium uppercase tracking-normal text-muted-foreground">
                Scoring
              </div>
              <button
                type="button"
                onClick={() => onUpdateSettings({ enableAiScoring: !settings.enableAiScoring })}
                className={cn(
                  "flex w-full items-center justify-between rounded-sm px-2 py-2 text-left text-xs transition hover:bg-muted",
                  settings.enableAiScoring && "bg-muted text-foreground",
                )}
              >
                <span>
                  <span className="block font-medium">AI scoring</span>
                  <span className="mt-0.5 block text-muted-foreground">
                    {settings.enableAiScoring ? "Deeper but slower per-thread scoring" : "Off: fast local ranking"}
                  </span>
                </span>
                {settings.enableAiScoring ? <Check className="h-3.5 w-3.5" /> : null}
              </button>
            </div>

            {settings.provider !== "codex" ? (
              <div className="mt-3 border-t pt-3">
                <div className="px-2 pb-1 text-[11px] font-medium uppercase tracking-normal text-muted-foreground">
                  Search
                </div>
                <div className="grid gap-1">
                  {searchProviderOptions.map((provider) => (
                    <button
                      key={provider}
                      type="button"
                      onClick={() => {
                        onUpdateSettings({ searchProvider: provider });
                        setOpen(false);
                      }}
                      className={cn(
                        "flex h-8 items-center justify-between rounded-sm px-2 text-left text-xs transition hover:bg-muted",
                        settings.searchProvider === provider && "bg-muted text-foreground",
                      )}
                    >
                      <span>{providerLabel(provider)}</span>
                      {settings.searchProvider === provider ? <Check className="h-3.5 w-3.5" /> : null}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </BasePopover.Popup>
        </BasePopover.Positioner>
      </BasePopover.Portal>
    </BasePopover.Root>
  );
}

export function ComposerSourceMenu({
  campaign,
  selectedSource,
  onSelectedSourceChange,
}: {
  campaign?: Campaign;
  selectedSource?: SearchSource;
  onSelectedSourceChange: (source?: SearchSource) => void;
}) {
  const [open, setOpen] = useState(false);
  const enabledSources = selectedCampaignSources(campaign);
  const visibleSources = searchSourceOptions.filter((source) => enabledSources.includes(source.id));
  const activeSelectedSource = selectedSource && enabledSources.includes(selectedSource) ? selectedSource : undefined;

  function selectSource(source?: SearchSource) {
    onSelectedSourceChange(source);
    setOpen(false);
  }

  return (
    <BasePopover.Root open={open} onOpenChange={setOpen} modal={false}>
      <BasePopover.Trigger
        type="button"
        aria-label="Search sources"
        className="inline-flex h-8 max-w-[180px] items-center gap-1.5 rounded-md px-2 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Search className="h-3.5 w-3.5 shrink-0" />
        <span className="min-w-0 truncate">{sourceSelectionSummary(campaign, activeSelectedSource)}</span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
      </BasePopover.Trigger>
      <BasePopover.Portal>
        <BasePopover.Positioner sideOffset={8} align="start" className="z-50">
          <BasePopover.Popup className="w-56 rounded-md border bg-popover p-2 text-popover-foreground shadow-lg outline-none">
            <div className="px-2 pb-1 text-[11px] font-medium uppercase tracking-normal text-muted-foreground">
              Search source
            </div>
            <div className="grid gap-1">
              {visibleSources.length ? (
                <>
                  <button
                    type="button"
                    disabled={!campaign}
                    onClick={() => selectSource(undefined)}
                    className={cn(
                      "flex items-center justify-between rounded-sm px-2 py-2 text-left text-xs transition hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50",
                      !activeSelectedSource && "bg-muted text-foreground",
                    )}
                  >
                    <span>
                      <span className="block font-medium">All enabled sources</span>
                      <span className="mt-0.5 block text-muted-foreground">Use the campaign source setup.</span>
                    </span>
                    {!activeSelectedSource ? <Check className="h-3.5 w-3.5" /> : null}
                  </button>
                  {visibleSources.map((source) => {
                    const checked = activeSelectedSource === source.id;
                    return (
                      <button
                        key={source.id}
                        type="button"
                        disabled={!campaign}
                        onClick={() => selectSource(source.id)}
                        className={cn(
                          "flex h-8 items-center justify-between rounded-sm px-2 text-left text-xs transition hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50",
                          checked && "bg-muted text-foreground",
                        )}
                      >
                        <span>{source.label}</span>
                        {checked ? <Check className="h-3.5 w-3.5" /> : null}
                      </button>
                    );
                  })}
                </>
              ) : (
                <div className="px-2 py-2 text-xs leading-5 text-muted-foreground">
                  Enable at least one source in campaign settings.
                </div>
              )}
            </div>
          </BasePopover.Popup>
        </BasePopover.Positioner>
      </BasePopover.Portal>
    </BasePopover.Root>
  );
}

export function ComposerSearchOptionsMenu({
  settings,
  onUpdateSettings,
}: {
  settings: AppSettings;
  onUpdateSettings: (settings: Partial<AppSettings>) => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <BasePopover.Root open={open} onOpenChange={setOpen} modal={false}>
      <BasePopover.Trigger
        type="button"
        aria-label="Search options"
        className="inline-flex h-8 max-w-[220px] items-center gap-1.5 rounded-md px-2 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
        <span className="min-w-0 truncate">{composerSearchOptionsSummary(settings)}</span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
      </BasePopover.Trigger>
      <BasePopover.Portal>
        <BasePopover.Positioner sideOffset={8} align="start" className="z-50">
          <BasePopover.Popup className="w-72 rounded-md border bg-popover p-2 text-popover-foreground shadow-lg outline-none">
            <div className="px-2 pb-1 text-[11px] font-medium uppercase tracking-normal text-muted-foreground">
              Results
            </div>
            <div className="grid grid-cols-4 gap-1">
              {searchResultLimitOptions.map((count) => (
                <button
                  key={count}
                  type="button"
                  onClick={() => onUpdateSettings({ maxSearchResults: count })}
                  className={cn(
                    "flex h-8 items-center justify-center rounded-sm px-2 text-xs transition hover:bg-muted",
                    settings.maxSearchResults === count && "bg-muted text-foreground",
                  )}
                >
                  {count}
                </button>
              ))}
            </div>

            <div className="mt-3 border-t pt-3">
              <div className="px-2 pb-1 text-[11px] font-medium uppercase tracking-normal text-muted-foreground">
                Date range
              </div>
              <div className="grid gap-1">
                {searchDateRangeOptions.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => onUpdateSettings({ searchDateRange: option.id })}
                    className={cn(
                      "flex items-center justify-between rounded-sm px-2 py-2 text-left text-xs transition hover:bg-muted",
                      settings.searchDateRange === option.id && "bg-muted text-foreground",
                    )}
                  >
                    <span>
                      <span className="block font-medium">{option.label}</span>
                      <span className="mt-0.5 block text-muted-foreground">{option.description}</span>
                    </span>
                    {settings.searchDateRange === option.id ? <Check className="h-3.5 w-3.5" /> : null}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-3 border-t pt-3">
              <div className="px-2 pb-1 text-[11px] font-medium uppercase tracking-normal text-muted-foreground">
                Sort
              </div>
              <div className="grid gap-1">
                {searchSortOptions.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => {
                      onUpdateSettings({ searchSort: option.id });
                      setOpen(false);
                    }}
                    className={cn(
                      "flex items-center justify-between rounded-sm px-2 py-2 text-left text-xs transition hover:bg-muted",
                      settings.searchSort === option.id && "bg-muted text-foreground",
                    )}
                  >
                    <span>
                      <span className="block font-medium">{option.label}</span>
                      <span className="mt-0.5 block text-muted-foreground">{option.description}</span>
                    </span>
                    {settings.searchSort === option.id ? <Check className="h-3.5 w-3.5" /> : null}
                  </button>
                ))}
              </div>
            </div>
          </BasePopover.Popup>
        </BasePopover.Positioner>
      </BasePopover.Portal>
    </BasePopover.Root>
  );
}
