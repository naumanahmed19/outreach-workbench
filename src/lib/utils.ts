import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function createId(prefix: string) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function nowIso() {
  return new Date().toISOString();
}

export function compactText(value: string, max = 180) {
  const normalized = value.replace(/\s+/g, " ").trim();
  return normalized.length > max ? `${normalized.slice(0, max - 3)}...` : normalized;
}

export function uniqueStrings(values: string[]) {
  return Array.from(new Set(values.map((value) => value.trim()).filter(Boolean)));
}

export function parseLines(value: string) {
  return uniqueStrings(
    value
      .split(/\n|,/)
      .map((item) => item.trim())
      .filter(Boolean),
  );
}

export function formatLines(values: string[]) {
  return values.join("\n");
}

export function scoreLabel(score: number) {
  if (score >= 82) return "Excellent";
  if (score >= 68) return "Strong";
  if (score >= 52) return "Possible";
  return "Weak";
}

export function riskTone(label: string) {
  if (label === "high") return "destructive";
  if (label === "medium") return "warning";
  return "success";
}
