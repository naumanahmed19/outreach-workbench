import { MapPin, Search } from "lucide-react";
import { cn } from "../../lib/utils";

function RedditLogoIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <circle cx="12" cy="12" r="11" fill="currentColor" />
      <path
        fill="#fff"
        d="M17.8 10.1c.3-.2.6-.3 1-.3 1 0 1.8.8 1.8 1.8 0 .7-.5 1.4-1.1 1.7v.5c0 2.8-3.4 5.1-7.5 5.1s-7.5-2.3-7.5-5.1v-.5c-.7-.3-1.1-1-1.1-1.7 0-1 .8-1.8 1.8-1.8.4 0 .7.1 1 .3 1.4-.9 3.1-1.4 5.1-1.5l1.1-3.4 3 .7c.2-.4.6-.7 1.1-.7.6 0 1.1.5 1.1 1.1s-.5 1.1-1.1 1.1c-.5 0-1-.4-1.1-.9l-2.2-.5-.8 2.6c1.7.1 3.3.6 4.6 1.5Z"
      />
      <circle cx="9.1" cy="13.3" r="0.9" fill="currentColor" />
      <circle cx="14.9" cy="13.3" r="0.9" fill="currentColor" />
      <path
        d="M9.2 15.7c.7.6 1.6.9 2.8.9s2.1-.3 2.8-.9"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="1.15"
      />
    </svg>
  );
}

function HackerNewsLogoIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <rect x="2" y="2" width="20" height="20" rx="4" fill="currentColor" />
      <path d="M7.2 6h2.4l2.4 4.5L14.4 6h2.4l-3.7 6.5V18h-2.2v-5.5L7.2 6Z" fill="#fff" />
    </svg>
  );
}

function StackOverflowLogoIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <path d="M5 15.5h2v3h10v-3h2v5H5v-5Z" fill="currentColor" />
      <path
        d="M8 17h8v1.5H8V17Zm.3-3.2 7.8 1.6-.3 1.4L8 15.2l.3-1.4Zm1.2-3 7.2 3.3-.6 1.3-7.2-3.3.6-1.3Zm2-2.7 6 5-.9 1.1-6-5 .9-1.1Zm3-2.2 4.4 6.5-1.2.8-4.4-6.5 1.2-.8Z"
        fill="currentColor"
      />
    </svg>
  );
}

function FacebookLogoIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <circle cx="12" cy="12" r="11" fill="currentColor" />
      <path
        fill="#fff"
        d="M13.7 19v-6h2l.4-2.5h-2.4V8.9c0-.7.3-1.2 1.3-1.2h1.2V5.5c-.6-.1-1.2-.1-1.8-.1-2.4 0-4 1.5-4 4.1v1H8.3V13h2.1v6h3.3Z"
      />
    </svg>
  );
}

function sourceIconMeta(source?: string) {
  const normalized = (source || "").toLowerCase();
  if (normalized.includes("reddit")) {
    return {
      icon: RedditLogoIcon,
      className: "bg-transparent text-[#ff4500] ring-transparent",
      iconClassName: "h-5 w-5",
      compactIconClassName: "h-4 w-4",
    };
  }
  if (normalized.includes("facebook") || normalized.includes("fb_") || normalized.includes("fb ")) {
    return {
      icon: FacebookLogoIcon,
      className: "bg-transparent text-[#1877f2] ring-transparent",
      iconClassName: "h-5 w-5",
      compactIconClassName: "h-4 w-4",
    };
  }
  if (normalized.includes("hacker")) {
    return {
      icon: HackerNewsLogoIcon,
      className: "bg-transparent text-[#ff6600] ring-transparent",
      iconClassName: "h-5 w-5",
      compactIconClassName: "h-4 w-4",
    };
  }
  if (normalized.includes("stack")) {
    return {
      icon: StackOverflowLogoIcon,
      className: "bg-orange-50 text-orange-600 ring-orange-200",
      iconClassName: "h-3.5 w-3.5",
      compactIconClassName: "h-3 w-3",
    };
  }
  if (normalized.includes("local") || normalized.includes("place") || normalized.includes("maps")) {
    return {
      icon: MapPin,
      className: "bg-emerald-50 text-emerald-700 ring-emerald-200",
      iconClassName: "h-3.5 w-3.5",
      compactIconClassName: "h-3 w-3",
    };
  }
  return {
    icon: Search,
    className: "bg-slate-100 text-slate-600 ring-slate-200",
    iconClassName: "h-3.5 w-3.5",
    compactIconClassName: "h-3 w-3",
  };
}

export function SourceIcon({ source, compact = false }: { source?: string; compact?: boolean }) {
  const label = source?.trim() || "Unknown source";
  const meta = sourceIconMeta(label);
  const Icon = meta.icon;
  return (
    <span
      aria-label={label}
      title={label}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-md ring-1",
        compact ? "h-4 w-4" : "h-5 w-5",
        meta.className,
      )}
    >
      <Icon className={compact ? meta.compactIconClassName : meta.iconClassName} />
    </span>
  );
}
