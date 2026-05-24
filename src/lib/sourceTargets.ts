import type { Campaign, CampaignSourceTarget, SearchSource } from "../types";
import { uniqueStrings } from "./utils";

export const allSearchSources: SearchSource[] = [
  "reddit",
  "hacker_news",
  "stackoverflow",
  "facebook_groups",
  "custom_web",
  "google_places",
];

export const sourceLabels: Record<SearchSource, string> = {
  reddit: "Reddit",
  hacker_news: "Hacker News",
  stackoverflow: "Stack Overflow",
  facebook_groups: "Facebook Groups",
  custom_web: "Custom Web",
  google_places: "Local Businesses",
};

function slug(value: string) {
  return value
    .toLowerCase()
    .replace(/https?:\/\//g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 42);
}

function stableHash(value: string) {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  }
  return hash.toString(36);
}

function targetId(source: SearchSource, label: string, url?: string) {
  const base = `${source}:${label}:${url || ""}`;
  return `target_${source}_${slug(label || url || "target")}_${stableHash(base)}`;
}

function cleanUrl(value?: string) {
  const trimmed = value?.trim();
  return trimmed && /^https?:\/\//i.test(trimmed) ? trimmed : undefined;
}

function labelFromUrl(url: string) {
  try {
    const parsed = new URL(url);
    const pathParts = parsed.pathname.split("/").filter(Boolean);
    if (parsed.hostname.includes("reddit.com") && pathParts[0]?.toLowerCase() === "r" && pathParts[1]) {
      return `r/${pathParts[1]}`;
    }
    if (parsed.hostname.includes("facebook.com") && pathParts[0]?.toLowerCase() === "groups" && pathParts[1]) {
      return pathParts[1].replace(/[-_]+/g, " ");
    }
    if (parsed.hostname.includes("stackoverflow.com") && pathParts[0]?.toLowerCase() === "questions") {
      return "Stack Overflow questions";
    }
    return parsed.hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function inferSourceFromTarget(value: string, fallback: SearchSource = "custom_web"): SearchSource {
  const trimmed = value.trim();
  const lower = trimmed.toLowerCase();
  if (/^\/?r\/[a-z0-9_]+$/i.test(trimmed) || /reddit\.com\/r\//i.test(trimmed)) return "reddit";
  if (/stackoverflow\.com|^tag:|^\[[^\]]+\]$/.test(lower)) return "stackoverflow";
  if (/facebook\.com\/groups|^fb:|facebook group/.test(lower)) return "facebook_groups";
  if (/news\.ycombinator\.com|hacker news|^hn:|ask hn|show hn/.test(lower)) return "hacker_news";
  if (/\b(near|in)\s+[a-z]/i.test(trimmed) && /\b(clinic|dentist|gym|restaurant|salon|law|lawyer|plumber|agency|shop|store|contractor|accountant)s?\b/i.test(trimmed)) {
    return "google_places";
  }
  return fallback;
}

export function targetFromLine(source: SearchSource, line: string): CampaignSourceTarget | undefined {
  const trimmed = line.trim();
  if (!trimmed) return undefined;
  const [rawLabel, rawUrlOrNotes] = trimmed.split("|").map((part) => part.trim());
  const firstUrl = trimmed.match(/https?:\/\/\S+/i)?.[0];
  const url = cleanUrl(rawUrlOrNotes) || cleanUrl(firstUrl);
  const label = (url && rawLabel !== url ? rawLabel : "") || (url ? labelFromUrl(url) : rawLabel);
  const normalizedLabel =
    source === "reddit" && /^\/?r\//i.test(label)
      ? label.replace(/^\/?r\//i, "r/")
      : label.replace(/^tag:/i, "").replace(/^\[|\]$/g, "");
  const tags = source === "stackoverflow" ? uniqueStrings([normalizedLabel]) : undefined;

  return {
    id: targetId(source, normalizedLabel, url),
    source,
    label: normalizedLabel,
    url,
    tags,
    enabled: true,
  };
}

export function targetsFromLines(source: SearchSource, value: string): CampaignSourceTarget[] {
  return uniqueStrings(value.split(/\r?\n/).map((line) => line.trim()))
    .map((line) => targetFromLine(source, line))
    .filter((target): target is CampaignSourceTarget => Boolean(target));
}

function sanitizeTarget(value: unknown, legacyFallback?: SearchSource): CampaignSourceTarget | undefined {
  if (!value || typeof value !== "object") return undefined;
  const record = value as Partial<CampaignSourceTarget>;
  const source = allSearchSources.includes(record.source as SearchSource)
    ? (record.source as SearchSource)
    : legacyFallback || "custom_web";
  const url = cleanUrl(record.url);
  const label = (typeof record.label === "string" ? record.label.trim() : "") || (url ? labelFromUrl(url) : "");
  if (!label) return undefined;
  const tags = Array.isArray(record.tags)
    ? uniqueStrings(record.tags.map((tag) => (typeof tag === "string" ? tag : "")).filter(Boolean))
    : source === "stackoverflow"
      ? [label]
      : undefined;

  return {
    id: typeof record.id === "string" && record.id.trim() ? record.id : targetId(source, label, url),
    source,
    label,
    url,
    tags,
    notes: typeof record.notes === "string" ? record.notes.trim() : undefined,
    enabled: record.enabled !== false,
  };
}

export function normalizeCampaignSourceTargets(
  sourceTargets?: unknown,
  legacyCommunities: string[] = [],
): CampaignSourceTarget[] {
  const explicitTargets = Array.isArray(sourceTargets)
    ? sourceTargets.map((target) => sanitizeTarget(target)).filter((target): target is CampaignSourceTarget => Boolean(target))
    : [];

  if (explicitTargets.length) return explicitTargets;

  return uniqueStrings(legacyCommunities)
    .map((value) => {
      const source = inferSourceFromTarget(value, "custom_web");
      return targetFromLine(source, value);
    })
    .filter((target): target is CampaignSourceTarget => Boolean(target));
}

export function sourceTargetsForSource(campaign: Pick<Campaign, "sourceTargets"> | undefined, source: SearchSource) {
  return (campaign?.sourceTargets || []).filter((target) => target.enabled !== false && target.source === source);
}

export function sourceTargetLabels(
  campaign?: Pick<Campaign, "sourceTargets"> & Partial<Pick<Campaign, "enabledSearchSources">>,
  options: { includeUrls?: boolean } = {},
) {
  const enabled = new Set(campaign?.enabledSearchSources?.length ? campaign.enabledSearchSources : allSearchSources);
  const includeUrls = options.includeUrls !== false;
  return uniqueStrings(
    (campaign?.sourceTargets || [])
      .filter((target) => target.enabled !== false)
      .filter((target) => enabled.has(target.source))
      .flatMap((target) => [target.label, ...(target.tags || []), ...(includeUrls ? [target.url || ""] : [])])
      .filter(Boolean),
  );
}

export function legacyCommunitiesFromSourceTargets(sourceTargets: CampaignSourceTarget[]) {
  return uniqueStrings(
    sourceTargets
      .filter((target) => target.enabled !== false)
      .filter((target) => target.source === "reddit" || target.source === "hacker_news" || target.source === "facebook_groups")
      .map((target) => target.label),
  );
}

export function replaceSourceTargets(
  sourceTargets: CampaignSourceTarget[],
  source: SearchSource,
  nextTargets: CampaignSourceTarget[],
) {
  return [
    ...sourceTargets.filter((target) => target.source !== source),
    ...nextTargets,
  ];
}

export function sourceTargetDisplayValue(campaign: Pick<Campaign, "sourceTargets">, source: SearchSource) {
  return sourceTargetsForSource(campaign, source)
    .map((target) => (target.url && target.label !== labelFromUrl(target.url) ? `${target.label} | ${target.url}` : target.url || target.label))
    .join("\n");
}

export function sourceTargetContext(campaign?: Pick<Campaign, "sourceTargets" | "enabledSearchSources">) {
  if (!campaign?.sourceTargets?.length) return "";
  const enabled = new Set(campaign.enabledSearchSources);
  return allSearchSources
    .filter((source) => enabled.has(source))
    .map((source) => {
      const targets = sourceTargetsForSource(campaign, source);
      if (!targets.length) return "";
      const values = targets.map((target) => {
        const suffix = target.url ? ` (${target.url})` : target.tags?.length ? ` (${target.tags.join(", ")})` : "";
        return `${target.label}${suffix}`;
      });
      return `${sourceLabels[source]} targets: ${values.join(", ")}`;
    })
    .filter(Boolean)
    .join("\n");
}
