import { useEffect, useRef, useState, type MouseEvent } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Bot, FileText, Maximize2, Minus, Plus, Search, Settings2, X } from "lucide-react";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "../ui/command";
import type { AppCommand } from "../../types";

function isTauriRuntime() {
  return "__TAURI_INTERNALS__" in window;
}

async function runWindowAction(action: "minimize" | "maximize" | "close") {
  if (!isTauriRuntime()) return;
  const appWindow = getCurrentWindow();
  if (action === "minimize") await appWindow.minimize();
  if (action === "maximize") await appWindow.toggleMaximize();
  if (action === "close") await appWindow.close();
}

const titlebarInteractiveSelector = "button, input, textarea, select, [data-command-search], [role='listbox'], [role='option']";

function isTitlebarInteractiveTarget(event: MouseEvent<HTMLElement>) {
  const target = event.target as HTMLElement | null;
  return Boolean(target?.closest(titlebarInteractiveSelector));
}

async function startTitlebarDrag(event: MouseEvent<HTMLElement>) {
  if (!isTauriRuntime() || event.button !== 0 || event.detail > 1) return;
  if (isTitlebarInteractiveTarget(event)) return;
  await getCurrentWindow().startDragging();
}

async function toggleTitlebarMaximize(event: MouseEvent<HTMLElement>) {
  if (!isTauriRuntime() || event.button !== 0) return;
  if (isTitlebarInteractiveTarget(event)) return;
  await runWindowAction("maximize");
}

function commandSearchText(command: AppCommand) {
  return `${command.label} ${command.description} ${command.type}`.toLowerCase();
}

function commandTypeLabel(command: AppCommand) {
  if (command.type === "campaign") return "Campaign";
  if (command.type === "search") return "Search";
  if (command.type === "new-campaign") return "Create";
  return "View";
}

function commandTypeIcon(command: AppCommand) {
  if (command.type === "campaign") return FileText;
  if (command.type === "search") return Search;
  if (command.type === "new-campaign") return Plus;
  if (command.view === "settings") return Settings2;
  return FileText;
}

function AppTitleCommandBox({
  commands,
  onSelectCommand,
}: {
  commands: AppCommand[];
  onSelectCommand: (command: AppCommand) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState("");
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) {
      setValue("");
      return;
    }

    window.requestAnimationFrame(() => inputRef.current?.focus());
  }, [open]);

  useEffect(() => {
    function handleCommandShortcut(event: globalThis.KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen(true);
      }
    }

    window.addEventListener("keydown", handleCommandShortcut);
    return () => window.removeEventListener("keydown", handleCommandShortcut);
  }, []);

  function selectCommand(command: AppCommand) {
    onSelectCommand(command);
    setOpen(false);
  }

  return (
    <>
      <button
        type="button"
        data-command-search
        aria-label="Open command search"
        className="mx-auto flex h-7 w-full max-w-64 items-center gap-2 rounded-md border bg-background px-2.5 text-left text-xs text-muted-foreground shadow-sm transition hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        onClick={() => setOpen(true)}
      >
        <Search className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1 truncate">Search...</span>
      </button>

      {open ? (
        <div
          className="fixed inset-0 z-50 bg-background/80 px-4 pt-[12vh] backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setOpen(false);
          }}
        >
          <div data-command-search className="mx-auto w-full max-w-xl overflow-hidden rounded-lg border bg-popover text-popover-foreground shadow-lg">
            <Command
              items={commands}
              value={value}
              onValueChange={setValue}
              itemToStringValue={(command: AppCommand) => command.label}
              filter={(command: AppCommand, query) => {
                const normalizedQuery = query.trim().toLowerCase();
                return !normalizedQuery || commandSearchText(command).includes(normalizedQuery);
              }}
              autoHighlight="always"
              inline
              limit={8}
            >
              <div className="flex h-12 items-center gap-3 border-b px-3">
                <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
                <CommandInput
                  ref={inputRef}
                  aria-label="Search commands"
                  placeholder="Search campaigns, saved searches, settings..."
                  className="h-12 min-w-0 flex-1 px-0 text-sm"
                  onKeyDown={(event) => {
                    if (event.key === "Escape") setOpen(false);
                  }}
                />
              </div>
              <CommandEmpty>No results found.</CommandEmpty>
              <CommandList className="max-h-[360px] p-2">
                {(command: AppCommand) => {
                  const Icon = commandTypeIcon(command);
                  return (
                    <CommandItem key={command.id} value={command} onClick={() => selectCommand(command)}>
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="grid min-w-0 flex-1">
                        <span className="truncate text-sm font-medium">{command.label}</span>
                        <span className="truncate text-xs text-muted-foreground">{command.description}</span>
                      </span>
                      <span className="shrink-0 text-[11px] text-muted-foreground">{commandTypeLabel(command)}</span>
                    </CommandItem>
                  );
                }}
              </CommandList>
            </Command>
          </div>
        </div>
      ) : null}
    </>
  );
}

export function AppTitleBar({
  commands,
  onSelectCommand,
}: {
  commands: AppCommand[];
  onSelectCommand: (command: AppCommand) => void;
}) {
  const showDesktopChrome = isTauriRuntime();

  return (
    <div
      className="flex h-[42px] shrink-0 select-none items-center justify-between bg-sidebar px-3 text-xs text-sidebar-foreground/70"
      onMouseDown={(event) => void startTitlebarDrag(event)}
      onDoubleClick={(event) => void toggleTitlebarMaximize(event)}
    >
      {showDesktopChrome ? (
        <>
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <Bot className="h-3.5 w-3.5 shrink-0" />
            <span className="shrink-0 truncate">Outreach Workbench</span>
          </div>
          <div className="w-full max-w-64 shrink-0 px-4">
            <AppTitleCommandBox commands={commands} onSelectCommand={onSelectCommand} />
          </div>
          <div className="flex h-full min-w-0 flex-1 items-stretch justify-end">
            <button
              type="button"
              title="Minimize"
              className="flex w-11 items-center justify-center transition hover:bg-background hover:text-foreground"
              onClick={() => void runWindowAction("minimize")}
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              title="Maximize"
              className="flex w-11 items-center justify-center transition hover:bg-background hover:text-foreground"
              onClick={() => void runWindowAction("maximize")}
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              title="Close"
              className="flex w-11 items-center justify-center transition hover:bg-red-500 hover:text-white"
              onClick={() => void runWindowAction("close")}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <Bot className="h-3.5 w-3.5 shrink-0" />
            <span className="shrink-0 truncate">Outreach Workbench</span>
          </div>
          <div className="min-w-0 flex-1 px-4">
            <AppTitleCommandBox commands={commands} onSelectCommand={onSelectCommand} />
          </div>
          <div className="min-w-0 flex-1" />
        </>
      )}
    </div>
  );
}
