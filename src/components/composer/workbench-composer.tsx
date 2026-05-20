import type { ReactNode, Ref } from "react";
import { cn } from "../../lib/utils";
import { Textarea } from "../ui/textarea";

export function WorkbenchComposer({
  value,
  onChange,
  placeholder,
  disabled,
  readOnly,
  autoFocus,
  textareaRef,
  leftControls,
  rightControls,
  className,
  textareaClassName,
  footerClassName,
}: {
  value: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  readOnly?: boolean;
  autoFocus?: boolean;
  textareaRef?: Ref<HTMLTextAreaElement>;
  leftControls?: ReactNode;
  rightControls?: ReactNode;
  className?: string;
  textareaClassName?: string;
  footerClassName?: string;
}) {
  return (
    <div className={cn("rounded-2xl bg-card shadow-shell ring-1 ring-border/80", className)}>
      <Textarea
        ref={textareaRef}
        autoFocus={autoFocus}
        value={value}
        onChange={(event) => onChange?.(event.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        readOnly={readOnly}
        className={cn("border-0 bg-transparent px-4 py-3 shadow-none focus-visible:ring-0", textareaClassName)}
      />
      {(leftControls || rightControls) ? (
        <div className={cn("flex items-center justify-between gap-2 px-2 pb-2", footerClassName)}>
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">{leftControls}</div>
          {rightControls ? <div className="flex shrink-0 items-center justify-end gap-2">{rightControls}</div> : null}
        </div>
      ) : null}
    </div>
  );
}
