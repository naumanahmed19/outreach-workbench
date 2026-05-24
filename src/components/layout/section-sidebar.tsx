import type { LucideIcon } from "lucide-react";
import { ArrowLeft } from "lucide-react";
import type { CampaignAssistantTaskStatus } from "../../types";
import { cn } from "../../lib/utils";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "../ui/sidebar";
import { AssistantTaskIndicator } from "./assistant-task-indicator";

export interface SectionSidebarItem<Key extends string> {
  key: Key;
  label: string;
  icon: LucideIcon;
}

export function SectionSidebar<Key extends string>({
  title,
  description,
  backLabel = "Back to app",
  items,
  activeKey,
  onKeyChange,
  onBack,
  assistantTask,
  variant,
}: {
  title: string;
  description: string;
  backLabel?: string;
  items: Array<SectionSidebarItem<Key>>;
  activeKey: Key;
  onKeyChange: (key: Key) => void;
  onBack: () => void;
  assistantTask?: {
    title: string;
    detail: string;
    status: CampaignAssistantTaskStatus;
    onClick: () => void;
  };
  variant?: "inset";
}) {
  return (
    <Sidebar
      data-slot="app-sidebar"
      data-variant={variant}
      className="bg-sidebar"
      style={{ width: "var(--sidebar-width)" }}
    >
      <SidebarHeader className="gap-3 border-b border-sidebar-border">
        <button
          type="button"
          className="flex h-8 w-fit items-center gap-2 rounded-md px-2 text-sm text-sidebar-foreground/70 transition hover:bg-background hover:text-foreground"
          onClick={onBack}
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{backLabel}</span>
        </button>
        <div className="px-2 pb-1">
          <div className="text-sm font-semibold">{title}</div>
          <div className="mt-0.5 truncate text-xs text-muted-foreground">{description}</div>
        </div>
        {assistantTask ? (
          <button
            type="button"
            className={cn(
              "mx-2 flex min-w-0 items-start gap-2 rounded-md border border-sidebar-border bg-background px-2 py-2 text-left text-xs shadow-sm transition hover:border-border hover:bg-accent",
              assistantTask.status === "running" &&
                "border-blue-200 bg-blue-50/80 shadow-[0_0_0_1px_rgba(37,99,235,0.08)]",
            )}
            title={assistantTask.detail}
            onClick={assistantTask.onClick}
          >
            <AssistantTaskIndicator status={assistantTask.status} className="mt-0.5" />
            <span className="grid min-w-0 gap-0.5">
              <span className="truncate font-medium">{assistantTask.title}</span>
              <span className="truncate text-muted-foreground">{assistantTask.detail}</span>
            </span>
          </button>
        ) : null}
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarMenu>
            {items.map((section) => (
              <SidebarMenuItem key={section.key}>
                <SidebarMenuButton
                  isActive={activeKey === section.key}
                  onClick={() => onKeyChange(section.key)}
                  className="h-10"
                >
                  <section.icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{section.label}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            ))}
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}
