export function normalizeOpenAiCompatibleBaseUrl(baseUrl: string | undefined, fallback: string) {
  const fallbackUrl = fallback.trim().replace(/\/+$/, "");
  const rawUrl = (baseUrl || "").trim().replace(/\/+$/, "") || fallbackUrl;

  try {
    const parsed = new URL(rawUrl);
    const pathname = parsed.pathname.replace(/\/+$/, "");

    if (/\/api\/v\d+$/i.test(pathname)) {
      parsed.pathname = pathname.replace(/\/api\/v\d+$/i, "/v1");
      return parsed.toString().replace(/\/+$/, "");
    }

    if (/\/v\d+$/i.test(pathname)) return parsed.toString().replace(/\/+$/, "");

    parsed.pathname = `${pathname === "/" ? "" : pathname}/v1`;
    return parsed.toString().replace(/\/+$/, "");
  } catch {
    if (/\/api\/v\d+$/i.test(rawUrl)) return rawUrl.replace(/\/api\/v\d+$/i, "/v1");
    if (/\/v\d+$/i.test(rawUrl)) return rawUrl;
    return `${rawUrl}/v1`;
  }
}

export function nativeLmStudioApiBaseUrl(baseUrl: string | undefined, fallback: string, version: "v0" | "v1") {
  const compatibleBaseUrl = normalizeOpenAiCompatibleBaseUrl(baseUrl, fallback);

  try {
    const parsed = new URL(compatibleBaseUrl);
    return `${parsed.origin}/api/${version}`;
  } catch {
    return compatibleBaseUrl.replace(/\/v\d+$/i, `/api/${version}`);
  }
}
