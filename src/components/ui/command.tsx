import * as React from "react";
import { Autocomplete as BaseAutocomplete } from "@base-ui-components/react/autocomplete";
import { cn } from "../../lib/utils";

const Command = BaseAutocomplete.Root;
const CommandPortal = BaseAutocomplete.Portal;

const CommandInput = React.forwardRef<
  React.ElementRef<typeof BaseAutocomplete.Input>,
  React.ComponentPropsWithoutRef<typeof BaseAutocomplete.Input>
>(({ className, ...props }, ref) => (
  <BaseAutocomplete.Input
    ref={ref}
    className={cn(
      "h-9 w-full bg-transparent px-3 text-sm outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50",
      className,
    )}
    {...props}
  />
));
CommandInput.displayName = "CommandInput";

const CommandPositioner = React.forwardRef<
  React.ElementRef<typeof BaseAutocomplete.Positioner>,
  React.ComponentPropsWithoutRef<typeof BaseAutocomplete.Positioner>
>(({ className, sideOffset = 6, align = "center", ...props }, ref) => (
  <BaseAutocomplete.Positioner
    ref={ref}
    sideOffset={sideOffset}
    align={align}
    className={cn("z-50", className)}
    {...props}
  />
));
CommandPositioner.displayName = "CommandPositioner";

const CommandPopup = React.forwardRef<
  React.ElementRef<typeof BaseAutocomplete.Popup>,
  React.ComponentPropsWithoutRef<typeof BaseAutocomplete.Popup>
>(({ className, ...props }, ref) => (
  <BaseAutocomplete.Popup
    ref={ref}
    className={cn(
      "min-w-[var(--anchor-width)] overflow-hidden rounded-md border bg-popover text-popover-foreground shadow-lg outline-none",
      className,
    )}
    {...props}
  />
));
CommandPopup.displayName = "CommandPopup";

const CommandList = React.forwardRef<
  React.ElementRef<typeof BaseAutocomplete.List>,
  React.ComponentPropsWithoutRef<typeof BaseAutocomplete.List>
>(({ className, ...props }, ref) => (
  <BaseAutocomplete.List ref={ref} className={cn("max-h-72 overflow-y-auto p-1", className)} {...props} />
));
CommandList.displayName = "CommandList";

const CommandEmpty = React.forwardRef<
  React.ElementRef<typeof BaseAutocomplete.Empty>,
  React.ComponentPropsWithoutRef<typeof BaseAutocomplete.Empty>
>(({ className, ...props }, ref) => (
  <BaseAutocomplete.Empty
    ref={ref}
    className={cn("px-3 py-6 text-center text-sm text-muted-foreground", className)}
    {...props}
  />
));
CommandEmpty.displayName = "CommandEmpty";

const CommandItem = React.forwardRef<
  React.ElementRef<typeof BaseAutocomplete.Item>,
  React.ComponentPropsWithoutRef<typeof BaseAutocomplete.Item>
>(({ className, ...props }, ref) => (
  <BaseAutocomplete.Item
    ref={ref}
    className={cn(
      "flex cursor-default select-none items-center gap-2 rounded-sm px-2 py-2 text-sm outline-none",
      "data-[disabled]:pointer-events-none data-[disabled]:opacity-50 data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground data-[selected]:bg-accent data-[selected]:text-accent-foreground",
      className,
    )}
    {...props}
  />
));
CommandItem.displayName = "CommandItem";

const CommandGroup = React.forwardRef<
  React.ElementRef<typeof BaseAutocomplete.Group>,
  React.ComponentPropsWithoutRef<typeof BaseAutocomplete.Group>
>(({ className, ...props }, ref) => (
  <BaseAutocomplete.Group ref={ref} className={cn("p-1", className)} {...props} />
));
CommandGroup.displayName = "CommandGroup";

const CommandGroupLabel = React.forwardRef<
  React.ElementRef<typeof BaseAutocomplete.GroupLabel>,
  React.ComponentPropsWithoutRef<typeof BaseAutocomplete.GroupLabel>
>(({ className, ...props }, ref) => (
  <BaseAutocomplete.GroupLabel
    ref={ref}
    className={cn("px-2 py-1.5 text-[11px] font-medium uppercase tracking-normal text-muted-foreground", className)}
    {...props}
  />
));
CommandGroupLabel.displayName = "CommandGroupLabel";

export {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandGroupLabel,
  CommandInput,
  CommandItem,
  CommandList,
  CommandPopup,
  CommandPortal,
  CommandPositioner,
};
