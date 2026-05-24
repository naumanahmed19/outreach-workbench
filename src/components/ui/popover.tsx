import * as React from "react";
import { Popover as BasePopover } from "@base-ui-components/react/popover";
import { cn } from "../../lib/utils";

const Popover = BasePopover.Root;
const PopoverTrigger = BasePopover.Trigger;
const PopoverPortal = BasePopover.Portal;

type PopoverContentProps = React.ComponentPropsWithoutRef<typeof BasePopover.Popup> & {
  side?: React.ComponentPropsWithoutRef<typeof BasePopover.Positioner>["side"];
  align?: React.ComponentPropsWithoutRef<typeof BasePopover.Positioner>["align"];
  sideOffset?: React.ComponentPropsWithoutRef<typeof BasePopover.Positioner>["sideOffset"];
};

const PopoverContent = React.forwardRef<React.ElementRef<typeof BasePopover.Popup>, PopoverContentProps>(
  ({ className, side = "bottom", align = "end", sideOffset = 6, ...props }, ref) => (
    <PopoverPortal>
      <BasePopover.Positioner side={side} align={align} sideOffset={sideOffset} className="z-50">
        <BasePopover.Popup
          ref={ref}
          className={cn(
            "w-80 rounded-md border bg-popover p-3 text-popover-foreground shadow-lg outline-none",
            className,
          )}
          {...props}
        />
      </BasePopover.Positioner>
    </PopoverPortal>
  ),
);
PopoverContent.displayName = "PopoverContent";

function PopoverHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("grid gap-1", className)} {...props} />;
}

function PopoverTitle({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("text-sm font-medium text-foreground", className)} {...props} />;
}

function PopoverDescription({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("text-xs leading-5 text-muted-foreground", className)} {...props} />;
}

export {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
};
