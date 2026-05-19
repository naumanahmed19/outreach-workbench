import type { BrowserProvider } from "./interfaces";

async function invokeIfAvailable(command: string, args: Record<string, unknown>) {
  if (!window.__TAURI_INTERNALS__) return false;
  const { invoke } = await import("@tauri-apps/api/core");
  await invoke(command, args);
  return true;
}

export class DesktopBrowserProvider implements BrowserProvider {
  async openUrl(url: string): Promise<void> {
    const handled = await invokeIfAvailable("open_url", { url });
    if (!handled) {
      window.open(url, "_blank", "noopener,noreferrer");
    }
  }

  async copyDraftToClipboard(text: string): Promise<void> {
    const handled = await invokeIfAvailable("copy_to_clipboard", { text });
    if (!handled) {
      await navigator.clipboard.writeText(text);
    }
  }
}
