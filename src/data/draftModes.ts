import type { DraftMode } from "../types";

export const draftModeOptions: Array<{ mode: DraftMode; label: string; instruction?: string }> = [
  { mode: "helpful", label: "Helpful" },
  { mode: "softer", label: "Softer", instruction: "Rewrite softer and less promotional" },
  { mode: "no_link", label: "No link", instruction: "Create a no-link version" },
  { mode: "short", label: "Short", instruction: "Make this shorter and more direct" },
  { mode: "expert", label: "Expert", instruction: "Make this more specific and expert, without sounding promotional" },
];

export function draftModeLabel(mode: DraftMode) {
  return draftModeOptions.find((option) => option.mode === mode)?.label || mode;
}

export function draftModeInstruction(mode: DraftMode) {
  return draftModeOptions.find((option) => option.mode === mode)?.instruction;
}
