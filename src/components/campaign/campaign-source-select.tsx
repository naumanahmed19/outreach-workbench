import { Search } from "lucide-react";
import type { SearchSource } from "../../types";
import { Select } from "../ui/select";

export function CampaignSourceSelect({
  value,
  options,
  disabled,
  onChange,
}: {
  value: SearchSource;
  options: Array<{ id: SearchSource; label: string }>;
  disabled?: boolean;
  onChange: (source: SearchSource) => void;
}) {
  return (
    <span className="inline-flex max-w-[240px] items-center gap-1.5">
      <Search className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
      <Select
        aria-label="Primary source"
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value as SearchSource)}
        className="h-8 min-w-44 border-0 bg-transparent px-1.5 text-xs shadow-none"
      >
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </Select>
    </span>
  );
}
