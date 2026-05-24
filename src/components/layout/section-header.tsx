import type { ReactNode } from "react";

export function SectionHeader({
  title,
  description,
  meta,
  action,
}: {
  title: string;
  description?: string;
  meta?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="sticky top-0 z-20 flex min-h-[var(--header-height)] items-center justify-between gap-4 rounded-tl-lg border-b bg-background/95 px-5 py-2.5 backdrop-blur">
      <div className="min-w-0">
        <h1 className="truncate text-base font-semibold">{title}</h1>
        {description ? <p className="mt-0.5 truncate text-sm text-muted-foreground">{description}</p> : null}
        {meta ? <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">{meta}</div> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
