import * as React from "react";
import { Tooltip as BaseTooltip } from "@base-ui-components/react/tooltip";
import { cn } from "../../lib/utils";

const TooltipProvider = BaseTooltip.Provider;
const Tooltip = BaseTooltip.Root;
const createTooltipHandle = BaseTooltip.createHandle;

const TooltipTrigger = React.forwardRef<
  React.ElementRef<typeof BaseTooltip.Trigger>,
  React.ComponentPropsWithoutRef<typeof BaseTooltip.Trigger>
>(({ className, ...props }, ref) => (
  <BaseTooltip.Trigger ref={ref} className={cn("outline-none focus-visible:ring-2 focus-visible:ring-ring", className)} {...props} />
));
TooltipTrigger.displayName = "TooltipTrigger";

type TooltipContentProps = React.ComponentPropsWithoutRef<typeof BaseTooltip.Popup> & {
  side?: React.ComponentPropsWithoutRef<typeof BaseTooltip.Positioner>["side"];
  align?: React.ComponentPropsWithoutRef<typeof BaseTooltip.Positioner>["align"];
  sideOffset?: React.ComponentPropsWithoutRef<typeof BaseTooltip.Positioner>["sideOffset"];
};

const TooltipContent = React.forwardRef<React.ElementRef<typeof BaseTooltip.Popup>, TooltipContentProps>(
  ({ className, side = "top", align = "center", sideOffset = 6, ...props }, ref) => (
    <BaseTooltip.Portal>
      <BaseTooltip.Positioner side={side} align={align} sideOffset={sideOffset} className="z-50">
        <BaseTooltip.Popup
          ref={ref}
          className={cn(
            "max-w-xs rounded-md border bg-primary px-3 py-1.5 text-xs leading-5 text-primary-foreground shadow-md",
            "data-[closed]:opacity-0 data-[open]:opacity-100",
            className,
          )}
          {...props}
        />
      </BaseTooltip.Positioner>
    </BaseTooltip.Portal>
  ),
);
TooltipContent.displayName = "TooltipContent";

export { createTooltipHandle, Tooltip, TooltipContent, TooltipProvider, TooltipTrigger };
