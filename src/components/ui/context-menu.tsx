import * as React from "react";
import { ContextMenu as BaseContextMenu } from "@base-ui-components/react/context-menu";
import { cn } from "../../lib/utils";

const ContextMenu = BaseContextMenu.Root;

const ContextMenuTrigger = React.forwardRef<
  React.ElementRef<typeof BaseContextMenu.Trigger>,
  React.ComponentPropsWithoutRef<typeof BaseContextMenu.Trigger>
>(({ className, ...props }, ref) => (
  <BaseContextMenu.Trigger ref={ref} className={cn("outline-none", className)} {...props} />
));
ContextMenuTrigger.displayName = "ContextMenuTrigger";

type ContextMenuContentProps = React.ComponentPropsWithoutRef<typeof BaseContextMenu.Popup> & {
  sideOffset?: React.ComponentPropsWithoutRef<typeof BaseContextMenu.Positioner>["sideOffset"];
};

const ContextMenuContent = React.forwardRef<React.ElementRef<typeof BaseContextMenu.Popup>, ContextMenuContentProps>(
  ({ className, sideOffset = 6, ...props }, ref) => (
    <BaseContextMenu.Portal>
      <BaseContextMenu.Positioner sideOffset={sideOffset} className="z-50">
        <BaseContextMenu.Popup
          ref={ref}
          className={cn(
            "min-w-56 overflow-hidden rounded-md border bg-popover p-1 text-popover-foreground shadow-lg outline-none",
            "data-[closed]:opacity-0 data-[open]:opacity-100",
            className,
          )}
          {...props}
        />
      </BaseContextMenu.Positioner>
    </BaseContextMenu.Portal>
  ),
);
ContextMenuContent.displayName = "ContextMenuContent";

const ContextMenuGroup = React.forwardRef<
  React.ElementRef<typeof BaseContextMenu.Group>,
  React.ComponentPropsWithoutRef<typeof BaseContextMenu.Group>
>(({ className, ...props }, ref) => (
  <BaseContextMenu.Group ref={ref} className={cn("grid gap-0.5", className)} {...props} />
));
ContextMenuGroup.displayName = "ContextMenuGroup";

const ContextMenuItem = React.forwardRef<
  React.ElementRef<typeof BaseContextMenu.Item>,
  React.ComponentPropsWithoutRef<typeof BaseContextMenu.Item>
>(({ className, ...props }, ref) => (
  <BaseContextMenu.Item
    ref={ref}
    className={cn(
      "flex cursor-default select-none items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none",
      "data-[disabled]:pointer-events-none data-[disabled]:opacity-50 data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground",
      className,
    )}
    {...props}
  />
));
ContextMenuItem.displayName = "ContextMenuItem";

const ContextMenuLabel = React.forwardRef<
  React.ElementRef<typeof BaseContextMenu.GroupLabel>,
  React.ComponentPropsWithoutRef<typeof BaseContextMenu.GroupLabel>
>(({ className, ...props }, ref) => (
  <BaseContextMenu.GroupLabel
    ref={ref}
    className={cn("px-2 py-1.5 text-[11px] font-medium uppercase tracking-normal text-muted-foreground", className)}
    {...props}
  />
));
ContextMenuLabel.displayName = "ContextMenuLabel";

const ContextMenuSeparator = React.forwardRef<
  React.ElementRef<typeof BaseContextMenu.Separator>,
  React.ComponentPropsWithoutRef<typeof BaseContextMenu.Separator>
>(({ className, ...props }, ref) => (
  <BaseContextMenu.Separator ref={ref} className={cn("-mx-1 my-1 h-px bg-border", className)} {...props} />
));
ContextMenuSeparator.displayName = "ContextMenuSeparator";

export {
  ContextMenu,
  ContextMenuContent,
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuTrigger,
};
