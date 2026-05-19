import type { LucideIcon } from "lucide-react";
import { ArrowLeft } from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "../ui/sidebar";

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
  variant,
}: {
  title: string;
  description: string;
  backLabel?: string;
  items: Array<SectionSidebarItem<Key>>;
  activeKey: Key;
  onKeyChange: (key: Key) => void;
  onBack: () => void;
  variant?: "inset";
}) {
  return (
    <Sidebar
      data-slot="app-sidebar"
      data-variant={variant}
      className="bg-[#eef3f6]"
      style={{ width: "var(--sidebar-width)" }}
    >
      <SidebarHeader className="gap-3 border-b border-border/70">
        <button
          type="button"
          className="flex h-8 w-fit items-center gap-2 rounded-md px-2 text-sm text-muted-foreground transition hover:bg-white hover:text-foreground"
          onClick={onBack}
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{backLabel}</span>
        </button>
        <div className="px-2 pb-1">
          <div className="text-sm font-semibold">{title}</div>
          <div className="mt-0.5 truncate text-xs text-muted-foreground">{description}</div>
        </div>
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
