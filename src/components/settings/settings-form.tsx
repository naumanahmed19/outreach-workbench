import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";
import { cn } from "../../lib/utils";
import { Input } from "../ui/input";
import { Select } from "../ui/select";

export function SettingsPanel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-4">
      <h2 className="text-sm font-semibold">{title}</h2>
      <div className="overflow-hidden rounded-md border bg-card">{children}</div>
    </section>
  );
}

export function SettingsRow({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-16 flex-col gap-3 border-b px-3 py-3 last:border-b-0 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div className="min-w-0 flex-1 sm:max-w-[300px]">
        <div className="text-sm font-medium text-foreground">{title}</div>
        {description ? <div className="mt-1 text-sm leading-5 text-muted-foreground">{description}</div> : null}
      </div>
      <div className="flex w-full shrink-0 items-center justify-start sm:w-[420px] sm:justify-end">{children}</div>
    </div>
  );
}

export function SettingsSelect({
  className,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <Select className={cn("w-full min-w-52 max-w-[420px]", className)} {...props}>
      {children}
    </Select>
  );
}

export function SettingsInput({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <Input className={cn("w-full min-w-52 max-w-[420px]", className)} {...props} />;
}

export function SettingsToggle({
  checked,
  onCheckedChange,
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={checked}
      className={cn(
        "relative h-6 w-11 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        checked ? "bg-blue-500" : "bg-muted",
      )}
      onClick={() => onCheckedChange(!checked)}
    >
      <span
        className={cn(
          "absolute top-1 h-4 w-4 rounded-full bg-background shadow-sm transition-transform",
          checked ? "translate-x-6" : "translate-x-1",
        )}
      />
    </button>
  );
}

export function SettingsSegmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (value: T) => void;
}) {
  return (
    <div className="inline-flex rounded-md bg-muted p-0.5">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={cn(
            "h-7 rounded-sm px-3 text-xs font-medium text-muted-foreground transition",
            value === option.value && "bg-background text-foreground shadow-sm",
          )}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
