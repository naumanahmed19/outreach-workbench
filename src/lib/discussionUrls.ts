import type { SearchResult } from "../types";

export interface DiscussionUrlDetails {
  url: string;
  source: string;
  community: string;
  title: string;
}

function trimUrl(url: string) {
  return url.trim().replace(/[)\].,;]+$/g, "");
}

function titleFromSlug(slug: string) {
  return decodeURIComponent(slug.replace(/[-_]+/g, " ")).replace(/\s+/g, " ").trim();
}

function titleFromUrl(url: string) {
  try {
    const parsed = new URL(url);
    const redditSlug = parsed.pathname.match(/\/comments\/[^/]+\/([^/]+)/i)?.[1];
    const stackSlug = parsed.pathname.match(/\/questions\/\d+\/([^/]+)/i)?.[1];
    const slug = redditSlug || stackSlug;
    return slug ? titleFromSlug(slug) : parsed.hostname.replace(/^www\./, "");
  } catch {
    return "Imported discussion";
  }
}

export function extractUrls(text: string) {
  return Array.from(text.matchAll(/https?:\/\/[^\s<>"']+/gi))
    .map((match) => trimUrl(match[0]))
    .filter(Boolean);
}

export function canonicalizeDiscussionUrl(rawUrl: string): DiscussionUrlDetails | undefined {
  const cleaned = trimUrl(rawUrl);
  if (!/^https?:\/\//i.test(cleaned)) return undefined;

  try {
    const parsed = new URL(cleaned);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "").replace(/^old\./, "").replace(/^new\./, "").replace(/^m\./, "");
    const path = parsed.pathname.replace(/\/+/g, "/");

    if (host === "reddit.com") {
      const match = path.match(/^\/r\/([A-Za-z0-9_]+)\/comments\/([A-Za-z0-9]+)(?:\/([^/]+))?/i);
      if (!match) return undefined;
      const community = `r/${match[1]}`;
      const slug = match[3] ? `/${match[3]}` : "";
      return {
        url: `https://www.reddit.com/r/${match[1]}/comments/${match[2]}${slug}/`,
        source: "Reddit",
        community,
        title: match[3] ? titleFromSlug(match[3]) : `${community} thread`,
      };
    }

    if (host === "redd.it") {
      const id = path.split("/").filter(Boolean)[0];
      if (!id) return undefined;
      return {
        url: `https://redd.it/${id}`,
        source: "Reddit",
        community: "Reddit",
        title: "Reddit thread",
      };
    }

    if (host === "news.ycombinator.com" && parsed.searchParams.get("id")) {
      return {
        url: `https://news.ycombinator.com/item?id=${parsed.searchParams.get("id")}`,
        source: "Hacker News",
        community: "Hacker News",
        title: "Hacker News thread",
      };
    }

    if (host === "stackoverflow.com") {
      const match = path.match(/^\/questions\/(\d+)(?:\/([^/]+))?/i);
      if (!match) return undefined;
      const slug = match[2] ? `/${match[2]}` : "";
      return {
        url: `https://stackoverflow.com/questions/${match[1]}${slug}`,
        source: "Stack Overflow",
        community: "Stack Overflow",
        title: match[2] ? titleFromSlug(match[2]) : "Stack Overflow question",
      };
    }

    if (host === "facebook.com") {
      const groupPost = path.match(/^\/groups\/([^/]+)\/(?:posts|permalink)\/([^/]+)/i);
      if (!groupPost) return undefined;
      return {
        url: `https://www.facebook.com/groups/${groupPost[1]}/posts/${groupPost[2]}/`,
        source: "Facebook Groups",
        community: groupPost[1].replace(/[-_]+/g, " "),
        title: "Facebook Group post",
      };
    }

    const discussionLikePath =
      /^\/(t|topic|topics|thread|threads|discussion|discussions|question|questions|post|posts|forum|forums)\b/i.test(path) ||
      /\/(t|topic|topics|thread|threads|discussion|discussions|question|questions|post|posts)\//i.test(path);
    const blockedPath = /^\/?(search|login|signin|signup|users?|members?|profile|profiles?)\b/i.test(
      path.replace(/^\/+/, ""),
    );
    if (discussionLikePath && !blockedPath) {
      return {
        url: `${parsed.protocol}//${parsed.hostname}${path}`.replace(/\/$/, ""),
        source: "Custom Web",
        community: host,
        title: titleFromUrl(cleaned),
      };
    }
  } catch {
    return undefined;
  }

  return undefined;
}

export function normalizeDiscussionUrl(url: string) {
  return (canonicalizeDiscussionUrl(url)?.url || url).replace(/[?#].*$/, "").replace(/\/$/, "").toLowerCase();
}

export function facebookCapturedDiscussionKey(rawUrl: string) {
  const cleaned = trimUrl(rawUrl);
  if (!/#captured-[a-z0-9]+/i.test(cleaned)) return "";

  try {
    const parsed = new URL(cleaned);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "").replace(/^m\./, "");
    if (host !== "facebook.com") return "";

    const path = parsed.pathname.replace(/\/+/g, "/").replace(/\/$/, "");
    if (!/^\/groups\/[^/]+$/i.test(path)) return "";

    const capturedHash = parsed.hash.match(/^#captured-[a-z0-9]+/i)?.[0];
    return capturedHash ? `facebook_captured:${path.toLowerCase()}${capturedHash.toLowerCase()}` : "";
  } catch {
    return "";
  }
}

export function isDiscussionUrl(url: string) {
  return Boolean(canonicalizeDiscussionUrl(url));
}

export function searchResultFromUrl(rawUrl: string, content?: string): SearchResult | undefined {
  const details = canonicalizeDiscussionUrl(rawUrl);
  if (!details) return undefined;
  const title = details.title || titleFromUrl(details.url);
  return {
    title,
    url: details.url,
    source: details.source,
    community: details.community,
    contentKind: "post",
    ageLabel: "imported",
    activityLabel: "manual URL",
    content: content || `Imported discussion URL: ${details.url}`,
  };
}
