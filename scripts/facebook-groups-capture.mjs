#!/usr/bin/env node
import { createHash } from "node:crypto";
import { mkdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const ARTICLE_SELECTOR = 'div[role="article"]';
const FEED_SELECTOR = 'div[role="feed"], div[data-testid="post_scroller"], div[role="main"]';
const LOGIN_URL_PATTERN = /facebook\.com\/(?:login|checkpoint|recover|two_step_verification|confirmemail|privacy\/consent)/i;

function log(message, meta) {
  const suffix = meta ? ` ${JSON.stringify(meta)}` : "";
  process.stderr.write(`[facebook-capture] ${message}${suffix}\n`);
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

function normalizePostUrl(rawUrl, groupUrl, fallbackHash) {
  const fallback = `${groupUrl.replace(/\/$/, "")}#captured-${fallbackHash}`;
  if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) return fallback;
  try {
    const parsed = new URL(rawUrl);
    if (!parsed.hostname.toLowerCase().includes("facebook.com")) return fallback;

    const groupPost = parsed.pathname.match(/\/groups\/([^/]+)\/(?:posts|permalink)\/([^/?#]+)/i);
    if (groupPost) {
      return `https://www.facebook.com/groups/${groupPost[1]}/posts/${groupPost[2]}/`;
    }

    const group = parsed.pathname.match(/\/groups\/([^/]+)/i)?.[1] || groupSlugFromUrl(groupUrl);
    const storyId =
      parsed.searchParams.get("story_fbid") ||
      parsed.searchParams.get("multi_permalinks") ||
      parsed.searchParams.get("fbid");
    if (group && storyId) return `https://www.facebook.com/groups/${group}/posts/${storyId}/`;
  } catch {
    return fallback;
  }
  return fallback;
}

function isFacebookLoginUrl(rawUrl) {
  return LOGIN_URL_PATTERN.test(rawUrl || "");
}

async function visibleArticleCount(page) {
  return page.locator(ARTICLE_SELECTOR).count().catch(() => 0);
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

    const articleCount = await visibleArticleCount(page);
    if (articleCount > 0) return;

    if (!postNoticeShown) {
      log("Waiting for visible Facebook group posts before capturing.");
      postNoticeShown = true;
    }
    await page.waitForSelector(ARTICLE_SELECTOR, { timeout: Math.min(remainingMs, 15_000) }).then(() => undefined).catch(() => undefined);
    if ((await visibleArticleCount(page)) > 0) return;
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

async function waitForFacebookSurface(page, groupUrl, timeoutMs) {
  await page.goto(groupUrl, { waitUntil: "domcontentloaded", timeout: Math.min(timeoutMs, 60_000) });
  await waitForVisiblePosts(page, timeoutMs);
}

async function expandVisiblePosts(page) {
  await page.evaluate(() => {
    const labels = [/see more/i, /show more/i];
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
  const rawEntries = await page.evaluate((selector) => {
    const articles = Array.from(document.querySelectorAll(selector));
    return articles.map((article) => {
      const text = article.innerText || "";
      const links = Array.from(article.querySelectorAll("a[href]")).map((link) => link.href);
      const permalink =
        links.find((href) => /facebook\.com\/groups\/[^/]+\/(?:posts|permalink)\//i.test(href)) ||
        links.find((href) => /story_fbid=|multi_permalinks=|\/posts\/|\/permalink\//i.test(href)) ||
        "";
      const authorElement =
        article.querySelector("h2 strong, h3 strong, strong a[role='link'], a[href*='/user/'] span, a[href*='profile.php'] span");
      const timeElement =
        article.querySelector("abbr[title], a[href*='/posts/'] span, a[href*='/permalink/'] span, a[aria-label*='h'], a[aria-label*='day']");
      const commentText = text.match(/(\d+\s+comments?)/i)?.[1] || "";
      return {
        text,
        href: permalink,
        author: authorElement?.textContent || "",
        age: timeElement?.getAttribute("title") || timeElement?.getAttribute("aria-label") || timeElement?.textContent || "",
        activity: commentText,
      };
    });
  }, ARTICLE_SELECTOR);

  return rawEntries
    .map((entry) => {
      const content = cleanCapturedText(entry.text);
      const fallbackHash = hashText(`${groupUrl}\n${content}`);
      const url = normalizePostUrl(entry.href, groupUrl, fallbackHash);
      return {
        title: titleFromContent(content, `${groupName} Facebook post`),
        url,
        source: "Facebook Groups",
        community: groupName,
        authorOptional: cleanLine(entry.author || "") || undefined,
        ageLabel: cleanLine(entry.age || "") || "captured",
        activityLabel: cleanLine(entry.activity || "") || "captured post",
        content,
      };
    })
    .filter((entry) => entry.content.length >= 40);
}

async function captureTarget(page, target, input) {
  const groupUrl = normalizeGroupUrl(target);
  const maxPosts = Math.max(1, Number(input.maxPostsPerGroup || input.maxPosts || 12));
  const timeoutMs = Math.max(600_000, Number(input.timeoutMs || 600_000));
  if (!groupUrl) {
    return {
      results: [],
      debug: { skipped: "Target has no usable facebook.com/groups URL", target },
    };
  }

  log("Opening Facebook group", { groupUrl, maxPosts });
  await waitForFacebookSurface(page, groupUrl, timeoutMs);

  const results = [];
  const seen = new Set();
  const scrollAttempts = Math.max(3, Number(input.scrollAttempts || Math.ceil(maxPosts * 1.8)));
  let stagnantScrolls = 0;

  for (let attempt = 0; attempt < scrollAttempts && results.length < maxPosts; attempt += 1) {
    await expandVisiblePosts(page);
    await page.waitForTimeout(500);
    const entries = await collectVisiblePosts(page, target, groupUrl);
    let added = 0;
    for (const entry of entries) {
      const key = entry.url || hashText(entry.content);
      if (seen.has(key)) continue;
      seen.add(key);
      results.push(entry);
      added += 1;
      if (results.length >= maxPosts) break;
    }
    stagnantScrolls = added ? 0 : stagnantScrolls + 1;
    if (stagnantScrolls >= 3 && results.length > 0) break;
    await page.mouse.wheel(0, 2600);
    await page.waitForTimeout(900 + Math.floor(Math.random() * 600));
  }

  return {
    results,
    debug: {
      groupUrl,
      requested: maxPosts,
      captured: results.length,
      scrollAttempts,
    },
  };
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
  const page = context.pages()[0] || await context.newPage();
  const batches = [];

  try {
    for (const target of targets) {
      batches.push(await captureTarget(page, target, input));
    }
  } finally {
    await context.close();
  }

  const seen = new Set();
  const results = [];
  for (const item of batches.flatMap((batch) => batch.results)) {
    const key = item.url || hashText(item.content);
    if (seen.has(key)) continue;
    seen.add(key);
    results.push(item);
  }

  process.stdout.write(JSON.stringify({
    results,
    debug: {
      profileDir: input.profileDir,
      targetCount: targets.length,
      batches: batches.map((batch) => batch.debug),
    },
  }));
}

main().catch((error) => {
  const message = error instanceof Error ? error.stack || error.message : String(error);
  process.stderr.write(`${message}\n`);
  process.exit(1);
});
