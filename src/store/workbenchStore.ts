import {
  useCallback,
  useSyncExternalStore,
  type Dispatch,
  type SetStateAction,
} from "react";
import { createEmptyCampaign, defaultAppState } from "../data/defaults";
import type {
  AppState,
  Campaign,
  CampaignAssistantTask,
  CampaignCreateStep,
  CampaignFormTab,
  ResultRiskFilter,
  ResultSort,
  ResultStatusFilter,
  ResultWebsiteFilter,
  SearchSource,
  SettingsSectionKey,
  ViewKey,
} from "../types";

export interface WorkbenchUiState {
  loaded: boolean;
  view: ViewKey;
  lastAppView: ViewKey;
  activeSettingsSection: SettingsSectionKey;
  activeCampaignSection: CampaignFormTab;
  prompt: string;
  submittedPrompt: string;
  searchSourceOverride?: SearchSource;
  isRunning: boolean;
  runningSearchViewIds: string[];
  runStatus: string;
  resultSourceFilter: string;
  selectedSearchRunId?: string;
  pendingSearchRunDelete?: { campaignId: string; runId: string };
  pendingCampaignDeleteId?: string;
  pendingArchivedCleanupCampaignId?: string;
  pendingAiAnalysisPrompt?: {
    campaignId: string;
    searchRunId: string;
    opportunityIds: string[];
  };
  runningSearchViewId?: string;
  resultRiskFilter: ResultRiskFilter;
  resultStatusFilter: ResultStatusFilter;
  resultWebsiteFilter: ResultWebsiteFilter;
  hideWeakResults: boolean;
  resultSort: ResultSort;
  providerTestStatus: string;
  draftingOpportunityCounts: Record<string, number>;
  draftErrors: Record<string, string>;
  campaignAssistantBrief: string;
  campaignAssistantStatus: string;
  isFillingCampaign: boolean;
  campaignAssistantTask?: CampaignAssistantTask;
  regeneratingCampaignTextField?: string;
  generatingSuggestionCampaignId?: string;
  searchSuggestionIssue: string;
  sourceTargetAssistantSource?: SearchSource;
  composerFocusNonce: number;
  isCreatingCampaign: boolean;
  isEditingCampaign: boolean;
  newCampaignStep: CampaignCreateStep;
  newCampaignDraft: Campaign;
  newCampaignName: string;
  newCampaignDescription: string;
  newCampaignError: string;
  selectedOpportunityId?: string;
  ruleTestText: string;
  importText: string;
  sidebarCollapsed: boolean;
}

export interface WorkbenchStoreSnapshot {
  appState: AppState;
  ui: WorkbenchUiState;
}

function createInitialUiState(): WorkbenchUiState {
  return {
    loaded: false,
    view: "overview",
    lastAppView: "overview",
    activeSettingsSection: "providers",
    activeCampaignSection: "overview",
    prompt: "",
    submittedPrompt: "",
    searchSourceOverride: undefined,
    isRunning: false,
    runningSearchViewIds: [],
    runStatus: "Ready for a manual outreach search.",
    resultSourceFilter: "all",
    selectedSearchRunId: undefined,
    pendingSearchRunDelete: undefined,
    pendingCampaignDeleteId: undefined,
    pendingArchivedCleanupCampaignId: undefined,
    pendingAiAnalysisPrompt: undefined,
    runningSearchViewId: undefined,
    resultRiskFilter: "all",
    resultStatusFilter: "all",
    resultWebsiteFilter: "all",
    hideWeakResults: false,
    resultSort: "best_fit",
    providerTestStatus: "Not tested yet.",
    draftingOpportunityCounts: {},
    draftErrors: {},
    campaignAssistantBrief: "",
    campaignAssistantStatus: "Describe the campaign and let the agent fill the form.",
    isFillingCampaign: false,
    campaignAssistantTask: undefined,
    regeneratingCampaignTextField: undefined,
    generatingSuggestionCampaignId: undefined,
    searchSuggestionIssue: "",
    sourceTargetAssistantSource: undefined,
    composerFocusNonce: 0,
    isCreatingCampaign: false,
    isEditingCampaign: false,
    newCampaignStep: "brief",
    newCampaignDraft: createEmptyCampaign(""),
    newCampaignName: "",
    newCampaignDescription: "",
    newCampaignError: "",
    selectedOpportunityId: undefined,
    ruleTestText: "",
    importText: "",
    sidebarCollapsed: false,
  };
}

function resolveStateAction<T>(current: T, next: SetStateAction<T>) {
  return typeof next === "function" ? (next as (value: T) => T)(current) : next;
}

let snapshot: WorkbenchStoreSnapshot = {
  appState: defaultAppState,
  ui: createInitialUiState(),
};

const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

export const workbenchStore = {
  getSnapshot: () => snapshot,
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  setAppState(next: SetStateAction<AppState>) {
    const appState = resolveStateAction(snapshot.appState, next);
    if (appState === snapshot.appState) return;
    snapshot = { ...snapshot, appState };
    emit();
  },
  setUi(next: SetStateAction<WorkbenchUiState>) {
    const ui = resolveStateAction(snapshot.ui, next);
    if (ui === snapshot.ui) return;
    snapshot = { ...snapshot, ui };
    emit();
  },
  patchUi(next: Partial<WorkbenchUiState>) {
    snapshot = { ...snapshot, ui: { ...snapshot.ui, ...next } };
    emit();
  },
};

export function useWorkbenchStore<T>(selector: (state: WorkbenchStoreSnapshot) => T) {
  const current = useSyncExternalStore(
    workbenchStore.subscribe,
    workbenchStore.getSnapshot,
    workbenchStore.getSnapshot,
  );
  return selector(current);
}

export function useWorkbenchAppState(): [AppState, Dispatch<SetStateAction<AppState>>] {
  const appState = useWorkbenchStore((state) => state.appState);
  return [appState, workbenchStore.setAppState];
}

export function useWorkbenchUiField<K extends keyof WorkbenchUiState>(
  key: K,
): [WorkbenchUiState[K], Dispatch<SetStateAction<WorkbenchUiState[K]>>] {
  const value = useWorkbenchStore((state) => state.ui[key]);
  const setValue = useCallback(
    (next: SetStateAction<WorkbenchUiState[K]>) => {
      workbenchStore.setUi((current) => ({
        ...current,
        [key]: resolveStateAction(current[key], next),
      }));
    },
    [key],
  );
  return [value, setValue];
}
