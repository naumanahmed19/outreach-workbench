type StatusTone = "default" | "success" | "warning" | "destructive" | "muted";

export function statusTone(status: string): StatusTone {
  if (status === "approved" || status === "copied" || status === "opened" || status === "manual_posted") {
    return "success";
  }
  if (status === "skipped" || status === "archived") return "warning";
  return "muted";
}
