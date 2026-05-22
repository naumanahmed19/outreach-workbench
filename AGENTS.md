# Outreach Workbench Agent Instructions

These instructions are for AI agents working in this repository. Follow them before adding or changing code.

## App Structure

- Do not add new screens, business logic, provider logic, or workflow functions to `src/App.tsx`.
- `src/App.tsx` is only the application shell: layout, top-level rendering, and minimal wiring.
- Put screens in `src/screens/`.
- Put reusable UI in `src/components/`.
- Put reusable layout pieces in `src/components/layout/`.
- Put business/workflow actions in focused hooks under `src/hooks/`.
- Put pure helpers in `src/lib/`.
- Put provider integrations in `src/providers/`.
- Put persisted and UI state structure in `src/store/workbenchStore.ts` and `src/types.ts`.

When adding a feature, choose the smallest correct home:

- New page or major view: create/update a screen in `src/screens/`.
- New campaign workflow: use or extend `src/hooks/useCampaignActions.ts`.
- Search/run workflow: use or extend `src/hooks/useSearchActions.ts`.
- Draft/opportunity workflow: use or extend `src/hooks/useDraftActions.ts`.
- Navigation/settings/command behavior: use or extend `src/hooks/useShellActions.ts`.
- Derived inbox data: use or extend `src/hooks/useCampaignInboxState.ts`.
- Delete confirmation counts: use or extend `src/hooks/useDeleteSummaries.ts`.

## State Management

- Use the local Zustand-style store in `src/store/workbenchStore.ts`.
- Do not add Redux, Zustand, Jotai, or another state library unless the user explicitly asks.
- Persisted domain data belongs in `AppState` in `src/types.ts`.
- UI/workflow state belongs in `WorkbenchUiState` in `src/store/workbenchStore.ts`.
- Components should read state with `useWorkbenchStore(...)` or `useWorkbenchUiField(...)` instead of drilling large prop bundles.
- Action hooks should use `useWorkbenchAppState()` and `useWorkbenchUiField(...)` for mutations.
- If a component needs many unrelated props, prefer moving state access into that component or extracting a smaller component/hook.

## UI Components

- Use the shadcn-style component layer in `src/components/ui/`.
- This project uses Base UI primitives through local wrappers. Prefer existing wrappers such as:
  - `Button`
  - `Input`
  - `Textarea`
  - `Select`
  - `Switch`
  - `Tabs`
  - `Tooltip`
  - `Command`
  - `ContextMenu` / `Menu`
  - `AlertDialog`
- Do not add Radix UI.
- Do not import `@base-ui-components/react` directly in feature screens unless creating or extending a wrapper in `src/components/ui/`.
- Do not use raw native inputs/selects/buttons in feature screens when a local UI wrapper exists.
- Keep UI consistent with the existing compact desktop workbench style.

## App.tsx Rules

Before editing `src/App.tsx`, ask whether the change can live in:

- an action hook,
- a screen component,
- a layout component,
- a store selector,
- or a helper in `src/lib/`.

Only edit `src/App.tsx` for:

- adding/removing a top-level screen render,
- wiring an already-created hook/component,
- top-level provider/storage setup,
- or unavoidable app shell layout changes.

Never paste a full new form, sidebar, modal, provider call, or long workflow into `App.tsx`.

## Verification

- Run `bun run build` after TypeScript or component refactors.
- Existing Vite warnings about Tauri dynamic imports and large chunks are known unless the change specifically affects bundling.
