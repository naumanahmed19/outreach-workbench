import type { AppSettings, Campaign, CampaignSourceTarget, SearchResult } from "../types";
import { debugLog, debugWarn } from "../lib/debug";
import { normalizeFacebookCaptureMode, normalizeOpportunityContentKind } from "../lib/facebookCapture";
import { searchResultDedupeKey } from "../lib/searchResultKeys";
import { sourceTargetsForSource } from "../lib/sourceTargets";
import type { SearchProvider } from "./interfaces";

interface FacebookCaptureResponse {
  results?: unknown[];
  debug?: unknown;
}

interface FacebookCaptureTarget {
  id: string;
  label: string;
  url?: string;
}

function readString(value: unknown, key: string) {
  if (!value || typeof value !== "object") return "";
  const record = value as Record<string, unknown>;
  return typeof record[key] === "string" ? record[key].trim() : "";
}

function resultFromItem(item: unknown): SearchResult | undefined {
  const url = readString(item, "url");
  const content = readString(item, "content");
  if (!url || !content) return undefined;

  return {
    title: readString(item, "title") || "Facebook Group post",
    url,
    source: readString(item, "source") || "Facebook Groups",
    community: readString(item, "community") || "Facebook Group",
    contentKind: normalizeOpportunityContentKind(readString(item, "contentKind")),
    authorOptional: readString(item, "authorOptional") || undefined,
    ageLabel: readString(item, "ageLabel") || "captured",
    activityLabel: readString(item, "activityLabel") || "captured post",
    content,
  };
}

function targetUrl(target: CampaignSourceTarget) {
  const directUrl = target.url?.trim();
  if (directUrl) return directUrl;
  return target.label.match(/https?:\/\/\S+/i)?.[0] || undefined;
}

function captureTargets(campaign?: Campaign): FacebookCaptureTarget[] {
  return sourceTargetsForSource(campaign, "facebook_groups")
    .map((target) => ({
      id: target.id,
      label: target.label,
      url: targetUrl(target),
    }))
    .filter((target) => Boolean(target.url));
}

function maxPostsPerGroup(settings: AppSettings, targetCount: number) {
  const maxResults = Math.min(Math.max(settings.maxSearchResults || 12, 1), 50);
  return Math.max(3, Math.ceil(maxResults / Math.max(targetCount, 1)));
}

async function runDesktopCapture(input: Record<string, unknown>) {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<FacebookCaptureResponse>("capture_facebook_group_posts", { input });
}

async function runDevCapture(input: Record<string, unknown>) {
  const response = await fetch("/__outreach_facebook_capture", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  });
  const json = (await response.json().catch(() => ({}))) as FacebookCaptureResponse & { error?: string };
  if (!response.ok) throw new Error(json.error || "Facebook capture failed.");
  return json;
}

export class FacebookGroupsPlaywrightProvider implements SearchProvider {
  id = "facebook-playwright";
  private debugSnapshot: unknown;

  constructor(private settings: AppSettings) {}

  getDebugSnapshot() {
    return this.debugSnapshot;
  }

  async search(query: string, campaign?: Campaign): Promise<SearchResult[]> {
    if (!campaign?.enabledSearchSources?.includes("facebook_groups")) return [];
    const targets = captureTargets(campaign);
    const captureMode = normalizeFacebookCaptureMode(campaign.facebookCaptureMode);
    if (!targets.length) {
      this.debugSnapshot = {
        request: {
          query,
          campaign: campaign.name,
          skipped: "No Facebook group targets with URLs",
        },
      };
      return [];
    }

    const input = {
      query,
      campaignId: campaign.id,
      campaignName: campaign.name,
      targets,
      captureMode,
      maxCommentsPerPost: captureMode === "posts_and_comments" ? 5 : 0,
      maxPostsPerGroup: maxPostsPerGroup(this.settings, targets.length),
      timeoutMs: Math.max(this.settings.requestTimeoutMs || 600000, 600000),
      headless: false,
    };

    debugLog("Facebook Playwright capture started", {
      campaign: campaign.name,
      captureMode,
      targets: targets.map((target) => target.label),
      maxPostsPerGroup: input.maxPostsPerGroup,
    });
    this.debugSnapshot = { request: input };

    try {
      const output =
        typeof window !== "undefined" && window.__TAURI_INTERNALS__
          ? await runDesktopCapture(input)
          : import.meta.env.DEV
            ? await runDevCapture(input)
            : { results: [] };
      const results = this.normalizeResults(
        (Array.isArray(output.results) ? output.results : [])
          .map(resultFromItem)
          .filter((result): result is SearchResult => Boolean(result)),
      ).slice(0, this.settings.maxSearchResults || 12);
      this.debugSnapshot = {
        request: input,
        response: {
          parsedCount: results.length,
          debug: output.debug,
          sampleTitles: results.slice(0, 5).map((result) => result.title),
        },
      };
      debugLog("Facebook Playwright capture finished", {
        count: results.length,
        sampleTitles: results.slice(0, 3).map((result) => result.title),
      });
      return results;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      debugWarn("Facebook Playwright capture failed", message);
      this.debugSnapshot = {
        request: input,
        response: {
          parsedCount: 0,
          error: message,
        },
      };
      return [];
    }
  }

  normalizeResults(results: SearchResult[]): SearchResult[] {
    const seen = new Set<string>();
    return results.filter((result) => {
      const key = searchResultDedupeKey(result);
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }
}
