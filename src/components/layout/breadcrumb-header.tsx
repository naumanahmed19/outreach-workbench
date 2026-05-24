import { Fragment, type ReactNode } from "react";
import { Popover as BasePopover } from "@base-ui-components/react/popover";
import { ChevronRight, PanelLeft } from "lucide-react";
import { Button } from "../ui/button";

export function BreadcrumbHeader({
  title,
  description,
  breadcrumbs,
  icon,
  action,
  sidebarCollapsed,
  onToggleSidebar,
}: {
  title: string;
  description?: string;
  breadcrumbs?: string[];
  icon?: ReactNode;
  action?: ReactNode;
  sidebarCollapsed: boolean;
  onToggleSidebar: () => void;
}) {
  const breadcrumbItems = breadcrumbs?.length ? breadcrumbs : description ? [description] : [];

  return (
    <header className="sticky top-0 z-20 flex h-[var(--header-height)] shrink-0 items-center gap-2 rounded-tl-lg border-b bg-background/95 px-4 backdrop-blur">
      <Button
        variant="ghost"
        size="icon"
        className="-ml-1 h-8 w-8"
        title={sidebarCollapsed ? "Show sidebar" : "Hide sidebar"}
        onClick={onToggleSidebar}
      >
        <PanelLeft className="h-4 w-4" />
      </Button>
      <div className="h-4 w-px bg-border" />
      <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden">
        {icon ? <span className="shrink-0">{icon}</span> : null}
        <h1 className="max-w-[240px] truncate text-sm font-medium">{title}</h1>
        {breadcrumbItems.map((item, index) => (
          item ? (
          <Fragment key={`${item}-${index}`}>
            <ChevronRight className="hidden h-4 w-4 shrink-0 text-muted-foreground md:block" />
            {item.length > 48 ? (
              <BasePopover.Root modal={false}>
                <BasePopover.Trigger
                  type="button"
                  title={item}
                  className="hidden min-w-0 max-w-[420px] truncate rounded-sm text-left text-sm text-muted-foreground transition hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:inline-block"
                >
                  {item}
                </BasePopover.Trigger>
                <BasePopover.Portal>
                  <BasePopover.Positioner sideOffset={8} align="start" className="z-50">
                    <BasePopover.Popup className="max-w-md rounded-md border bg-popover p-3 text-sm leading-6 text-popover-foreground shadow-lg outline-none">
                      {item}
                    </BasePopover.Popup>
                  </BasePopover.Positioner>
                </BasePopover.Portal>
              </BasePopover.Root>
            ) : (
              <span className="hidden min-w-0 max-w-[420px] truncate text-sm text-muted-foreground md:inline">
                {item}
              </span>
            )}
          </Fragment>
          ) : null
        ))}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </header>
  );
}
