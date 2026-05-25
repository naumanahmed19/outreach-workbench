import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readdirSync, statSync } from "node:fs";
import { readFile, rm } from "node:fs/promises";
import type { IncomingMessage } from "node:http";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";

const codexDefaultTimeoutMs = 180000;
const codexMinimumTimeoutMs = 120000;
const opencodeDefaultTimeoutMs = 180000;
const opencodeMinimumTimeoutMs = 120000;

interface CliResolution {
  executable: string;
  envVar: string;
  source: string;
  pathEntries: string[];
}

function homeDir() {
  return process.env.HOME || process.env.USERPROFILE || "";
}

function pathEntries() {
  return (process.env.PATH || "").split(delimiter).filter(Boolean);
}

function executableNames(commandName: string) {
  if (process.platform === "win32" && !/\.(?:exe|cmd|bat)$/i.test(commandName)) {
    return [`${commandName}.exe`, `${commandName}.cmd`, `${commandName}.bat`, commandName];
  }
  return [commandName];
}

function commandCandidates(dir: string, commandName: string) {
  return executableNames(commandName).map((name) => join(dir, name));
}

function hasFile(path: string) {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
}

function firstExisting(paths: string[]) {
  return paths.find(hasFile);
}

function sortedChildDirs(base: string) {
  try {
    return readdirSync(base, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => join(base, entry.name))
      .sort((left, right) => {
        const leftModified = statSync(left).mtimeMs;
        const rightModified = statSync(right).mtimeMs;
        return rightModified - leftModified || right.localeCompare(left);
      });
  } catch {
    return [];
  }
}

function nvmBinDirs(home: string) {
  if (!home) return [];
  return sortedChildDirs(join(home, ".nvm", "versions", "node")).map((versionDir) => join(versionDir, "bin"));
}

function fnmBinDirs(home: string) {
  if (!home) return [];
  return sortedChildDirs(join(home, ".fnm", "node-versions")).map((versionDir) => join(versionDir, "installation", "bin"));
}

function commonToolDirs() {
  const home = homeDir();
  return uniquePaths([
    home && join(home, ".opencode", "bin"),
    home && join(home, ".bun", "bin"),
    home && join(home, ".local", "bin"),
    home && join(home, ".volta", "bin"),
    home && join(home, ".asdf", "shims"),
    ...nvmBinDirs(home),
    ...fnmBinDirs(home),
    "/opt/homebrew/bin",
    "/usr/local/bin",
    "/usr/bin",
    "/bin",
    "/usr/sbin",
    "/sbin",
  ].filter(Boolean) as string[]);
}

function findOnPath(commandName: string) {
  return firstExisting(pathEntries().flatMap((entry) => commandCandidates(entry, commandName)));
}

function findWithShell(commandName: string) {
  if (process.platform === "win32") return undefined;
  const shell = process.env.SHELL?.trim() || (existsSync("/bin/zsh") ? "/bin/zsh" : "/bin/sh");
  const output = spawnSync(shell, ["-lc", `command -v ${commandName}`], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  });
  if (output.status !== 0) return undefined;
  return output.stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line && hasFile(line));
}

function findWithWhere(commandName: string) {
  if (process.platform !== "win32") return undefined;
  const output = spawnSync("where.exe", [commandName], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  });
  if (output.status !== 0) return undefined;
  return output.stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line && hasFile(line));
}

function knownInstallCandidates(commandName: string) {
  const home = homeDir();
  const candidates: string[] = [];

  if (home) {
    if (commandName === "codex") {
      for (const dir of nvmBinDirs(home)) candidates.push(...commandCandidates(dir, commandName));
      for (const dir of fnmBinDirs(home)) candidates.push(...commandCandidates(dir, commandName));
      candidates.push(...commandCandidates(join(home, ".volta", "bin"), commandName));
      candidates.push(...commandCandidates(join(home, ".asdf", "shims"), commandName));
      candidates.push(...commandCandidates(join(home, ".bun", "bin"), commandName));
      candidates.push(...commandCandidates(join(home, ".local", "bin"), commandName));
    }

    if (commandName === "opencode") {
      candidates.push(...commandCandidates(join(home, ".opencode", "bin"), commandName));
      candidates.push(...commandCandidates(join(home, ".bun", "bin"), commandName));
      candidates.push(...commandCandidates(join(home, ".local", "bin"), commandName));
      candidates.push(...commandCandidates(join(home, ".volta", "bin"), commandName));
      candidates.push(...commandCandidates(join(home, ".asdf", "shims"), commandName));
    }

    if (process.platform === "win32") {
      if (commandName === "codex" && process.env.LOCALAPPDATA) {
        candidates.push(...commandCandidates(join(process.env.LOCALAPPDATA, "OpenAI", "Codex", "bin"), commandName));
      }
      candidates.push(...commandCandidates(join(home, "AppData", "Roaming", "npm"), commandName));
    }
  }

  if (process.platform === "win32" && process.env.APPDATA) {
    candidates.push(...commandCandidates(join(process.env.APPDATA, "npm"), commandName));
  }

  candidates.push(...commandCandidates("/opt/homebrew/bin", commandName));
  candidates.push(...commandCandidates("/usr/local/bin", commandName));
  return candidates;
}

function uniquePaths(paths: string[]) {
  const seen = new Set<string>();
  return paths.filter((path) => {
    if (!path || seen.has(path)) return false;
    seen.add(path);
    return true;
  });
}

function resolveCli(commandName: string, envVar: string): CliResolution {
  const pathEntriesToPrepend = commonToolDirs();
  const override = process.env[envVar]?.trim();
  if (override) {
    pathEntriesToPrepend.unshift(dirname(override));
    return {
      executable: override,
      envVar,
      source: envVar,
      pathEntries: uniquePaths(pathEntriesToPrepend),
    };
  }

  const pathMatch = findOnPath(commandName);
  const whereMatch = pathMatch ? undefined : findWithWhere(commandName);
  const shellMatch = pathMatch || whereMatch ? undefined : findWithShell(commandName);
  const knownMatch = pathMatch || whereMatch || shellMatch ? undefined : firstExisting(knownInstallCandidates(commandName));
  const resolved = pathMatch
    ? { executable: pathMatch, source: "PATH" }
    : whereMatch
      ? { executable: whereMatch, source: "where.exe" }
      : shellMatch
        ? { executable: shellMatch, source: "login shell" }
        : knownMatch
          ? { executable: knownMatch, source: "known install paths" }
          : undefined;

  if (resolved) {
    pathEntriesToPrepend.unshift(dirname(resolved.executable));
    return {
      executable: resolved.executable,
      envVar,
      source: resolved.source,
      pathEntries: uniquePaths(pathEntriesToPrepend),
    };
  }

  return {
    executable: commandName,
    envVar,
    source: "unresolved command name",
    pathEntries: uniquePaths(pathEntriesToPrepend),
  };
}

function cliSpawnEnv(resolution: CliResolution) {
  return {
    ...process.env,
    PATH: cliChildPath(resolution),
  };
}

function cliChildPath(resolution: CliResolution) {
  return uniquePaths([...resolution.pathEntries, ...pathEntries()]).join(delimiter);
}

function cliStartError(toolName: string, resolution: CliResolution, error: Error) {
  return new Error(
    `Unable to start ${toolName} CLI using \`${resolution.executable}\` resolved from ${resolution.source}. ` +
      `Set ${resolution.envVar} to the full executable path if auto-discovery misses your install. ` +
      `Inherited PATH was: ${process.env.PATH || "(PATH is unset)"}. ` +
      `Child PATH was: ${cliChildPath(resolution) || "(PATH is unset)"}. ${error.message}`,
  );
}

function codexExecutable() {
  return resolveCli("codex", "CODEX_EXECUTABLE");
}

function opencodeExecutable() {
  return resolveCli("opencode", "OPENCODE_EXECUTABLE");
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
    const resolution = opencodeExecutable();
    const child = spawn(resolution.executable, ["models"], {
      env: cliSpawnEnv(resolution),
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
      reject(cliStartError("OpenCode", resolution, error));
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

    const resolution = opencodeExecutable();
    const child = spawn(resolution.executable, args, {
      env: cliSpawnEnv(resolution),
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
      reject(cliStartError("OpenCode", resolution, error));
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

    const resolution = codexExecutable();
    const child = spawn(resolution.executable, args, {
      env: cliSpawnEnv(resolution),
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
      reject(cliStartError("Codex", resolution, error));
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
