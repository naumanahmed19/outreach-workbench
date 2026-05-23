#!/usr/bin/env node
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const ARTICLE_SELECTOR = 'div[role="article"]';
const STORY_MESSAGE_SELECTOR = '[data-ad-rendering-role="story_message"], [data-ad-preview="message"], [data-ad-comet-preview="message"]';
const POST_SURFACE_SELECTOR = `${STORY_MESSAGE_SELECTOR}, ${ARTICLE_SELECTOR}`;
const FEED_SELECTOR = 'div[role="feed"], div[data-testid="post_scroller"], div[role="main"]';
const LOGIN_URL_PATTERN = /facebook\.com\/(?:login|checkpoint|recover|two_step_verification|confirmemail|privacy\/consent)/i;

function log(message, meta) {
  const suffix = meta ? ` ${JSON.stringify(meta)}` : "";
  process.stderr.write(`[facebook-capture] ${message}${suffix}\n`);
}

function errorMessage(error) {
  return error instanceof Error ? error.message : String(error);
}

function hashText(value) {
  return createHash("sha1").update(value).digest("hex").slice(0, 12);
}

function compactWhitespace(value) {
  return String(value || "").replace(/\r/g, "\n").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
}

function cleanLine(line) {
  return line.replace(/\s+/g, " ").trim();
}

function cleanCapturedText(value) {
  const blocked = /^(like|comment|share|send|all reactions|most relevant|write a comment|view more comments|top fan|top contributor|follow|join group|invite|copy link)$/i;
  const lines = compactWhitespace(value)
    .split("\n")
    .map(cleanLine)
    .filter(Boolean)
    .filter((line) => !blocked.test(line));
  const output = [];
  for (const line of lines) {
    if (output[output.length - 1] === line) continue;
    output.push(line);
  }
  return output.join("\n");
}

function isUsefulCommentContent(content) {
  const trimmed = cleanLine(content);
  if (!trimmed || trimmed.length < 18) return false;
  if (/^[.\s…]+$/.test(trimmed)) return false;

  const words = trimmed
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);
  if (words.length < 4) return false;
  if (words.includes("link") || words.includes("links")) return false;

  const lowValueWords = new Set([
    "bump",
    "f",
    "follow",
    "following",
    "interested",
    "link",
    "links",
    "like",
    "ok",
    "okay",
    "same",
    "up",
    "yes",
  ]);
  return !words.every((word) => lowValueWords.has(word));
}

function titleFromContent(content, fallback) {
  const lines = content
    .split("\n")
    .map(cleanLine)
    .filter((line) => line.length >= 12)
    .filter((line) => !/^(anonymous participant|admin|moderator)$/i.test(line));
  const first = lines[0] || fallback || "Facebook Group post";
  const words = first.split(/\s+/).slice(0, 18).join(" ");
  return words.length < first.length ? `${words}...` : words;
}

function groupSlugFromUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return parsed.pathname.match(/\/groups\/([^/]+)/i)?.[1] || "";
  } catch {
    return "";
  }
}

function displayGroupName(target) {
  const label = cleanLine(target.label || "");
  if (label) return label.replace(/^Facebook group:\s*/i, "");
  const slug = groupSlugFromUrl(target.url || "");
  return slug ? slug.replace(/[-_]+/g, " ") : "Facebook Group";
}

function normalizeGroupUrl(target) {
  const raw = String(target.url || target.label || "").trim();
  const directUrl = raw.match(/https?:\/\/\S+/i)?.[0] || raw;
  if (!/^https?:\/\//i.test(directUrl)) return "";
  try {
    const parsed = new URL(directUrl);
    if (!parsed.hostname.toLowerCase().includes("facebook.com")) return "";
    const group = parsed.pathname.match(/\/groups\/([^/]+)/i)?.[1];
    if (!group) return "";
    return `https://www.facebook.com/groups/${group}`;
  } catch {
    return "";
  }
}

function facebookGroupSearchUrl(groupUrl, query) {
  const cleanedQuery = cleanLine(query || "");
  if (!cleanedQuery) return groupUrl;
  try {
    const parsed = new URL(groupUrl);
    const group = parsed.pathname.match(/\/groups\/([^/]+)/i)?.[1];
    if (!group) return groupUrl;
    parsed.pathname = `/groups/${group}/search/`;
    parsed.search = "";
    parsed.searchParams.set("q", cleanedQuery);
    return parsed.toString();
  } catch {
    return groupUrl;
  }
}

function outputFromBatches(input, targets, batches, extraDebug = {}) {
  const seen = new Set();
  const results = [];
  for (const item of batches.flatMap((batch) => batch.results || [])) {
    const key = item.url || hashText(item.content);
    if (seen.has(key)) continue;
    seen.add(key);
    results.push(item);
  }

  return {
    results,
    debug: {
      profileDir: input.profileDir,
      targetCount: targets.length,
      batches: batches.map((batch) => batch.debug),
      ...extraDebug,
    },
  };
}

async function writePartialOutput(input, targets, batches, reason) {
  const partialOutputPath = String(input.partialOutputPath || "").trim();
  if (!partialOutputPath) return;
  const payload = outputFromBatches(input, targets, batches, {
    partial: true,
    partialReason: reason,
  });
  if (!payload.results.length) return;
  await writeFile(partialOutputPath, JSON.stringify(payload), "utf8").catch((error) => {
    log("Failed to write Facebook partial capture checkpoint", { error: errorMessage(error) });
  });
}

function normalizePostUrl(rawUrl, groupUrl, fallbackHash) {
  const fallback = `${groupUrl.replace(/\/$/, "")}#captured-${fallbackHash}`;
  if (isFacebookReelUrl(rawUrl)) return "";
  if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) return fallback;
  try {
    const parsed = new URL(rawUrl);
    if (!parsed.hostname.toLowerCase().includes("facebook.com")) return fallback;

    const groupPost = parsed.pathname.match(/\/groups\/([^/]+)\/(?:posts|permalink)\/([^/?#]+)/i);
    if (groupPost) {
      return `https://www.facebook.com/groups/${groupPost[1]}/permalink/${groupPost[2]}/`;
    }

    const group = parsed.pathname.match(/\/groups\/([^/]+)/i)?.[1] || groupSlugFromUrl(groupUrl);
    const storyId =
      parsed.searchParams.get("story_fbid") ||
      parsed.searchParams.get("multi_permalinks") ||
      parsed.searchParams.get("fbid");
    if (group && storyId) return `https://www.facebook.com/groups/${group}/permalink/${storyId}/`;
  } catch {
    return fallback;
  }
  return fallback;
}

function isCapturedFallbackPostUrl(url) {
  return /facebook\.com\/groups\/[^/?#]+#captured-[a-z0-9]+/i.test(url || "");
}

function normalizeCommentUrl(rawUrl, postUrl, fallbackHash) {
  const postBase = String(postUrl || "").replace(/[?#].*$/, "").replace(/\/$/, "");
  const fallback = `${postBase || "https://www.facebook.com"}#comment-${fallbackHash}`;
  if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) return fallback;
  try {
    const parsed = new URL(rawUrl);
    if (!parsed.hostname.toLowerCase().includes("facebook.com")) return fallback;
    const commentId =
      parsed.searchParams.get("comment_id") ||
      parsed.searchParams.get("reply_comment_id") ||
      parsed.searchParams.get("comment_tracking") ||
      parsed.hash.replace(/^#/, "");
    return commentId ? `${postBase}#comment-${commentId}` : fallback;
  } catch {
    return fallback;
  }
}

function isFacebookReelUrl(rawUrl) {
  if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) return false;
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    if (host === "fb.watch") return true;
    if (!host.includes("facebook.com")) return false;
    return (
      /^\/(?:reel|reels|watch|videos)\b/i.test(parsed.pathname) ||
      /^\/share\/(?:r|v)\//i.test(parsed.pathname)
    );
  } catch {
    return false;
  }
}

function isFacebookLoginUrl(rawUrl) {
  return LOGIN_URL_PATTERN.test(rawUrl || "");
}

async function visiblePostSurfaceCount(page) {
  return page.locator(POST_SURFACE_SELECTOR).count().catch(() => 0);
}

async function waitForVisiblePosts(page, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  let loginNoticeShown = false;
  let postNoticeShown = false;

  while (Date.now() < deadline) {
    const currentUrl = page.url();
    const remainingMs = Math.max(1000, deadline - Date.now());

    if (isFacebookLoginUrl(currentUrl)) {
      if (!loginNoticeShown) {
        log("Facebook login or checkpoint is open. Complete it in the visible browser; capture will continue after the group page loads.");
        loginNoticeShown = true;
      }
      await page.waitForURL(/facebook\.com\/groups\//i, { timeout: Math.min(remainingMs, 30_000) }).catch(() => undefined);
      continue;
    }

    const postSurfaceCount = await visiblePostSurfaceCount(page);
    if (postSurfaceCount > 0) return;

    if (!postNoticeShown) {
      log("Waiting for visible Facebook group posts before capturing.");
      postNoticeShown = true;
    }
    await page.waitForSelector(POST_SURFACE_SELECTOR, { timeout: Math.min(remainingMs, 15_000) }).then(() => undefined).catch(() => undefined);
    if ((await visiblePostSurfaceCount(page)) > 0) return;
    await page.waitForTimeout(1000);
  }

  throw new Error("Timed out waiting for Facebook login/group posts. Leave the Playwright browser open, complete login, then rerun capture.");
}

function readArg(name) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : "";
}

async function readInput() {
  const inputPath = readArg("--input");
  if (inputPath) return JSON.parse(await readFile(resolve(inputPath), "utf8"));

  let body = "";
  for await (const chunk of process.stdin) body += chunk.toString();
  return body.trim() ? JSON.parse(body) : {};
}

async function loadPlaywright() {
  try {
    return await import("playwright");
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Playwright is not installed or cannot be loaded. Run bun install first. ${message}`);
  }
}

async function launchContext(chromium, input) {
  const profileDir = resolve(String(input.profileDir || ".facebook-playwright-profile"));
  await mkdir(profileDir, { recursive: true });
  const baseOptions = {
    headless: Boolean(input.headless),
    viewport: { width: 1440, height: 960 },
    locale: "en-US",
    args: ["--disable-dev-shm-usage"],
  };

  const preferredChannel = String(input.channel || process.env.PLAYWRIGHT_CHROME_CHANNEL || "chrome").trim();
  if (preferredChannel) {
    try {
      return await chromium.launchPersistentContext(profileDir, {
        ...baseOptions,
        channel: preferredChannel,
      });
    } catch (error) {
      log("Chrome channel launch failed, falling back to bundled Chromium", {
        channel: preferredChannel,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return chromium.launchPersistentContext(profileDir, baseOptions);
}

async function grantFacebookClipboardPermissions(context) {
  await context
    .grantPermissions(["clipboard-read", "clipboard-write"], { origin: "https://www.facebook.com" })
    .catch((error) => {
      log("Clipboard permission grant failed; Copy link fallback may be unavailable.", { error: errorMessage(error) });
    });
}

async function waitForFacebookSurface(page, captureUrl, timeoutMs) {
  await page.goto(captureUrl, { waitUntil: "domcontentloaded", timeout: Math.min(timeoutMs, 60_000) });
  await waitForVisiblePosts(page, timeoutMs);
}

async function visibleStoryFingerprints(page) {
  const values = await page.evaluate((storySelector) => {
    const compact = (value) => String(value || "").replace(/\s+/g, " ").trim();
    return Array.from(document.querySelectorAll(storySelector))
      .map((message) => {
        const rect = message.getBoundingClientRect();
        const text = compact(message.innerText || message.textContent || "");
        const links = Array.from(message.querySelectorAll("a[href]")).map((link) => link.href).join("|");
        return {
          value: `${links}\n${text.slice(0, 320)}`,
          top: rect.top,
          height: rect.height,
          textLength: text.length,
        };
      })
      .filter((item) => item.textLength >= 20)
      .filter((item) => item.height > 0 && item.top > -400 && item.top < window.innerHeight + 1600)
      .map((item) => item.value);
  }, STORY_MESSAGE_SELECTOR).catch(() => []);

  return values.map(hashText);
}

async function waitForNewVisibleStories(page, previousFingerprints, timeoutMs = 8000) {
  const previous = new Set(previousFingerprints);
  const deadline = Date.now() + timeoutMs;
  let current = [];

  while (Date.now() < deadline) {
    await page.waitForTimeout(500);
    current = await visibleStoryFingerprints(page);
    if (current.some((fingerprint) => !previous.has(fingerprint))) return current;
  }

  return current;
}

async function scrollForMoreStories(page, previousFingerprints) {
  const previous = new Set(previousFingerprints);
  const viewportHeight = await page.evaluate(() => window.innerHeight).catch(() => 960);
  const firstStep = Math.max(650, Math.round(viewportHeight * 0.75));
  const secondStep = Math.max(500, Math.round(viewportHeight * 0.55));

  await page.mouse.wheel(0, firstStep);
  await page.waitForTimeout(1200 + Math.floor(Math.random() * 500));
  let fingerprints = await waitForNewVisibleStories(page, previousFingerprints, 4500);
  if (fingerprints.some((fingerprint) => !previous.has(fingerprint))) return fingerprints;

  await page.mouse.wheel(0, secondStep);
  await page.waitForTimeout(1500 + Math.floor(Math.random() * 700));
  fingerprints = await waitForNewVisibleStories(page, fingerprints.length ? fingerprints : previousFingerprints, 6000);
  return fingerprints;
}

async function returnToCaptureSurfaceIfMedia(page, captureUrl) {
  if (!isFacebookReelUrl(page.url())) return false;
  log("Facebook opened a Reel/video surface; returning to capture surface.", { url: page.url(), captureUrl });
  await page.goto(captureUrl, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await waitForVisiblePosts(page, 90_000);
  return true;
}

async function expandVisiblePosts(page) {
  await page.evaluate(() => {
    const isFacebookMediaUrl = (href) => {
      try {
        const parsed = new URL(href);
        const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
        if (host === "fb.watch") return true;
        if (!host.includes("facebook.com")) return false;
        return (
          /^\/(?:reel|reels|watch|videos)\b/i.test(parsed.pathname) ||
          /^\/share\/(?:r|v)\//i.test(parsed.pathname)
        );
      } catch {
        return false;
      }
    };
    const hasLargeMedia = (root) => Array.from(root.querySelectorAll("img, video")).some((media) => {
      const rect = media.getBoundingClientRect();
      return rect.width >= 120 && rect.height >= 120;
    });
    const labels = [/see more/i, /show more/i];
    const controls = Array.from(document.querySelectorAll('div[role="button"], span[role="button"]'));
    for (const control of controls) {
      const text = (control.textContent || "").trim();
      if (!labels.some((pattern) => pattern.test(text))) continue;
      const article = control.closest('div[role="article"]');
      if (article) {
        if (article.parentElement?.closest('div[role="article"]')) continue;
        const links = Array.from(article.querySelectorAll("a[href]")).map((link) => link.href);
        if (links.some(isFacebookMediaUrl) || hasLargeMedia(article)) continue;
      }
      try {
        control.click();
      } catch {
        // Ignore controls that are no longer attached or clickable.
      }
    }
  });
}

async function expandVisibleComments(page) {
  await page.evaluate(() => {
    const labels = [
      /view\s+\d+\s+(?:more|previous)?\s*comments?/i,
      /view more comments?/i,
      /view previous comments?/i,
      /show more comments?/i,
      /more comments?/i,
      /see more comments?/i,
    ];
    const controls = Array.from(document.querySelectorAll('div[role="button"], span[role="button"], a[role="link"], a'));
    for (const control of controls) {
      const text = (control.textContent || "").trim();
      if (!labels.some((pattern) => pattern.test(text))) continue;
      try {
        control.click();
      } catch {
        // Ignore controls that are no longer attached or clickable.
      }
    }
  });
}

async function collectVisiblePosts(page, target, groupUrl) {
  const groupName = displayGroupName(target);
  const rawEntries = await page.evaluate(({ articleSelector, storySelector }) => {
    const urlTextPattern = /(?:https?:\/\/|www\.)\S+|\b[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/\S*)?/i;
    const isExternalContentLink = (href) => {
      try {
        const parsed = new URL(href);
        const host = parsed.hostname.toLowerCase();
        if (!/^https?:$/i.test(parsed.protocol)) return false;
        if ((host === "l.facebook.com" || host === "lm.facebook.com") && parsed.searchParams.get("u")) return true;
        if (host.includes("facebook.com") || host.includes("fbcdn.net")) return false;
        return true;
      } catch {
        return false;
      }
    };
    const isFacebookMediaUrl = (href) => {
      try {
        const parsed = new URL(href);
        const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
        if (host === "fb.watch") return true;
        if (!host.includes("facebook.com")) return false;
        return (
          /^\/(?:reel|reels|watch|videos)\b/i.test(parsed.pathname) ||
          /^\/share\/(?:r|v)\//i.test(parsed.pathname)
        );
      } catch {
        return false;
      }
    };
    const isCommentArticle = (article) => /^comment by\b/i.test(article?.getAttribute("aria-label") || "");
    const isInsideCommentArticle = (element, root) => {
      const article = element.closest(articleSelector);
      return Boolean(article && article !== root && isCommentArticle(article));
    };
    const scopedElements = (root, query) =>
      root ? Array.from(root.querySelectorAll(query)).filter((element) => !isInsideCommentArticle(element, root)) : [];
    const scopedLinks = (root) => scopedElements(root, "a[href]").map((link) => link.href);
    const hasAttachedMedia = (root) => scopedElements(root, "img, video").some((media) => {
      const rect = media.getBoundingClientRect();
      return rect.width >= 120 && rect.height >= 120;
    });
    const hasPostAction = (root) =>
      scopedElements(root, "[data-ad-rendering-role], [aria-label]").some((element) => {
        const role = element.getAttribute("data-ad-rendering-role") || "";
        const label = element.getAttribute("aria-label") || "";
        return (
          /^(?:like_button|comment_button|share_button)$/i.test(role) ||
          /^(?:Actions for this post|Leave a comment|Send this to friends)/i.test(label)
        );
      });
    const isPostPermalink = (href) =>
      !/[?&](?:comment_id|reply_comment_id|comment_tracking)=|#comment/i.test(href) &&
      (/facebook\.com\/groups\/[^/]+\/(?:posts|permalink)\//i.test(href) || /story_fbid=|multi_permalinks=|\/posts\/|\/permalink\//i.test(href));
    const captureIdFor = (root, index) => {
      if (!root) return "";
      const existing = root.getAttribute("data-outreach-capture-id");
      if (existing) return existing;
      const next = `post-${Date.now()}-${index}-${Math.random().toString(36).slice(2)}`;
      root.setAttribute("data-outreach-capture-id", next);
      return next;
    };
    const findPostRoot = (message) => {
      const closestArticle = message.closest(articleSelector);
      if (isCommentArticle(closestArticle)) return { root: closestArticle, isComment: true };

      let root = closestArticle || message.parentElement;
      let best = root;
      for (let depth = 0; root && depth < 9; depth += 1) {
        best = root;
        const links = scopedLinks(root);
        if (links.some(isPostPermalink) || hasPostAction(root)) return { root, isComment: false };
        root = root.parentElement;
      }
      return { root: best, isComment: false };
    };
    const messages = Array.from(document.querySelectorAll(storySelector))
      .filter((message) => !message.parentElement?.closest(storySelector));

    return messages.map((message, index) => {
      const { root, isComment } = findPostRoot(message);
      const text = message.innerText || message.textContent || "";
      const rootText = root?.innerText || root?.textContent || "";
      const messageLinks = Array.from(message.querySelectorAll("a[href]")).map((link) => link.href);
      const links = Array.from(new Set([...messageLinks, ...scopedLinks(root)]));
      const hasUrl = urlTextPattern.test(text) || messageLinks.some(isExternalContentLink) || links.some(isExternalContentLink);
      const hasMedia = hasAttachedMedia(root);
      const isReel = links.some(isFacebookMediaUrl);
      const permalink =
        links.find((href) => /facebook\.com\/groups\/[^/]+\/(?:posts|permalink)\//i.test(href) && !/[?&](?:comment_id|reply_comment_id)=/i.test(href)) ||
        links.find(isPostPermalink) ||
        "";
      const authorElement =
        scopedElements(root, "a[href*='/user/'] span, a[href*='profile.php'] span")[0] ||
        scopedElements(root, "h2 strong, h3 strong, strong a[role='link'], [data-ad-rendering-role='profile_name'] a[role='link'] span")[0];
      const timeElement =
        scopedElements(root, "abbr[title], a[href*='/posts/'] span, a[href*='/permalink/'] span, a[href*='story_fbid'] span, a[aria-label*='h'], a[aria-label*='day']")[0];
      const commentText = rootText.match(/(\d+\s+comments?)/i)?.[1] || "";
      return {
        text,
        href: permalink,
        captureId: captureIdFor(root, index),
        isNestedArticle: isComment,
        isReel,
        hasUrl,
        hasMedia,
        author: authorElement?.textContent || "",
        age: timeElement?.getAttribute("title") || timeElement?.getAttribute("aria-label") || timeElement?.textContent || "",
        activity: commentText,
      };
    });
  }, { articleSelector: ARTICLE_SELECTOR, storySelector: STORY_MESSAGE_SELECTOR });

  const filtered = {
    nestedOrComment: 0,
    reels: 0,
    withUrl: 0,
    withMedia: 0,
    shortText: 0,
  };
  const urlResolution = {
    fromCard: 0,
    fromShare: 0,
    fromActions: 0,
    fallback: 0,
  };
  const entries = [];

  for (const entry of rawEntries) {
    if (entry.isNestedArticle) {
      filtered.nestedOrComment += 1;
      continue;
    }
    if (entry.isReel) {
      filtered.reels += 1;
      continue;
    }
    if (entry.hasUrl) {
      filtered.withUrl += 1;
      continue;
    }
    if (entry.hasMedia) {
      filtered.withMedia += 1;
      continue;
    }

    const content = cleanCapturedText(entry.text);
    if (content.length < 40) {
      filtered.shortText += 1;
      continue;
    }

    const fallbackHash = hashText(`${groupUrl}\n${content}`);
    let url = normalizePostUrl(entry.href, groupUrl, fallbackHash);
    if (isCapturedFallbackPostUrl(url)) {
      const resolved = await resolvePostPermalinkFromControls(page, entry.captureId, groupUrl, fallbackHash);
      if (resolved.url) {
        url = resolved.url;
        if (resolved.method === "share") urlResolution.fromShare += 1;
        if (resolved.method === "actions") urlResolution.fromActions += 1;
      }
    } else {
      urlResolution.fromCard += 1;
    }
    if (!url) {
      filtered.reels += 1;
      continue;
    }
    if (isCapturedFallbackPostUrl(url)) urlResolution.fallback += 1;
    entries.push({
      title: titleFromContent(content, `${groupName} Facebook post`),
      url,
      source: "Facebook Groups",
      community: groupName,
      contentKind: "post",
      authorOptional: cleanLine(entry.author || "") || undefined,
      ageLabel: cleanLine(entry.age || "") || "captured",
      activityLabel: cleanLine(entry.activity || "") || "captured post",
      content,
    });
  }

  return {
    entries,
    debug: {
      candidateCount: rawEntries.length,
      candidateTextLengths: rawEntries.slice(0, 5).map((entry) => cleanCapturedText(entry.text).length),
      filtered,
      urlResolution,
    },
  };
}

async function readClipboardText(page) {
  return page
    .evaluate(async () => {
      try {
        return (await navigator.clipboard?.readText?.()) || "";
      } catch {
        return "";
      }
    })
    .catch(() => "");
}

function normalizedRealPostUrl(rawUrl, groupUrl, fallbackHash) {
  const normalized = normalizePostUrl(rawUrl, groupUrl, fallbackHash);
  return normalized && !isCapturedFallbackPostUrl(normalized) ? normalized : "";
}

async function resolveFacebookShareRedirect(page, rawUrl, groupUrl, fallbackHash) {
  if (!rawUrl || !/^https?:\/\/(?:www\.)?facebook\.com\/share\//i.test(rawUrl)) return "";

  let resolverPage;
  try {
    resolverPage = await page.context().newPage();
    await resolverPage.goto(rawUrl, { waitUntil: "domcontentloaded", timeout: 20_000 });
    await resolverPage.waitForTimeout(1200);

    const fromFinalUrl = normalizedRealPostUrl(resolverPage.url(), groupUrl, fallbackHash);
    if (fromFinalUrl) return fromFinalUrl;

    const linkedPermalink = await resolverPage
      .evaluate(() => {
        const links = Array.from(document.querySelectorAll("a[href]")).map((link) => link.href);
        return (
          links.find((href) => /facebook\.com\/groups\/[^/]+\/(?:posts|permalink)\//i.test(href)) ||
          links.find((href) => /story_fbid=|multi_permalinks=|fbid=/i.test(href)) ||
          ""
        );
      })
      .catch(() => "");
    return normalizedRealPostUrl(linkedPermalink, groupUrl, fallbackHash);
  } catch (error) {
    log("Failed to resolve Facebook share redirect", { url: rawUrl, error: errorMessage(error) });
    return "";
  } finally {
    await resolverPage?.close().catch(() => undefined);
  }
}

async function clickFirstAvailable(locators, timeoutMs = 2_500) {
  for (const locator of locators) {
    const count = await locator.count().catch(() => 0);
    if (!count) continue;
    const first = locator.first();
    await first.scrollIntoViewIfNeeded().catch(() => undefined);
    try {
      await first.click({ timeout: timeoutMs });
      return true;
    } catch {
      // Try the next matching locator.
    }
  }
  return false;
}

async function copiedPostUrlAfterClick(page, previousClipboard, groupUrl, fallbackHash) {
  await page.waitForTimeout(700);
  const copied = await readClipboardText(page);
  const normalized = normalizedRealPostUrl(copied, groupUrl, fallbackHash);
  if (normalized) return normalized;

  const redirected = await resolveFacebookShareRedirect(page, copied, groupUrl, fallbackHash);
  if (redirected) return redirected;

  return copied && copied !== previousClipboard ? copied : "";
}

async function resolvePostPermalinkFromShareDialog(page, root, groupUrl, fallbackHash) {
  const shareButton = root
    .locator(
      [
        '[role="button"]:has([data-ad-rendering-role="share_button"])',
        '[role="button"][aria-haspopup="dialog"][aria-label*="Send this to friends"]',
        '[role="button"][aria-haspopup="dialog"][aria-label*="post it on your profile"]',
        '[role="button"][aria-label*="Share"]',
      ].join(", "),
    )
    .first();
  if (!(await shareButton.count().catch(() => 0))) return "";

  const previousClipboard = await readClipboardText(page);

  try {
    await page.keyboard.press("Escape").catch(() => undefined);
    await shareButton.scrollIntoViewIfNeeded().catch(() => undefined);
    await shareButton.click({ timeout: 3_000 });
    await page.waitForTimeout(900);

    const clickedCopyLink = await clickFirstAvailable([
      page.getByRole("button", { name: /^copy link$/i }),
      page.getByRole("menuitem", { name: /^copy link$/i }),
      page.locator('[role="dialog"] [role="button"], [role="dialog"] [role="menuitem"]').filter({ hasText: /copy link/i }),
      page.locator('[role="menu"] [role="button"], [role="menu"] [role="menuitem"]').filter({ hasText: /copy link/i }),
      page.locator('div[role="button"], span[role="button"], [role="menuitem"]').filter({ hasText: /copy link/i }),
    ], 4_000);
    if (!clickedCopyLink) return "";

    return await copiedPostUrlAfterClick(page, previousClipboard, groupUrl, fallbackHash);
  } catch (error) {
    log("Failed to resolve Facebook post permalink from share dialog", { error: errorMessage(error) });
    return "";
  } finally {
    await page.keyboard.press("Escape").catch(() => undefined);
  }
}

async function resolvePostPermalinkFromActionsMenu(page, root, groupUrl, fallbackHash) {
  const menuButton = root
    .locator(
      [
        '[role="button"][aria-haspopup="menu"][aria-label^="Actions for this post"]',
        '[role="button"][aria-haspopup="menu"][aria-label*="Actions for this post"]',
        '[role="button"][aria-label^="Actions for this post"]',
        '[role="button"][aria-label*="Actions for this post"]',
      ].join(", "),
    )
    .first();
  if (!(await menuButton.count().catch(() => 0))) return "";

  const previousClipboard = await readClipboardText(page);

  try {
    await page.keyboard.press("Escape").catch(() => undefined);
    await menuButton.click({ timeout: 2_500 });
    await page.waitForTimeout(400);

    const clickedCopyLink = await clickFirstAvailable([
      page.getByRole("menuitem", { name: /^copy link$/i }),
      page.getByRole("button", { name: /^copy link$/i }),
      page.locator('[role="menu"] [role="menuitem"], [role="menu"] [role="button"]').filter({ hasText: /copy link/i }),
      page.locator('[role="dialog"] [role="button"], [role="dialog"] [role="menuitem"]').filter({ hasText: /copy link/i }),
    ], 3_000);
    if (!clickedCopyLink) return "";

    return await copiedPostUrlAfterClick(page, previousClipboard, groupUrl, fallbackHash);
  } catch (error) {
    log("Failed to resolve Facebook post permalink from actions menu", { error: errorMessage(error) });
    return "";
  } finally {
    await page.keyboard.press("Escape").catch(() => undefined);
  }
}

async function resolvePostPermalinkFromControls(page, captureId, groupUrl, fallbackHash) {
  if (!captureId) return "";
  const root = page.locator(`[data-outreach-capture-id="${captureId}"]`).first();
  if (!(await root.count().catch(() => 0))) return "";

  const shareUrl = await resolvePostPermalinkFromShareDialog(page, root, groupUrl, fallbackHash);
  if (shareUrl) return { url: shareUrl, method: "share" };

  const actionsUrl = await resolvePostPermalinkFromActionsMenu(page, root, groupUrl, fallbackHash);
  if (actionsUrl) return { url: actionsUrl, method: "actions" };

  return { url: "", method: "" };
}

async function collectPostComments(page, post, target, groupUrl, maxComments) {
  if (!post?.url || isFacebookReelUrl(post.url) || !/facebook\.com\/groups\/[^/]+\/(?:posts|permalink)\//i.test(post.url) || maxComments <= 0) return [];
  const groupName = displayGroupName(target);
  log("Opening Facebook post comments", { url: post.url, maxComments });

  await page.goto(post.url, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await waitForVisiblePosts(page, 90_000);

  for (let attempt = 0; attempt < 3; attempt += 1) {
    await expandVisiblePosts(page);
    await expandVisibleComments(page);
    await page.waitForTimeout(700);
  }

  const rawEntries = await page.evaluate((selector) => {
    const urlTextPattern = /(?:https?:\/\/|www\.)\S+|\b[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/\S*)?/i;
    const isExternalContentLink = (href) => {
      try {
        const parsed = new URL(href);
        const host = parsed.hostname.toLowerCase();
        if (!/^https?:$/i.test(parsed.protocol)) return false;
        if ((host === "l.facebook.com" || host === "lm.facebook.com") && parsed.searchParams.get("u")) return true;
        if (host.includes("facebook.com") || host.includes("fbcdn.net")) return false;
        return true;
      } catch {
        return false;
      }
    };
    const hasAttachedMedia = (article) => Array.from(article.querySelectorAll("img, video")).some((media) => {
      const rect = media.getBoundingClientRect();
      return rect.width >= 120 && rect.height >= 120;
    });
    const articles = Array.from(document.querySelectorAll(selector));
    return articles.slice(1).map((article) => {
      const text = article.innerText || "";
      const links = Array.from(article.querySelectorAll("a[href]")).map((link) => link.href);
      const hasUrl = urlTextPattern.test(text) || links.some(isExternalContentLink);
      const hasMedia = hasAttachedMedia(article);
      const permalink =
        links.find((href) => /comment_id=|reply_comment_id=|comment_tracking=|#comment/i.test(href)) ||
        links.find((href) => /facebook\.com\/groups\/[^/]+\/(?:posts|permalink)\//i.test(href)) ||
        "";
      const authorElement =
        article.querySelector("strong a[role='link'], a[href*='/user/'] span, a[href*='profile.php'] span, span[dir='auto'] strong");
      const timeElement =
        article.querySelector("abbr[title], a[aria-label*='h'], a[aria-label*='day'], a[href*='comment_id'] span");
      return {
        text,
        href: permalink,
        hasUrl,
        hasMedia,
        author: authorElement?.textContent || "",
        age: timeElement?.getAttribute("title") || timeElement?.getAttribute("aria-label") || timeElement?.textContent || "",
      };
    });
  }, ARTICLE_SELECTOR);

  const comments = [];
  const seen = new Set();
  for (const entry of rawEntries) {
    const content = cleanCapturedText(entry.text);
    if (
      entry.hasUrl ||
      entry.hasMedia ||
      !isUsefulCommentContent(content) ||
      content === post.content ||
      post.content.includes(content) ||
      content.includes(post.content)
    ) continue;
    const fallbackHash = hashText(`${post.url}\n${content}`);
    const url = normalizeCommentUrl(entry.href, post.url, fallbackHash);
    const key = url || fallbackHash;
    if (seen.has(key)) continue;
    seen.add(key);
    comments.push({
      title: `Comment on ${titleFromContent(post.content, `${groupName} Facebook post`)}`,
      url,
      source: "Facebook Groups",
      community: groupName,
      contentKind: "comment",
      authorOptional: cleanLine(entry.author || "") || undefined,
      ageLabel: cleanLine(entry.age || "") || post.ageLabel || "captured",
      activityLabel: "captured comment",
      content,
    });
    if (comments.length >= maxComments) break;
  }

  return comments;
}

async function captureTarget(page, target, input, onPartial) {
  const groupUrl = normalizeGroupUrl(target);
  const maxPosts = Math.max(1, Number(input.maxPostsPerGroup || input.maxPosts || 12));
  const captureMode = input.captureMode === "posts_and_comments" ? "posts_and_comments" : "posts";
  const maxCommentsPerPost = captureMode === "posts_and_comments"
    ? Math.max(1, Number(input.maxCommentsPerPost || 5))
    : 0;
  const timeoutMs = Math.max(600_000, Number(input.timeoutMs || 600_000));
  if (!groupUrl) {
    return {
      results: [],
      debug: { skipped: "Target has no usable facebook.com/groups URL", target },
    };
  }
  const searchQuery = cleanLine(input.query || "");
  const captureUrl = facebookGroupSearchUrl(groupUrl, searchQuery);

  log("Opening Facebook group", { groupUrl, captureUrl, searchQuery, maxPosts, captureMode, maxCommentsPerPost });

  const results = [];
  const outputResults = [];
  const seen = new Set();
  const scrollAttempts = Math.max(10, Number(input.scrollAttempts || Math.ceil(maxPosts * 4)));
  let stagnantScrolls = 0;
  let attemptsRun = 0;
  let visiblePostCandidatesMax = 0;
  let lastPostFilterCounts = {};
  let lastCandidateTextLengths = [];
  let capturedCommentCount = 0;

  const batch = (extraDebug = {}) => ({
    results: outputResults.length ? outputResults : results,
    debug: {
      groupUrl,
      captureUrl,
      searchQuery,
      requested: maxPosts,
      captured: results.length,
      commentsCaptured: capturedCommentCount,
      captureMode,
      scrollAttempts,
      attemptsRun,
      stagnantScrolls,
      visiblePostCandidatesMax,
      lastPostFilterCounts,
      lastCandidateTextLengths,
      ...extraDebug,
    },
  });

  try {
    await waitForFacebookSurface(page, captureUrl, timeoutMs);

    for (let attempt = 0; attempt < scrollAttempts && results.length < maxPosts; attempt += 1) {
      attemptsRun = attempt + 1;
      await expandVisiblePosts(page);
      if (await returnToCaptureSurfaceIfMedia(page, captureUrl)) {
        stagnantScrolls += 1;
        continue;
      }
      await page.waitForTimeout(1000 + Math.floor(Math.random() * 500));
      const capture = await collectVisiblePosts(page, target, groupUrl);
      const entries = capture.entries;
      visiblePostCandidatesMax = Math.max(visiblePostCandidatesMax, capture.debug.candidateCount);
      lastPostFilterCounts = capture.debug.filtered;
      lastCandidateTextLengths = capture.debug.candidateTextLengths;
      let added = 0;
      for (const entry of entries) {
        const key = entry.url || hashText(entry.content);
        if (seen.has(key)) continue;
        seen.add(key);
        results.push(entry);
        added += 1;
        await onPartial?.(batch({ partial: true, partialReason: "capture in progress" }));
        if (results.length >= maxPosts) break;
      }
      stagnantScrolls = added ? 0 : stagnantScrolls + 1;
      if (results.length >= maxPosts) break;
      if (stagnantScrolls >= Math.max(7, maxPosts + 2) && results.length > 0) break;

      const beforeScrollFingerprints = await visibleStoryFingerprints(page);
      await scrollForMoreStories(page, beforeScrollFingerprints);
    }
  } catch (error) {
    const message = errorMessage(error);
    log("Facebook post capture stopped early; returning partial results if available.", {
      groupUrl,
      captured: results.length,
      error: message,
    });
    return batch({
      partial: Boolean(results.length),
      error: message,
    });
  }

  if (captureMode === "posts_and_comments") {
    for (const post of results) {
      outputResults.push(post);
      await onPartial?.(batch({ partial: true, partialReason: "capture in progress" }));
      const comments = await collectPostComments(page, post, target, groupUrl, maxCommentsPerPost).catch((error) => {
        log("Facebook comment capture failed for post", {
          url: post.url,
          error: errorMessage(error),
        });
        return [];
      });
      capturedCommentCount += comments.length;
      outputResults.push(...comments);
      await onPartial?.(batch({ partial: true, partialReason: "capture in progress" }));
    }
  } else {
    outputResults.push(...results);
  }

  return batch();
}

async function main() {
  const input = await readInput();
  const targets = Array.isArray(input.targets) ? input.targets : [];
  if (!targets.length) {
    process.stdout.write(JSON.stringify({
      results: [],
      debug: {
        profileDir: input.profileDir,
        targetCount: 0,
        batches: [],
      },
    }));
    return;
  }

  const { chromium } = await loadPlaywright();
  const context = await launchContext(chromium, input);
  await grantFacebookClipboardPermissions(context);
  const page = context.pages()[0] || await context.newPage();
  const batches = [];
  let closeError = "";

  try {
    for (const target of targets) {
      const batch = await captureTarget(page, target, input, async (partialBatch) => {
        await writePartialOutput(input, targets, [...batches, partialBatch], "capture in progress");
      });
      batches.push(batch);
      await writePartialOutput(input, targets, batches, "capture in progress");
      if (batch.debug?.error && /browser|context|page|target.*closed/i.test(batch.debug.error)) break;
    }
  } finally {
    await context.close().catch((error) => {
      closeError = errorMessage(error);
    });
  }

  const hasPartialBatch = batches.some((batch) => batch.debug?.partial || batch.debug?.error);
  process.stdout.write(JSON.stringify(outputFromBatches(input, targets, batches, {
    partial: hasPartialBatch || undefined,
    partialReason: hasPartialBatch ? "capture stopped early" : undefined,
    closeError: closeError || undefined,
  })));
}

main().catch((error) => {
  const message = error instanceof Error ? error.stack || error.message : String(error);
  process.stderr.write(`${message}\n`);
  process.exit(1);
});
