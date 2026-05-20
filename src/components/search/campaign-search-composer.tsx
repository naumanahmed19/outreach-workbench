import type { FormEvent, ReactNode, Ref } from "react";
import { AlertTriangle, Loader2, SendHorizontal } from "lucide-react";
import type { Campaign, SearchTraceItem } from "../../types";
import { WorkbenchComposer } from "../composer/workbench-composer";
import { Button } from "../ui/button";
import { AgentTracePanel } from "./agent-trace-panel";
import { SearchRecommendations } from "./search-recommendations";

export function CampaignSearchComposer({
  campaign,
  textareaRef,
  value,
  onChange,
  onSubmit,
  status,
  searchIssue,
  searchTrace,
  isRunning,
  isAnotherSearchRunning,
  savedSearchPrompts,
  isGeneratingSuggestions,
  suggestionError,
  leftControls,
  onCopyTraceText,
  onSelectSuggestion,
  onGenerateSuggestions,
}: {
  campaign?: Campaign;
  textareaRef?: Ref<HTMLTextAreaElement>;
  value: string;
  onChange: (value: string) => void;
  onSubmit: (event: FormEvent) => void;
  status: string;
  searchIssue: string;
  searchTrace: SearchTraceItem[];
  isRunning: boolean;
  isAnotherSearchRunning: boolean;
  savedSearchPrompts: string[];
  isGeneratingSuggestions: boolean;
  suggestionError: string;
  leftControls?: ReactNode;
  onCopyTraceText: (value: string) => void | Promise<void>;
  onSelectSuggestion: (query: string) => void;
  onGenerateSuggestions: () => void;
}) {
  const prompt = value.trim();
  const submitDisabled = isRunning || isAnotherSearchRunning || !campaign?.enabled;
  const submitTitle = isAnotherSearchRunning
    ? "Wait for the current search to finish"
    : prompt
      ? "Search this prompt"
      : "Check latest for this campaign";
  const submitLabel = isRunning
    ? "Searching"
    : isAnotherSearchRunning
      ? "Wait"
      : prompt
        ? "Run prompt"
        : "Check latest";

  return (
    <form onSubmit={onSubmit} className="flex min-h-full items-start justify-center p-5 pt-12">
      <div className="w-full max-w-[760px]">
        <div className="mb-3 text-xs leading-5 text-muted-foreground">{status}</div>
        {searchIssue || isRunning || searchTrace.length ? (
          <div className="mb-3">
            {searchIssue ? (
              <div className="mb-2 flex items-start gap-2 border-l border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span className="leading-5">{searchIssue}</span>
              </div>
            ) : null}
            <AgentTracePanel trace={searchTrace} isRunning={isRunning} onCopyText={onCopyTraceText} />
          </div>
        ) : null}
        <WorkbenchComposer
          textareaRef={textareaRef}
          value={value}
          onChange={onChange}
          placeholder='Optional: narrow this campaign, or paste a Reddit/HN/SO URL. Example: "nursing salary uk"'
          textareaClassName="max-h-40 min-h-14"
          leftControls={leftControls}
          rightControls={
            <Button
              type="submit"
              disabled={submitDisabled}
              className="h-9 shrink-0 rounded-full px-3"
              title={submitTitle}
            >
              {isRunning ? <Loader2 className="h-4 w-4 animate-spin" /> : <SendHorizontal className="h-4 w-4" />}
              <span>{submitLabel}</span>
            </Button>
          }
        />
        <SearchRecommendations
          campaign={campaign}
          existingPrompts={savedSearchPrompts}
          currentPrompt={value}
          disabled={isRunning || isAnotherSearchRunning}
          isGenerating={isGeneratingSuggestions}
          error={suggestionError}
          onSelect={onSelectSuggestion}
          onGenerateMore={onGenerateSuggestions}
        />
      </div>
    </form>
  );
}
