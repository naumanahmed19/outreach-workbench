import type {
  PipelineProgressStage,
  PipelineProgressStatus,
  SearchProgressStep,
  SearchTraceItem,
} from "../types";

export const defaultSearchSteps: SearchProgressStep[] = [
  { stage: "enhance_prompt", label: "Brief", status: "pending", detail: "Waiting" },
  { stage: "generate_queries", label: "Plan", status: "pending", detail: "Waiting" },
  { stage: "search_sources", label: "Search", status: "pending", detail: "Waiting" },
  { stage: "deduplicate_results", label: "Dedupe", status: "pending", detail: "Waiting" },
  { stage: "score_results", label: "Score", status: "pending", detail: "Waiting" },
  { stage: "store_results", label: "Save", status: "pending", detail: "Waiting" },
];

export function formatElapsed(ms: number) {
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(ms < 10000 ? 1 : 0)}s`;
}

export function formatTraceValue(value: unknown) {
  if (typeof value === "string") return value;
  return JSON.stringify(value, null, 2);
}

function traceJsonValue(value: unknown) {
  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message,
      stack: value.stack,
    };
  }
  return value;
}

export function formatPipelineLogs(trace: SearchTraceItem[], isRunning: boolean) {
  const elapsedMs = trace.at(-1)?.elapsedMs || 0;
  return JSON.stringify(
    {
      copiedAt: new Date().toISOString(),
      isRunning,
      elapsedMs,
      elapsedLabel: formatElapsed(elapsedMs),
      eventCount: trace.length,
      events: trace.map((item) => ({
        id: item.id,
        stage: item.stage,
        label: item.label,
        status: item.status,
        detail: item.detail,
        title: item.title,
        elapsedMs: item.elapsedMs,
        input: traceJsonValue(item.input),
        output: traceJsonValue(item.output),
        meta: traceJsonValue(item.meta),
      })),
    },
    null,
    2,
  );
}

export function traceStageLabel(stage: PipelineProgressStage) {
  return defaultSearchSteps.find((step) => step.stage === stage)?.label || stage;
}

export function shouldRetireRunningTrace(status: PipelineProgressStatus) {
  return status === "complete" || status === "warning" || status === "error";
}
