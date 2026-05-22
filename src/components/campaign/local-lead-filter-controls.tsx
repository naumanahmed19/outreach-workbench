import type { LocalLeadFilters } from "../../types";
import { Switch } from "../ui/switch";

const filterOptions: Array<{ key: keyof LocalLeadFilters; label: string }> = [
  { key: "preferNoWebsite", label: "Prefer no website" },
  { key: "requirePhone", label: "Require phone" },
  { key: "excludeClosed", label: "Exclude closed" },
  { key: "requireCategoryMatch", label: "Category must match" },
  { key: "requireLocationMatch", label: "Location must match" },
];

export function LocalLeadFilterControls({
  value,
  onChange,
}: {
  value: LocalLeadFilters;
  onChange: (value: LocalLeadFilters) => void;
}) {
  return (
    <div className="flex w-full flex-wrap justify-start gap-2 sm:justify-end">
      {filterOptions.map((option) => (
        <Switch
          key={option.key}
          checked={value[option.key]}
          label={option.label}
          onCheckedChange={(checked) => onChange({ ...value, [option.key]: checked })}
        />
      ))}
    </div>
  );
}
