import { ChevronRight } from "lucide-react";

export function TitleBreadcrumbs({ items }: { items?: string[] }) {
  const visibleItems = (items || []).filter(Boolean);
  if (!visibleItems.length) return null;

  return (
    <nav aria-label="Current page" className="flex min-w-0 items-center gap-1.5">
      {visibleItems.map((item, index) => (
        <span key={`${item}-${index}`} className="flex min-w-0 items-center gap-1.5">
          {index > 0 ? <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground/70" /> : null}
          <span
            className={
              index === visibleItems.length - 1
                ? "max-w-48 truncate font-medium text-foreground"
                : "max-w-36 truncate text-muted-foreground"
            }
            title={item}
          >
            {item}
          </span>
        </span>
      ))}
    </nav>
  );
}
