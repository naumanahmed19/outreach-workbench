export function debugLog(label: string, data?: unknown) {
  console.log(`[Outreach Workbench] ${label}`, data ?? "");
}

export function debugWarn(label: string, data?: unknown) {
  console.warn(`[Outreach Workbench] ${label}`, data ?? "");
}
