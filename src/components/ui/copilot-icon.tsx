import type { SVGProps } from "react";

export function CopilotIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
      aria-hidden="true"
      {...props}
    >
      <path d="M8.5 5.5 12 3l3.5 2.5" />
      <path d="M5.5 9.5 3 12l2.5 2.5" />
      <path d="M18.5 9.5 21 12l-2.5 2.5" />
      <path d="M8.5 18.5 12 21l3.5-2.5" />
      <path d="M7.5 8.5h9v7h-9z" />
      <path d="M10 11h.01" />
      <path d="M14 11h.01" />
      <path d="M10 14h4" />
    </svg>
  );
}
