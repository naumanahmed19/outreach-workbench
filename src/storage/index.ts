import type { StorageProvider } from "../providers/interfaces";
import { TauriStorageProvider } from "./tauriStorageProvider";
import { WebStorageProvider } from "./webStorageProvider";

export function createStorageProvider(): StorageProvider {
  if (window.__TAURI_INTERNALS__) return new TauriStorageProvider();
  return new WebStorageProvider();
}
