import * as React from "react";
import { BotIcon, ChevronDownIcon, Loader2 } from "lucide-react";

import { cn } from "../../lib/utils";
import { Button } from "../ui/button";
import { ButtonGroup } from "../ui/button-group";
import { Field } from "../ui/field";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "../ui/popover";
import { Textarea } from "../ui/textarea";

export interface AiTextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  containerClassName?: string;
  isRegenerating?: boolean;
  regenerateDisabled?: boolean;
  regenerateLabel?: string;
  onRegenerate?: (instruction?: string) => void;
}

export const AiTextarea = React.forwardRef<HTMLTextAreaElement, AiTextareaProps>(
  (
    {
      className,
      containerClassName,
      disabled,
      isRegenerating = false,
      regenerateDisabled = false,
      regenerateLabel = "Regenerate with AI",
      onRegenerate,
      ...props
    },
    ref,
  ) => {
    const showRegenerate = Boolean(onRegenerate);
    const buttonDisabled = disabled || regenerateDisabled || isRegenerating;
    const [open, setOpen] = React.useState(false);
    const [instruction, setInstruction] = React.useState("");
    const promptId = React.useId();

    function regenerate(nextInstruction?: string) {
      const trimmed = nextInstruction?.trim();
      onRegenerate?.(trimmed || undefined);
      setInstruction("");
      setOpen(false);
    }

    return (
      <div className={cn("relative w-full", containerClassName)}>
        <Textarea
          ref={ref}
          disabled={disabled}
          className={cn("min-h-32", showRegenerate && "pb-12 pr-20", className)}
          {...props}
        />
        {showRegenerate ? (
          <div className="absolute bottom-2 right-2">
            <ButtonGroup>
              <Button
                type="button"
                size="icon"
                variant="outline"
                aria-label={regenerateLabel}
                title={regenerateLabel}
                disabled={buttonDisabled}
                className="h-7 w-7 bg-card/90 text-muted-foreground hover:bg-muted hover:text-foreground"
                onClick={() => regenerate()}
              >
                {isRegenerating ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <BotIcon className="h-3.5 w-3.5" />
                )}
              </Button>
              <Popover open={open} onOpenChange={setOpen} modal={false}>
                <PopoverTrigger
                  render={
                    <Button
                      type="button"
                      size="icon"
                      variant="outline"
                      aria-label={`${regenerateLabel} options`}
                      title={`${regenerateLabel} options`}
                      disabled={buttonDisabled}
                      className="h-7 w-7 bg-card/90 text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      <ChevronDownIcon className="h-3.5 w-3.5" />
                    </Button>
                  }
                />
                <PopoverContent align="end" className="w-80 rounded-xl text-sm">
                  <div className="grid gap-3">
                    <PopoverHeader>
                      <PopoverTitle>{regenerateLabel}</PopoverTitle>
                      <PopoverDescription>Add a specific instruction for this regeneration.</PopoverDescription>
                    </PopoverHeader>
                    <Field
                      label="Prompt"
                      hint="Leave blank to regenerate normally, or describe the change you want."
                      className="text-sm"
                    >
                      <Textarea
                        id={promptId}
                        value={instruction}
                        onChange={(event) => setInstruction(event.target.value)}
                        placeholder="Make it shorter, friendlier, or focus on a specific source..."
                        className="min-h-24 resize-none"
                      />
                    </Field>
                    <div className="flex justify-end">
                      <Button type="button" size="sm" disabled={buttonDisabled} onClick={() => regenerate(instruction)}>
                        {isRegenerating ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <BotIcon className="h-3.5 w-3.5" />
                        )}
                        Regenerate
                      </Button>
                    </div>
                  </div>
                </PopoverContent>
              </Popover>
            </ButtonGroup>
          </div>
        ) : null}
      </div>
    );
  },
);

AiTextarea.displayName = "AiTextarea";
