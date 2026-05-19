import { debugLog } from "../lib/debug";

type HttpMethod = "GET" | "POST";

export interface JsonRequestOptions {
  method?: HttpMethod;
  headers?: Record<string, string>;
  body?: unknown;
  timeoutMs?: number;
  useDevProxy?: boolean;
}

async function invokeHttpJson<T>(url: string, options: JsonRequestOptions): Promise<T> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<T>("http_json_request", {
    method: options.method || "GET",
    url,
    headers: options.headers || {},
    body: options.body ?? null,
    timeoutMs: options.timeoutMs || 30000,
  });
}

export async function requestJson<T>(url: string, options: JsonRequestOptions = {}): Promise<T> {
  const usingDevProxy = options.useDevProxy && import.meta.env.DEV && /^https?:\/\//i.test(url);
  const requestUrl = usingDevProxy ? `/__outreach_proxy?url=${encodeURIComponent(url)}` : url;
  debugLog("HTTP request route", {
    url,
    via: usingDevProxy ? "vite-dev-proxy" : typeof window !== "undefined" && window.__TAURI_INTERNALS__ ? "tauri" : "browser-fetch",
  });

  if (!usingDevProxy && typeof window !== "undefined" && window.__TAURI_INTERNALS__) {
    return invokeHttpJson<T>(url, options);
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs || 30000);
  try {
    const response = await fetch(requestUrl, {
      method: options.method || "GET",
      headers: usingDevProxy ? undefined : options.headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: controller.signal,
    });
    if (!response.ok) {
      const text = await response.text().catch(() => "");
      throw new Error(`${response.status} ${response.statusText}${text ? `: ${text.slice(0, 240)}` : ""}`);
    }
    return (await response.json()) as T;
  } finally {
    clearTimeout(timeout);
  }
}
