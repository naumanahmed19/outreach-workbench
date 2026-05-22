import { useState } from "react";
import { defaultSearchSteps, shouldRetireRunningTrace } from "../data/searchTrace";
import { createId } from "../lib/utils";
import type { PipelineProgressEvent, SearchProgressStep, SearchTraceItem } from "../types";

export interface SearchViewProgress {
  issue: string;
  steps: SearchProgressStep[];
  trace: SearchTraceItem[];
  status: string;
  startedAt: number;
}

export type SearchProgressByViewId = Record<string, SearchViewProgress>;

function createSearchProgress(status = ""): SearchViewProgress {
  return {
    issue: "",
    steps: defaultSearchSteps.map((step) => ({ ...step })),
    trace: [],
    status,
    startedAt: Date.now(),
  };
}

export function useSearchProgress() {
  const [progressByViewId, setProgressByViewId] = useState<SearchProgressByViewId>({});
  const [searchTraceViewId, setSearchTraceViewId] = useState<string>();
  const activeProgress = searchTraceViewId ? progressByViewId[searchTraceViewId] : undefined;

  function resetSearchProgress(viewId?: string, status = "") {
    if (!viewId) {
      setProgressByViewId({});
      return;
    }
    setProgressByViewId((current) => ({
      ...current,
      [viewId]: createSearchProgress(status),
    }));
  }

  function clearSearchProgress(viewId?: string) {
    if (!viewId) {
      setSearchTraceViewId(undefined);
      setProgressByViewId({});
      return;
    }
    setProgressByViewId((current) => {
      const { [viewId]: _removed, ...next } = current;
      return next;
    });
    if (searchTraceViewId === viewId) setSearchTraceViewId(undefined);
  }

  function setSearchIssue(viewId: string | undefined, message: string) {
    if (!viewId) return;
    setProgressByViewId((current) => {
      const progress = current[viewId] || createSearchProgress();
      return {
        ...current,
        [viewId]: { ...progress, issue: message },
      };
    });
  }

  function setSearchStatus(viewId: string | undefined, status: string) {
    if (!viewId) return;
    setProgressByViewId((current) => {
      const progress = current[viewId] || createSearchProgress(status);
      return {
        ...current,
        [viewId]: { ...progress, status },
      };
    });
  }

  function markRunningSearchStepsErrored(viewId: string | undefined, message: string) {
    if (!viewId) return;
    setProgressByViewId((current) => {
      const progress = current[viewId] || createSearchProgress();
      return {
        ...current,
        [viewId]: {
          ...progress,
          steps: progress.steps.map((step) =>
            step.status === "running" ? { ...step, status: "error", detail: message } : step,
          ),
        },
      };
    });
  }

  function updateSearchProgress(viewId: string | undefined, event: PipelineProgressEvent) {
    if (!viewId) return;
    setProgressByViewId((current) => {
      const progress = current[viewId] || createSearchProgress();
      const nextSteps = progress.steps.map((step) =>
        step.stage === event.stage
          ? { ...step, label: event.label, status: event.status, detail: event.detail || step.detail }
          : step,
      );
      const shouldAddTrace =
        event.traceTitle || event.traceInput !== undefined || event.traceOutput !== undefined || event.traceMeta !== undefined;
      const retiredTrace = shouldRetireRunningTrace(event.status)
        ? progress.trace.map((item) =>
            item.stage === event.stage && item.status === "running" ? { ...item, status: event.status } : item,
          )
        : progress.trace;
      const nextTrace = shouldAddTrace
        ? [
            ...retiredTrace,
            {
              id: createId("trace"),
              stage: event.stage,
              label: event.label,
              status: event.status,
              detail: event.detail || "",
              title: event.traceTitle || event.label,
              elapsedMs: Date.now() - progress.startedAt,
              input: event.traceInput,
              output: event.traceOutput,
              meta: event.traceMeta,
            },
          ]
        : retiredTrace;

      return {
        ...current,
        [viewId]: {
          ...progress,
          steps: nextSteps,
          trace: nextTrace,
        },
      };
    });
  }

  return {
    progressByViewId,
    searchIssue: activeProgress?.issue || "",
    setSearchIssue,
    setSearchStatus,
    searchSteps: activeProgress?.steps || defaultSearchSteps,
    searchTrace: activeProgress?.trace || [],
    searchTraceViewId,
    setSearchTraceViewId,
    resetSearchProgress,
    clearSearchProgress,
    markRunningSearchStepsErrored,
    updateSearchProgress,
  };
}
