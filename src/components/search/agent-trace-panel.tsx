import { type MouseEvent, useState } from "react";
import { AlertTriangle, Check, ChevronDown, CircleHelp, Clipboard, Loader2 } from "lucide-react";
import {
  defaultSearchSteps,
  formatElapsed,
  formatPipelineLogs,
  formatTraceValue,
  traceStageLabel,
} from "../../data/searchTrace";
import type { PipelineProgressStatus, SearchTraceItem } from "../../types";

function ProgressStatusIcon({ status }: { status: PipelineProgressStatus }) {
  if (status === "complete") return <Check className="h-3.5 w-3.5 text-emerald-600" />;
  if (status === "warning" || status === "error") return <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />;
  if (status === "running") return <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />;
  return <CircleHelp className="h-3.5 w-3.5 text-muted-foreground" />;
}

function displayTraceStatus(status: PipelineProgressStatus, isRunning: boolean): PipelineProgressStatus {
  return !isRunning && status === "running" ? "complete" : status;
}

function TraceBlock({ label, value }: { label: string; value: unknown }) {
  return (
    <div>
      <div className="mb-1 font-medium text-foreground">{label}</div>
      <pre className="max-h-40 overflow-auto whitespace-pre-wrap border-l border-border/70 pl-2 font-mono text-[11px] leading-5 text-muted-foreground">
        {formatTraceValue(value)}
      </pre>
    </div>
  );
}

function TraceDetails({ item }: { item: SearchTraceItem }) {
  const [open, setOpen] = useState(false);
  if (item.input === undefined && item.output === undefined && item.meta === undefined) return null;

  return (
    <details className="mt-1 pl-5" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="cursor-pointer select-none text-muted-foreground">Details</summary>
      {open ? (
        <div className="mt-2 grid gap-2">
          {item.input !== undefined ? <TraceBlock label="Sent" value={item.input} /> : null}
          {item.output !== undefined ? <TraceBlock label="Received" value={item.output} /> : null}
          {item.meta !== undefined ? <TraceBlock label="Meta" value={item.meta} /> : null}
        </div>
      ) : null}
    </details>
  );
}

export function AgentTracePanel({
  trace,
  isRunning,
  onCopyText,
}: {
  trace: SearchTraceItem[];
  isRunning: boolean;
  onCopyText: (text: string) => Promise<void>;
}) {
  const [copiedLogs, setCopiedLogs] = useState(false);
  if (!trace.length && !isRunning) return null;
  const elapsedMs = trace.at(-1)?.elapsedMs || 0;
  const groups = defaultSearchSteps
    .map((step) => {
      const items = trace.filter((item) => item.stage === step.stage);
      const latest = items.at(-1);
      const status = displayTraceStatus(latest?.status || step.status, isRunning);
      return {
        stage: step.stage,
        label: step.label,
        status,
        detail: latest?.detail || step.detail,
        items,
      };
    })
    .filter((group) => group.items.length);

  async function copyPipelineLogs(event: MouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    event.stopPropagation();
    await onCopyText(formatPipelineLogs(trace, isRunning));
    setCopiedLogs(true);
    window.setTimeout(() => setCopiedLogs(false), 1600);
  }

  return (
    <details className="mb-3 border-y border-border/70 py-2" open={isRunning || Boolean(trace.length)}>
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 py-1 text-xs text-muted-foreground [&::-webkit-details-marker]:hidden">
        <span className="flex items-center gap-2">
          {isRunning ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
          Worked for {formatElapsed(elapsedMs)}
          <ChevronDown className="h-3.5 w-3.5" />
        </span>
        <span className="flex shrink-0 items-center gap-2">
          {trace.length} events
          <button
            type="button"
            aria-label="Copy pipeline logs"
            title={copiedLogs ? "Pipeline logs copied" : "Copy pipeline logs"}
            onClick={copyPipelineLogs}
            className="inline-flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground transition hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {copiedLogs ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Clipboard className="h-3.5 w-3.5" />}
          </button>
        </span>
      </summary>
      <div className="mt-2 max-h-80 overflow-y-auto pr-1 text-xs">
        {groups.length ? (
          <div className="divide-y divide-border/60">
            {groups.map((group) => (
              <details
                key={group.stage}
                className="group py-2"
                open={group.status === "running" || group.status === "warning" ? true : undefined}
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
                  <span className="flex min-w-0 items-center gap-2">
                    <ProgressStatusIcon status={group.status} />
                    <span className="font-medium text-foreground">{traceStageLabel(group.stage)}</span>
                    {group.detail ? <span className="truncate text-muted-foreground">{group.detail}</span> : null}
                  </span>
                  <span className="flex shrink-0 items-center gap-2 text-muted-foreground">
                    {group.items.length} step{group.items.length === 1 ? "" : "s"}
                    <ChevronDown className="h-3.5 w-3.5 transition group-open:rotate-180" />
                  </span>
                </summary>
                <div className="mt-2 space-y-2 border-l border-border/70 pl-5">
                  {group.items.map((item) => (
                    <div key={item.id} className="min-w-0">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-start gap-2">
                          <ProgressStatusIcon status={displayTraceStatus(item.status, isRunning)} />
                          <div className="min-w-0">
                            <div className="truncate font-medium text-foreground">{item.title}</div>
                            {item.detail ? <div className="mt-0.5 text-muted-foreground">{item.detail}</div> : null}
                          </div>
                        </div>
                        <div className="shrink-0 text-muted-foreground">{formatElapsed(item.elapsedMs)}</div>
                      </div>
                      <TraceDetails item={item} />
                    </div>
                  ))}
                </div>
              </details>
            ))}
          </div>
        ) : (
          <div className="py-2 text-muted-foreground">Waiting for the first pipeline event...</div>
        )}
      </div>
    </details>
  );
}
