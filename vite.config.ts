import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile, rm } from "node:fs/promises";
import type { IncomingMessage } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";

const codexDefaultTimeoutMs = 180000;
const codexMinimumTimeoutMs = 120000;
const opencodeDefaultTimeoutMs = 180000;
const opencodeMinimumTimeoutMs = 120000;

function codexExecutable() {
  if (process.env.CODEX_EXECUTABLE?.trim()) return process.env.CODEX_EXECUTABLE.trim();
  if (process.env.USERPROFILE) {
    const candidate = join(process.env.USERPROFILE, "AppData", "Local", "OpenAI", "Codex", "bin", "codex.exe");
    if (existsSync(candidate)) return candidate;
  }
  return "codex";
}

function opencodeExecutable() {
  if (process.env.OPENCODE_EXECUTABLE?.trim()) return process.env.OPENCODE_EXECUTABLE.trim();
  if (process.env.USERPROFILE) {
    const candidate = join(process.env.USERPROFILE, ".bun", "bin", "opencode.exe");
    if (existsSync(candidate)) return candidate;
  }
  return "opencode";
}

function nodeExecutable() {
  return process.env.OUTREACH_NODE_EXECUTABLE?.trim() || "node";
}

function stripAnsi(text: string) {
  return text.replace(/\u001b\[[0-9;?]*[ -/]*[@-~]/g, "");
}

async function readPartialFacebookCapture(partialOutputPath: string, reason: string) {
  try {
    const raw = await readFile(partialOutputPath, "utf8");
    const parsed = JSON.parse(raw || "{}") as Record<string, unknown>;
    const results = Array.isArray(parsed.results) ? parsed.results : [];
    if (!results.length) return undefined;
    const debug = parsed.debug && typeof parsed.debug === "object" ? parsed.debug as Record<string, unknown> : {};
    return {
      ...parsed,
      debug: {
        ...debug,
        partial: true,
        partialReason: reason,
      },
    };
  } catch {
    return undefined;
  }
}

function parseOpenCodeModels(text: string) {
  const models = new Set<string>();
  for (const line of stripAnsi(text).split(/\r?\n/)) {
    for (const rawToken of line.split(/\s+/)) {
      const token = rawToken.replace(/^[,;:"'`]+|[,;:"'`]+$/g, "").trim();
      if (
        token.includes("/") &&
        !token.includes("://") &&
        /^[A-Za-z0-9][A-Za-z0-9/._:@-]*$/.test(token)
      ) {
        models.add(token);
      }
    }
  }
  return Array.from(models).sort();
}

function runOpenCodeModels() {
  return new Promise<string[]>((resolve, reject) => {
    const child = spawn(opencodeExecutable(), ["models"], {
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";

    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString();
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });
    child.on("error", (error) => {
      reject(error);
    });
    child.on("close", (code) => {
      if (code !== 0) {
        reject(new Error(stripAnsi(stderr || stdout).trim() || `opencode models exited with ${code}`));
        return;
      }
      const models = parseOpenCodeModels(stdout);
      if (!models.length) {
        reject(new Error("OpenCode returned no visible models."));
        return;
      }
      resolve(models);
    });
  });
}

function runOpenCodePrompt({
  prompt,
  model,
  timeoutMs,
}: {
  prompt: string;
  model?: string | null;
  timeoutMs?: number;
}) {
  return new Promise<string>((resolve, reject) => {
    if (!prompt.trim()) {
      reject(new Error("Prompt is empty"));
      return;
    }

    const args = ["run", "--format", "default"];
    if (model?.trim()) args.push("--model", model.trim());
    args.push(prompt);

    const child = spawn(opencodeExecutable(), args, {
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    const effectiveTimeoutMs = Math.max(timeoutMs || opencodeDefaultTimeoutMs, opencodeMinimumTimeoutMs);
    const timeout = setTimeout(() => {
      child.kill();
      reject(new Error(`OpenCode CLI timed out after ${effectiveTimeoutMs} ms`));
    }, effectiveTimeoutMs);

    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString();
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });
    child.on("error", (error) => {
      clearTimeout(timeout);
      reject(error);
    });
    child.on("close", (code) => {
      clearTimeout(timeout);
      if (code !== 0) {
        reject(new Error(stripAnsi(stderr || stdout).trim() || `opencode run exited with ${code}`));
        return;
      }
      const output = stripAnsi(stdout).trim();
      if (!output) {
        reject(new Error("OpenCode returned an empty response."));
        return;
      }
      resolve(output);
    });
  });
}

function runCodexPrompt({
  prompt,
  model,
  timeoutMs,
}: {
  prompt: string;
  model?: string | null;
  timeoutMs?: number;
}) {
  return new Promise<string>((resolve, reject) => {
    if (!prompt.trim()) {
      reject(new Error("Prompt is empty"));
      return;
    }

    const stamp = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const outputPath = join(tmpdir(), `outreach-workbench-codex-${stamp}.txt`);
    const args = [
      "exec",
      "--skip-git-repo-check",
      "--sandbox",
      "read-only",
      "--color",
      "never",
      "--output-last-message",
      outputPath,
    ];
    if (model?.trim()) args.push("--model", model.trim());
    args.push(prompt);

    const child = spawn(codexExecutable(), args, {
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    const effectiveTimeoutMs = Math.max(timeoutMs || codexDefaultTimeoutMs, codexMinimumTimeoutMs);
    const timeout = setTimeout(() => {
      child.kill();
      void rm(outputPath, { force: true });
      reject(new Error(`Codex CLI timed out after ${effectiveTimeoutMs} ms`));
    }, effectiveTimeoutMs);

    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString();
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });
    child.on("error", (error) => {
      clearTimeout(timeout);
      void rm(outputPath, { force: true });
      reject(error);
    });
    child.on("close", async (code) => {
      clearTimeout(timeout);
      try {
        if (code !== 0) {
          reject(new Error(stripAnsi(stderr || stdout).trim() || `codex exec exited with ${code}`));
          return;
        }
        const finalMessage = await readFile(outputPath, "utf8").catch(() => stdout);
        const output = stripAnsi(finalMessage).trim();
        if (!output) {
          reject(new Error("Codex CLI returned an empty response."));
          return;
        }
        resolve(output);
      } finally {
        void rm(outputPath, { force: true });
      }
    });
  });
}

function runFacebookCapture(input: Record<string, unknown>) {
  return new Promise<Record<string, unknown>>((resolve, reject) => {
    const scriptPath = join(process.cwd(), "scripts", "facebook-groups-capture.mjs");
    const partialOutputPath = join(
      tmpdir(),
      `outreach-facebook-capture-partial-${Date.now()}-${Math.random().toString(36).slice(2)}.json`,
    );
    const captureInput = { ...input, partialOutputPath };
    const child = spawn(nodeExecutable(), [scriptPath], {
      windowsHide: true,
      stdio: ["pipe", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    let settled = false;
    const timeoutMs = Math.max(
      typeof captureInput.timeoutMs === "number" ? captureInput.timeoutMs : 600000,
      600000,
    );
    const timeout = setTimeout(() => {
      timedOut = true;
      child.kill();
    }, timeoutMs);

    const finish = async (fn: () => void) => {
      if (settled) return;
      settled = true;
      try {
        fn();
      } finally {
        void rm(partialOutputPath, { force: true });
      }
    };

    const failOrResolvePartial = async (message: string) => {
      const partial = await readPartialFacebookCapture(partialOutputPath, message);
      await finish(() => {
        if (partial) {
          resolve(partial);
        } else {
          reject(new Error(message));
        }
      });
    };

    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString();
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });
    child.on("error", (error) => {
      clearTimeout(timeout);
      void failOrResolvePartial(error.message);
    });
    child.on("close", (code) => {
      clearTimeout(timeout);
      const failureMessage = timedOut
        ? `Facebook capture timed out after ${timeoutMs} ms`
        : stripAnsi(stderr || stdout).trim() || `Facebook capture exited with ${code}`;
      if (code !== 0) {
        void failOrResolvePartial(failureMessage);
        return;
      }
      try {
        const parsed = JSON.parse(stdout || "{}") as Record<string, unknown>;
        void finish(() => resolve(parsed));
      } catch (error) {
        void failOrResolvePartial(error instanceof Error ? error.message : String(error));
      }
    });

    child.stdin.end(JSON.stringify(captureInput));
  });
}

function readJsonBody(request: IncomingMessage) {
  return new Promise<Record<string, unknown>>((resolve, reject) => {
    let body = "";
    request.on("data", (chunk) => {
      body += chunk.toString();
    });
    request.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (error) {
        reject(error);
      }
    });
    request.on("error", reject);
  });
}

function proxyRequestHeaders(target: string): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: "application/json,text/plain,text/html,application/xhtml+xml,image/avif,image/webp,image/png,image/*,*/*",
    "Accept-Language": "en-US,en;q=0.9",
    "Cache-Control": "no-cache",
    Pragma: "no-cache",
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36",
  };

  try {
    const host = new URL(target).hostname.toLowerCase();
    if (host === "reddit.com" || host.endsWith(".reddit.com")) {
      headers.Referer = "https://www.reddit.com/";
    }
  } catch {
    // The caller already validates the URL; keep the proxy fallback simple.
  }

  return headers;
}

function localJsonProxy() {
  return {
    name: "outreach-local-json-proxy",
    configureServer(server) {
      server.middlewares.use("/__outreach_codex_prompt", async (request, response) => {
        try {
          const body = await readJsonBody(request);
          const output = await runCodexPrompt({
            prompt: String(body.prompt || ""),
            model: typeof body.model === "string" ? body.model : null,
            timeoutMs: typeof body.timeoutMs === "number" ? body.timeoutMs : undefined,
          });
          response.setHeader("content-type", "application/json");
          response.end(JSON.stringify({ output }));
        } catch (error) {
          const message = error instanceof Error ? error.message : "Could not run Codex";
          response.statusCode = /timed out/i.test(message) ? 504 : 500;
          response.setHeader("content-type", "application/json");
          response.end(
            JSON.stringify({
              error: message,
            }),
          );
        }
      });

      server.middlewares.use("/__outreach_opencode_prompt", async (request, response) => {
        try {
          const body = await readJsonBody(request);
          const output = await runOpenCodePrompt({
            prompt: String(body.prompt || ""),
            model: typeof body.model === "string" ? body.model : null,
            timeoutMs: typeof body.timeoutMs === "number" ? body.timeoutMs : undefined,
          });
          response.setHeader("content-type", "application/json");
          response.end(JSON.stringify({ output }));
        } catch (error) {
          const message = error instanceof Error ? error.message : "Could not run OpenCode";
          response.statusCode = /timed out/i.test(message) ? 504 : 500;
          response.setHeader("content-type", "application/json");
          response.end(
            JSON.stringify({
              error: message,
            }),
          );
        }
      });

      server.middlewares.use("/__outreach_opencode_models", async (_request, response) => {
        try {
          const models = await runOpenCodeModels();
          response.setHeader("content-type", "application/json");
          response.end(JSON.stringify({ models }));
        } catch (error) {
          response.statusCode = 500;
          response.setHeader("content-type", "application/json");
          response.end(
            JSON.stringify({
              error: error instanceof Error ? error.message : "Could not inspect OpenCode models",
            }),
          );
        }
      });

      server.middlewares.use("/__outreach_facebook_capture", async (request, response) => {
        try {
          const body = await readJsonBody(request);
          const output = await runFacebookCapture(body);
          response.setHeader("content-type", "application/json");
          response.end(JSON.stringify(output));
        } catch (error) {
          response.statusCode = /timed out/i.test(error instanceof Error ? error.message : "") ? 504 : 500;
          response.setHeader("content-type", "application/json");
          response.end(
            JSON.stringify({
              error: error instanceof Error ? error.message : "Facebook capture failed",
            }),
          );
        }
      });

      server.middlewares.use("/__outreach_proxy", async (request, response) => {
        const requestUrl = new URL(request.url || "", "http://127.0.0.1/__outreach_proxy");
        const target = requestUrl.searchParams.get("url");

        if (!target || !/^https?:\/\//i.test(target)) {
          response.statusCode = 400;
          response.end(JSON.stringify({ error: "Missing or invalid proxy target URL" }));
          return;
        }

        try {
          const headers = proxyRequestHeaders(target);
          const authorization = request.headers.authorization;
          if (authorization) headers.Authorization = Array.isArray(authorization) ? authorization[0] : authorization;

          const upstream = await fetch(target, {
            headers,
          });
          const body = Buffer.from(await upstream.arrayBuffer());
          response.statusCode = upstream.status;
          response.setHeader("content-type", upstream.headers.get("content-type") || "application/json");
          response.end(body);
        } catch (error) {
          response.statusCode = 502;
          response.end(
            JSON.stringify({
              error: error instanceof Error ? error.message : "Proxy request failed",
            }),
          );
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), localJsonProxy()],
  clearScreen: false,
  resolve: {
    alias: {
      "@": join(process.cwd(), "src"),
    },
  },
  server: {
    host: "127.0.0.1",
    port: 1420,
    strictPort: false,
  },
  envPrefix: ["VITE_", "TAURI_"],
});
