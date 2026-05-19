import type { Campaign } from "../types";

const faviconSize = 128;

function firstUsableUrl(values: Array<string | undefined>) {
  return values.find((value) => Boolean(normalizeWebsiteUrl(value || "")));
}

function bytesToBase64(bytes: number[]) {
  let output = "";
  const chunkSize = 0x8000;
  for (let index = 0; index < bytes.length; index += chunkSize) {
    const chunk = bytes.slice(index, index + chunkSize);
    output += String.fromCharCode(...chunk);
  }
  return btoa(output);
}

function blobToDataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(reader.error || new Error("Could not read image"));
    reader.readAsDataURL(blob);
  });
}

export function normalizeWebsiteUrl(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return "";
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (!parsed.hostname || !parsed.hostname.includes(".")) return "";
    parsed.hash = "";
    return parsed.toString();
  } catch {
    return "";
  }
}

export function inferCampaignWebsiteUrl(campaign: Pick<Campaign, "websiteUrl" | "allowedLinks">) {
  const explicit = normalizeWebsiteUrl(campaign.websiteUrl || "");
  if (explicit) return explicit;
  return normalizeWebsiteUrl(firstUsableUrl(campaign.allowedLinks || []) || "");
}

export function faviconPngUrl(websiteUrl: string) {
  const normalized = normalizeWebsiteUrl(websiteUrl);
  if (!normalized) return "";
  return `https://www.google.com/s2/favicons?domain_url=${encodeURIComponent(normalized)}&sz=${faviconSize}`;
}

export function campaignIconDisplayUrl(campaign: Pick<Campaign, "iconUrl" | "websiteUrl" | "allowedLinks">) {
  if (campaign.iconUrl) return campaign.iconUrl;
  const websiteUrl = inferCampaignWebsiteUrl(campaign);
  return websiteUrl ? faviconPngUrl(websiteUrl) : "";
}

export async function readIconFileAsDataUrl(file: File) {
  if (!file.type.startsWith("image/") && !/\.ico$/i.test(file.name)) {
    throw new Error("Choose an image file for the campaign icon.");
  }
  return blobToDataUrl(file);
}

export async function fetchFaviconPngDataUrl(websiteUrl: string) {
  const faviconUrl = faviconPngUrl(websiteUrl);
  if (!faviconUrl) {
    throw new Error("Enter a valid website URL first.");
  }

  if (typeof window !== "undefined" && window.__TAURI_INTERNALS__) {
    const { invoke } = await import("@tauri-apps/api/core");
    const result = await invoke<{ contentType: string; bytes: number[] }>("http_binary_request", {
      method: "GET",
      url: faviconUrl,
      headers: {
        Accept: "image/png,image/*,*/*",
      },
      timeoutMs: 12000,
    });
    const contentType = result.contentType?.split(";")[0] || "image/png";
    if (!contentType.startsWith("image/")) {
      throw new Error("The favicon request did not return an image.");
    }
    return `data:${contentType};base64,${bytesToBase64(result.bytes)}`;
  }

  const requestUrl = import.meta.env.DEV ? `/__outreach_proxy?url=${encodeURIComponent(faviconUrl)}` : faviconUrl;
  const response = await fetch(requestUrl, {
    headers: {
      Accept: "image/png,image/*,*/*",
    },
  });
  if (!response.ok) {
    throw new Error(`Could not fetch favicon (${response.status}).`);
  }
  const contentType = response.headers.get("content-type") || "image/png";
  if (!contentType.startsWith("image/")) {
    throw new Error("The favicon request did not return an image.");
  }
  return blobToDataUrl(await response.blob());
}
