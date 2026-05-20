import { normalizeWebsiteUrl } from "./campaignIcons";
import { compactText, uniqueStrings } from "./utils";

export interface WebsiteContext {
  url: string;
  title?: string;
  description?: string;
  siteName?: string;
  keywords: string[];
  headings: string[];
  excerpt?: string;
  fetchIssue?: string;
}

const urlLikePattern =
  /(?:https?:\/\/|www\.)[^\s<>"']+|(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}(?:\/[^\s<>"']*)?/gi;
const trailingPunctuationPattern = /[),.;:!?]+$/;
const websiteAcceptHeader = "text/html,application/xhtml+xml,text/plain,*/*";

function cleanUrlCandidate(value: string) {
  return value.trim().replace(trailingPunctuationPattern, "");
}

function normalizeWhitespace(value?: string | null) {
  return (value || "").replace(/\s+/g, " ").trim();
}

function issueMessage(error: unknown) {
  if (error instanceof Error && error.message) return error.message;
  return "Could not read website context.";
}

function bytesToText(bytes: number[]) {
  return new TextDecoder("utf-8", { fatal: false }).decode(new Uint8Array(bytes));
}

async function requestWebsiteText(url: string, timeoutMs: number) {
  if (typeof window !== "undefined" && window.__TAURI_INTERNALS__) {
    const { invoke } = await import("@tauri-apps/api/core");
    const result = await invoke<{ contentType: string; bytes: number[] }>("http_binary_request", {
      method: "GET",
      url,
      headers: {
        Accept: websiteAcceptHeader,
        "User-Agent": "OutreachWorkbench/0.1 local-first desktop search assistant",
      },
      timeoutMs,
    });
    return bytesToText(result.bytes || []);
  }

  const requestUrl = import.meta.env.DEV ? `/__outreach_proxy?url=${encodeURIComponent(url)}` : url;
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(requestUrl, {
      headers: {
        Accept: websiteAcceptHeader,
      },
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`Website returned ${response.status} ${response.statusText}`.trim());
    }
    return response.text();
  } finally {
    window.clearTimeout(timeout);
  }
}

function metaContent(document: Document, selectors: string[]) {
  for (const selector of selectors) {
    const content = document.querySelector(selector)?.getAttribute("content");
    const cleaned = normalizeWhitespace(content);
    if (cleaned) return cleaned;
  }
  return "";
}

function fallbackTitleFromHtml(html: string) {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return normalizeWhitespace(match?.[1]?.replace(/<[^>]+>/g, " "));
}

function parseWebsiteContext(url: string, html: string): WebsiteContext {
  if (typeof DOMParser === "undefined") {
    return {
      url,
      title: fallbackTitleFromHtml(html),
      keywords: [],
      headings: [],
      excerpt: compactText(normalizeWhitespace(html.replace(/<[^>]+>/g, " ")), 900),
    };
  }

  const document = new DOMParser().parseFromString(html, "text/html");
  document.querySelectorAll("script, style, noscript, svg").forEach((element) => element.remove());

  const title =
    metaContent(document, [
      'meta[property="og:title"]',
      'meta[name="twitter:title"]',
      'meta[name="application-name"]',
    ]) || normalizeWhitespace(document.title);
  const description = metaContent(document, [
    'meta[name="description"]',
    'meta[property="og:description"]',
    'meta[name="twitter:description"]',
  ]);
  const siteName = metaContent(document, [
    'meta[property="og:site_name"]',
    'meta[name="application-name"]',
    'meta[name="apple-mobile-web-app-title"]',
  ]);
  const keywords = uniqueStrings(
    metaContent(document, ['meta[name="keywords"]'])
      .split(/[,|]/)
      .map((keyword) => normalizeWhitespace(keyword))
      .filter(Boolean),
  ).slice(0, 12);
  const headings = uniqueStrings(
    Array.from(document.querySelectorAll("h1, h2"))
      .map((heading) => normalizeWhitespace(heading.textContent))
      .filter(Boolean),
  ).slice(0, 10);
  const mainText = normalizeWhitespace(
    document.querySelector("main")?.textContent ||
      document.querySelector("article")?.textContent ||
      document.body?.textContent ||
      "",
  );

  return {
    url,
    title,
    description,
    siteName,
    keywords,
    headings,
    excerpt: compactText(mainText, 1000),
  };
}

export function extractWebsiteUrls(input: string) {
  const matches = input.match(urlLikePattern) || [];
  return uniqueStrings(matches.map(cleanUrlCandidate).map(normalizeWebsiteUrl).filter(Boolean));
}

export async function readWebsiteContextFromBrief(input: string, fallbackWebsiteUrl = "", timeoutMs = 12000) {
  const url = extractWebsiteUrls(input)[0] || normalizeWebsiteUrl(fallbackWebsiteUrl);
  if (!url) return undefined;

  try {
    return parseWebsiteContext(url, await requestWebsiteText(url, timeoutMs));
  } catch (error) {
    return {
      url,
      keywords: [],
      headings: [],
      fetchIssue: issueMessage(error),
    } satisfies WebsiteContext;
  }
}

export function websiteContextPromptBlock(context?: WebsiteContext) {
  if (!context) return "";
  return [
    "Website context:",
    `URL: ${context.url}`,
    context.siteName ? `Site name: ${context.siteName}` : "",
    context.title ? `Title: ${context.title}` : "",
    context.description ? `Description: ${context.description}` : "",
    context.keywords.length ? `Keywords: ${context.keywords.join(", ")}` : "",
    context.headings.length ? `Visible headings: ${context.headings.join(" | ")}` : "",
    context.excerpt ? `Page excerpt: ${context.excerpt}` : "",
    context.fetchIssue ? `Website read issue: ${context.fetchIssue}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

export function campaignBriefWithWebsiteContext(brief: string, context?: WebsiteContext) {
  const contextBlock = websiteContextPromptBlock(context);
  return contextBlock ? `${brief.trim()}\n\n${contextBlock}` : brief.trim();
}
