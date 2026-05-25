# Outreach Workbench

Local-first desktop outreach/search assistant for one user's manual workflow. It helps search for relevant discussion threads, rank opportunities, draft helpful replies, copy drafts, and open threads for manual posting. It never auto-posts.

## Run

```bash
bun install
bun run dev
```

Open `http://127.0.0.1:1420/` for the Vite development UI.

For the Tauri desktop shell:

```bash
bun run tauri dev
```

Rust is required for Tauri commands and native SQLite persistence. The web UI falls back to `localStorage` so the MVP can run without Rust during frontend development.

## Build a Mac DMG

Install dependencies first:

```bash
bun install
```

Build an unsigned Universal macOS DMG for both Apple Silicon and Intel Macs:

```bash
bun run build:mac:universal
```

The DMG is written under:

```text
src-tauri/target/universal-apple-darwin/release/bundle/dmg/
```

If the Universal build is not available on the local Rust toolchain, build architecture-specific DMGs instead:

```bash
bun run build:mac:arm64
bun run build:mac:intel
```

These scripts pass `--no-sign`, so the app is not Developer ID signed or notarized. Without an Apple Developer certificate, macOS users may need to right-click the app and choose Open, or allow it from Privacy & Security. Ad-hoc signing can satisfy local code-signing checks, but it does not replace Developer ID signing and notarization for frictionless distribution.

## Architecture

- React + TypeScript + Vite frontend
- Tailwind CSS with shadcn-style local UI components
- Base UI primitives wrapped through `src/components/ui`
- Local Zustand-style store in `src/store/workbenchStore.ts`
- Workflow actions split into focused hooks in `src/hooks`
- Tauri v2 native shell
- SQLite schema in `src-tauri/src/main.rs`
- Local provider interfaces for LLM, search, browser, and storage
- Real OpenAI-compatible LLM adapter for Ollama, LM Studio, and compatible APIs
- Real discussion search adapter for Hacker News, Stack Overflow, and Reddit JSON search where reachable
- Mock providers are still available explicitly for demos or offline fallback

AI/code agents must follow `AGENTS.md`: do not add feature code to `src/App.tsx`; use the store, hooks, screens, and local shadcn/Base UI component layer.

## Real Providers

The default local LLM provider is Ollama at `http://localhost:11434/v1`, using `qwen3-coder:latest`. If that model is not installed, the app auto-detects installed Ollama models and uses the first available model.

Settings includes live controls for:

- LLM provider
- Search provider
- Model
- OpenAI-compatible base URL
- API key
- Request timeout
- Max search results
- Test LLM
- Test search

For LM Studio, use `http://localhost:1234/v1` and a loaded local model. For hosted OpenAI-compatible APIs, set the base URL, model, and API key.

For Codex, the desktop app uses the local `codex exec` CLI through a Tauri command. Codex requires the Tauri desktop shell because ordinary browser pages cannot spawn local processes. The Vite browser preview will show a clear error if `codex` is selected there.

## Safety Boundary

- Final posting is always manual.
- The app can copy drafts and open URLs, but it never submits replies.
- Global rules are managed only from the Global Rules screen.
- Search Results does not show a rules dashboard.
