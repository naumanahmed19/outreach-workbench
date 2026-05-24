import * as React from "react";

import { cn } from "../../lib/utils";

export function ButtonGroup({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "inline-flex items-center rounded-md shadow-sm [&>button:first-child]:rounded-r-none [&>button:last-child]:rounded-l-none [&>button:not(:first-child)]:-ml-px",
        className,
      )}
      {...props}
    />
  );
}
