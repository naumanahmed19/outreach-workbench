import { Button } from "../components/ui/button";
import { Textarea } from "../components/ui/textarea";
import { SectionHeader } from "../components/layout/section-header";
import { ModelControl } from "../components/settings/model-control";
import {
  SettingsInput,
  SettingsPanel,
  SettingsRow,
  SettingsSegmented,
  SettingsSelect,
  SettingsToggle,
} from "../components/settings/settings-form";
import {
  openAiApiBaseUrl,
  providerOptions,
  searchDateRangeOptions,
  searchResultLimitOptions,
  searchSortOptions,
  settingsSections,
} from "../data/appOptions";
import packageJson from "../../package.json";
import { providerLabel } from "../lib/providerLabels";
import type {
  AppSettings,
  ProviderKind,
  SearchDateRange,
  SearchProviderKind,
  SearchSort,
  SettingsSectionKey,
} from "../types";

const appVersion = packageJson.version;

export function SettingsScreen({
  settings,
  activeSection,
  searchProviderOptions,
  codexModels,
  openCodeModels,
  openCodeStatus,
  ollamaModels,
  ollamaStatus,
  providerTestStatus,
  onUpdate,
  onTestLLM,
  onTestSearch,
  exportJson,
  importText,
  onImportText,
  onImport,
}: {
  settings: AppSettings;
  activeSection: SettingsSectionKey;
  searchProviderOptions: SearchProviderKind[];
  codexModels: string[];
  openCodeModels: string[];
  openCodeStatus: string;
  ollamaModels: string[];
  ollamaStatus: string;
  providerTestStatus: string;
  onUpdate: (settings: Partial<AppSettings>) => void;
  onTestLLM: () => void;
  onTestSearch: () => void;
  exportJson: string;
  importText: string;
  onImportText: (value: string) => void;
  onImport: () => void;
}) {
  const section = settingsSections.find((item) => item.key === activeSection) || settingsSections[0];
  const isOpenAiProvider = settings.provider === "openai";

  return (
    <div className="flex h-full min-h-0 flex-col">
      <SectionHeader title={section.label} description={section.description} />
      <div className="scrollbar-soft min-h-0 flex-1 overflow-y-auto px-5 py-8">
        <div className="mx-auto grid w-full max-w-[800px] gap-7">
          {activeSection === "general" ? (
            <SettingsPanel title="General">
              <SettingsRow title="Browser behavior" description="Choose what happens when opening discussion threads.">
                <SettingsSelect
                  value={settings.browserBehavior}
                  onChange={(event) => onUpdate({ browserBehavior: event.target.value as AppSettings["browserBehavior"] })}
                >
                  <option value="system">Open with system browser</option>
                  <option value="copy_only">Copy only</option>
                </SettingsSelect>
              </SettingsRow>
              <SettingsRow title="Request timeout" description="Maximum time local provider requests can run before stopping.">
                <SettingsInput
                  type="number"
                  value={settings.requestTimeoutMs}
                  onChange={(event) => onUpdate({ requestTimeoutMs: Number(event.target.value) })}
                />
              </SettingsRow>
              <SettingsRow title="Manual final submit" description="Keep final posting in your hands. Automation never submits a final reply.">
                <SettingsToggle
                  checked={settings.requireManualFinalSubmit}
                  onCheckedChange={(requireManualFinalSubmit) => onUpdate({ requireManualFinalSubmit })}
                />
              </SettingsRow>
              <SettingsRow title="Local database location" description="Where this workspace stores app data on this computer.">
                <SettingsInput readOnly value={settings.databaseLocation} className="max-w-80" />
              </SettingsRow>
            </SettingsPanel>
          ) : null}

          {activeSection === "providers" ? (
            <SettingsPanel title="Providers">
              <SettingsRow title="LLM provider" description="Choose which model provider fills campaigns and drafts replies.">
                <SettingsSelect
                  value={settings.provider}
                  onChange={(event) => onUpdate({ provider: event.target.value as ProviderKind })}
                >
                  {providerOptions.map((provider) => (
                    <option key={provider} value={provider}>
                      {providerLabel(provider)}
                    </option>
                  ))}
                </SettingsSelect>
              </SettingsRow>
              <SettingsRow title="Model" description="Model used for prompt enhancement, campaign setup, and drafting.">
                <ModelControl
                  provider={settings.provider}
                  model={settings.llmModel}
                  codexModels={codexModels}
                  openCodeModels={openCodeModels}
                  openCodeStatus={openCodeStatus}
                  ollamaModels={ollamaModels}
                  ollamaStatus={ollamaStatus}
                  onChange={(model) => onUpdate({ llmModel: model })}
                  controlClassName="w-full min-w-52 max-w-[420px] justify-between"
                />
              </SettingsRow>
              <SettingsRow
                title={isOpenAiProvider ? "OpenAI API base URL" : "OpenAI-compatible base URL"}
                description={
                  isOpenAiProvider
                    ? "OpenAI requests are sent to the official API endpoint."
                    : "Endpoint for Ollama, LM Studio, or compatible hosted APIs."
                }
              >
                {isOpenAiProvider ? (
                  <SettingsInput readOnly value={openAiApiBaseUrl} />
                ) : (
                  <SettingsInput
                    value={settings.openAiCompatibleBaseUrl}
                    onChange={(event) => onUpdate({ openAiCompatibleBaseUrl: event.target.value })}
                  />
                )}
              </SettingsRow>
              <SettingsRow
                title={isOpenAiProvider ? "OpenAI API key" : "API key"}
                description={
                  isOpenAiProvider
                    ? "Used only for OpenAI API requests from this machine; stored in local app state."
                    : "Optional for local providers; stored only in this local app state."
                }
              >
                <SettingsInput
                  type="password"
                  value={isOpenAiProvider ? settings.openAiApiKey : settings.openAiCompatibleApiKey}
                  onChange={(event) =>
                    onUpdate(
                      isOpenAiProvider
                        ? { openAiApiKey: event.target.value }
                        : { openAiCompatibleApiKey: event.target.value },
                    )
                  }
                  placeholder="sk-..."
                />
              </SettingsRow>
              <SettingsRow title="Provider check" description={providerTestStatus}>
                <Button variant="outline" size="sm" onClick={onTestLLM}>
                  Test LLM
                </Button>
              </SettingsRow>
            </SettingsPanel>
          ) : null}

          {activeSection === "search" ? (
            <SettingsPanel title="Search">
              <SettingsRow title="Search provider" description="Choose the backend used to discover discussion threads.">
                {settings.provider !== "codex" ? (
                  <SettingsSelect
                    value={settings.searchProvider}
                    onChange={(event) => onUpdate({ searchProvider: event.target.value as SearchProviderKind })}
                  >
                    {searchProviderOptions.map((provider) => (
                      <option key={provider} value={provider}>
                        {providerLabel(provider)}
                      </option>
                    ))}
                  </SettingsSelect>
                ) : (
                  <SettingsInput readOnly value="Codex web search" />
                )}
              </SettingsRow>
              <SettingsRow title="Max search results" description="How many results to keep for each search run.">
                <SettingsSelect
                  value={settings.maxSearchResults}
                  onChange={(event) => onUpdate({ maxSearchResults: Number(event.target.value) })}
                >
                  {searchResultLimitOptions.map((count) => (
                    <option key={count} value={count}>
                      {count}
                    </option>
                  ))}
                </SettingsSelect>
              </SettingsRow>
              <SettingsRow title="Date range" description="Default freshness window for search providers.">
                <SettingsSelect
                  value={settings.searchDateRange}
                  onChange={(event) => onUpdate({ searchDateRange: event.target.value as SearchDateRange })}
                >
                  {searchDateRangeOptions.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.label}
                    </option>
                  ))}
                </SettingsSelect>
              </SettingsRow>
              <SettingsRow title="Search sort" description="Default result ordering for provider searches.">
                <SettingsSelect
                  value={settings.searchSort}
                  onChange={(event) => onUpdate({ searchSort: event.target.value as SearchSort })}
                >
                  {searchSortOptions.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.label}
                    </option>
                  ))}
                </SettingsSelect>
              </SettingsRow>
              <SettingsRow title="Google Places API key" description="Used only for Local Businesses searches from this machine.">
                <SettingsInput
                  type="password"
                  value={settings.googlePlacesApiKey}
                  onChange={(event) => onUpdate({ googlePlacesApiKey: event.target.value })}
                  placeholder="AIza..."
                />
              </SettingsRow>
              <SettingsRow title="Default local search location" description='Used to resolve "near me" and "local area" in Local Businesses searches.'>
                <SettingsInput
                  value={settings.localBusinessDefaultLocation}
                  onChange={(event) => onUpdate({ localBusinessDefaultLocation: event.target.value })}
                  placeholder="City, region, country"
                />
              </SettingsRow>
              <SettingsRow title="Scoring mode" description="Fast local ranking is quick; AI scoring is deeper but slower.">
                <SettingsToggle
                  checked={settings.enableAiScoring}
                  onCheckedChange={(enableAiScoring) => onUpdate({ enableAiScoring })}
                />
              </SettingsRow>
              <SettingsRow title="Search check" description={providerTestStatus}>
                <Button variant="outline" size="sm" onClick={onTestSearch}>
                  Test search
                </Button>
              </SettingsRow>
            </SettingsPanel>
          ) : null}

          {activeSection === "appearance" ? (
            <SettingsPanel title="Appearance">
              <SettingsRow title="Theme" description="Choose the app color mode.">
                <SettingsSegmented
                  value={settings.theme}
                  options={[
                    { value: "light", label: "Light" },
                    { value: "system", label: "System" },
                  ]}
                  onChange={(theme) => onUpdate({ theme })}
                />
              </SettingsRow>
            </SettingsPanel>
          ) : null}

          {activeSection === "data" ? (
            <SettingsPanel title="Import/export JSON">
              <div className="grid gap-4 border-b px-3 py-3 md:grid-cols-2">
                <div className="grid gap-2">
                  <div>
                    <div className="text-sm font-medium">Export</div>
                    <div className="mt-1 text-sm text-muted-foreground">Current local app state.</div>
                  </div>
                  <Textarea readOnly value={exportJson} className="min-h-60 font-mono text-xs" />
                </div>
                <div className="grid gap-2">
                  <div>
                    <div className="text-sm font-medium">Import</div>
                    <div className="mt-1 text-sm text-muted-foreground">Paste exported app JSON to restore it.</div>
                  </div>
                  <Textarea
                    value={importText}
                    onChange={(event) => onImportText(event.target.value)}
                    className="min-h-60 font-mono text-xs"
                  />
                </div>
              </div>
              <SettingsRow title="Import workbench data" description="Replace local state with the JSON above.">
                <Button onClick={onImport} disabled={!importText.trim()}>
                  Import
                </Button>
              </SettingsRow>
            </SettingsPanel>
          ) : null}

          {activeSection === "about" ? (
            <SettingsPanel title="About Outreach Workbench">
              <SettingsRow title="App" description="Find reply-ready conversations.">
                <div className="w-full max-w-[420px] text-sm font-medium">Outreach Workbench</div>
              </SettingsRow>
              <SettingsRow title="Version" description="Current installed app version.">
                <div className="w-full max-w-[420px] text-sm text-muted-foreground">{appVersion}</div>
              </SettingsRow>
              <SettingsRow
                title="Purpose"
                description="Discover relevant discussion threads and local leads, rank fit, and prepare manual outreach replies."
              >
                <div className="w-full max-w-[420px] text-sm text-muted-foreground">Opportunity discovery workspace</div>
              </SettingsRow>
              <SettingsRow
                title="Local-first"
                description="Workspace data is stored on this computer unless you export it or send a request through a configured provider."
              >
                <div className="w-full max-w-[420px] text-sm text-muted-foreground">Desktop workspace</div>
              </SettingsRow>
              <SettingsRow
                title="Posting model"
                description="The app can draft and check replies, but final posting stays manual."
              >
                <div className="w-full max-w-[420px] text-sm text-muted-foreground">Manual final submit</div>
              </SettingsRow>
              <SettingsRow title="Active AI provider" description="Used for campaign setup, analysis, and draft generation.">
                <div className="w-full max-w-[420px] text-sm text-muted-foreground">{providerLabel(settings.provider)}</div>
              </SettingsRow>
            </SettingsPanel>
          ) : null}
        </div>
      </div>
    </div>
  );
}
