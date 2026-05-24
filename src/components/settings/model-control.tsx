import type { ReactNode } from "react";
import { Select as BaseSelect } from "@base-ui-components/react/select";
import { Check, ChevronDown } from "lucide-react";
import { defaultOpenAiModel, fallbackCodexModelOptions } from "../../data/appOptions";
import { providerLabel } from "../../lib/providerLabels";
import { cn } from "../../lib/utils";
import type { ProviderKind } from "../../types";
import { Input } from "../ui/input";

export function ModelControl({
  provider,
  model,
  codexModels,
  openCodeModels,
  openCodeStatus,
  ollamaModels,
  ollamaStatus,
  onChange,
  compact = false,
  controlClassName,
}: {
  provider: ProviderKind;
  model: string;
  codexModels: string[];
  openCodeModels: string[];
  openCodeStatus?: string;
  ollamaModels: string[];
  ollamaStatus?: string;
  onChange: (model: string) => void;
  compact?: boolean;
  controlClassName?: string;
}) {
  if (provider === "codex") {
    const options = codexModels.length ? codexModels : fallbackCodexModelOptions;
    const value = options.includes(model) ? model : options[0];
    return (
      <SettingsModelDropdown
        ariaLabel="Codex model"
        value={value}
        options={options}
        icon={null}
        onChange={onChange}
        className={cn(
          "text-foreground",
          compact
            ? "h-7 w-36 max-w-none border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
            : "h-9 w-full max-w-none justify-between border bg-background px-3 shadow-sm",
          controlClassName,
        )}
      />
    );
  }

  if (provider === "opencode" && openCodeModels.length) {
    const options = openCodeModels.includes(model) ? openCodeModels : [model, ...openCodeModels].filter(Boolean);
    const value = options.includes(model) ? model : options[0];
    return (
      <SettingsModelDropdown
        ariaLabel="OpenCode model"
        value={value}
        options={options}
        icon={null}
        onChange={onChange}
        className={cn(
          "text-foreground",
          compact
            ? "h-7 w-44 max-w-none border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
            : "h-9 w-full max-w-none justify-between border bg-background px-3 shadow-sm",
          controlClassName,
        )}
      />
    );
  }

  if (provider === "ollama" && ollamaModels.length) {
    const options = ollamaModels.includes(model) ? ollamaModels : [model, ...ollamaModels].filter(Boolean);
    const value = options.includes(model) ? model : options[0];
    return (
      <SettingsModelDropdown
        ariaLabel="Ollama model"
        value={value}
        options={options}
        icon={null}
        onChange={onChange}
        className={cn(
          "text-foreground",
          compact
            ? "h-7 w-44 max-w-none border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
            : "h-9 w-full max-w-none justify-between border bg-background px-3 shadow-sm",
          controlClassName,
        )}
      />
    );
  }

  return (
    <div className={cn("grid gap-1", compact && "w-44")}>
      <Input
        aria-label="LLM model"
        value={model}
        onChange={(event) => onChange(event.target.value)}
        placeholder={provider === "ollama" ? "llama3.1, qwen3-coder:latest" : provider === "openai" ? defaultOpenAiModel : "local-model"}
        className={cn(compact && "h-7 w-44 border-0 bg-transparent px-0 text-xs shadow-none focus-visible:ring-0", controlClassName)}
      />
      {provider === "opencode" && openCodeStatus && !compact ? (
        <div className="text-xs text-muted-foreground">{openCodeStatus}</div>
      ) : null}
      {provider === "ollama" && ollamaStatus && !compact ? (
        <div className="text-xs text-muted-foreground">{ollamaStatus}</div>
      ) : null}
    </div>
  );
}

function SettingsModelDropdown<T extends string>({
  ariaLabel,
  value,
  options,
  icon,
  onChange,
  className,
  getLabel,
  disabled,
}: {
  ariaLabel: string;
  value: T;
  options: T[];
  icon: ReactNode;
  onChange: (value: T) => void;
  className?: string;
  getLabel?: (value: T) => string;
  disabled?: boolean;
}) {
  const labelFor = (option: T) => getLabel?.(option) || providerLabel(option);

  return (
    <BaseSelect.Root
      value={value}
      disabled={disabled}
      onValueChange={(nextValue) => {
        if (typeof nextValue === "string") onChange(nextValue as T);
      }}
      modal={false}
    >
      <BaseSelect.Trigger
        type="button"
        aria-label={ariaLabel}
        disabled={disabled}
        className={cn(
          "inline-flex h-8 max-w-[190px] items-center gap-1.5 rounded-md px-2 text-xs transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50",
          className,
        )}
      >
        {icon}
        <BaseSelect.Value className="min-w-0 truncate">
          {(selectedValue) => labelFor(String(selectedValue || value) as T)}
        </BaseSelect.Value>
        <BaseSelect.Icon className="shrink-0 text-muted-foreground">
          <ChevronDown className="h-3.5 w-3.5" />
        </BaseSelect.Icon>
      </BaseSelect.Trigger>
      <BaseSelect.Portal>
        <BaseSelect.Positioner sideOffset={6} align="start" className="z-50">
          <BaseSelect.Popup className="min-w-[190px] rounded-md border bg-popover p-1 text-popover-foreground shadow-lg outline-none">
            <BaseSelect.List>
              {options.map((option) => (
                <BaseSelect.Item
                  key={option}
                  value={option}
                  label={labelFor(option)}
                  className="flex h-8 cursor-default select-none items-center gap-2 rounded-sm px-2 text-xs outline-none data-[highlighted]:bg-muted data-[selected]:text-foreground"
                >
                  <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center">
                    <BaseSelect.ItemIndicator className="flex items-center justify-center">
                      <Check className="h-3.5 w-3.5" />
                    </BaseSelect.ItemIndicator>
                  </span>
                  <BaseSelect.ItemText className="truncate">{labelFor(option)}</BaseSelect.ItemText>
                </BaseSelect.Item>
              ))}
            </BaseSelect.List>
          </BaseSelect.Popup>
        </BaseSelect.Positioner>
      </BaseSelect.Portal>
    </BaseSelect.Root>
  );
}
