import { DesktopBrowserProvider } from "../providers/browserProvider";

export const browserProvider = new DesktopBrowserProvider();

export async function copyTextWithFallback(text: string) {
  try {
    await browserProvider.copyDraftToClipboard(text);
    return;
  } catch {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "true");
    textarea.style.position = "fixed";
    textarea.style.left = "-9999px";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const copied = document.execCommand("copy");
    textarea.remove();
    if (!copied) throw new Error("Clipboard copy failed.");
  }
}
