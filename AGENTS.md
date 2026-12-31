# AGENTS.md

This file provides guidance to Codex (Codex.ai/code) when working with code in this repository.

## What this is

A **Tampermonkey/Greasemonkey userscript** that "purifies" the Douyin web app (video player + livestream tweaks). Built with **Preact + `@preact/signals` + TypeScript + Vite** (bundled directly into the script, zero external CDN `@require`), the build output is a single self-contained `.user.js` file (via `vite-plugin-monkey`), **not** a normal web app. The userscript runs injected into `douyin.com` / `www.douyin.com` / `live.douyin.com` pages (see `match` in `vite.config.ts`).

## Commands

- `pnpm dev` — Vite dev server. The panel renders in a plain browser; GM APIs are absent so it falls back to `localStorage` (see `src/config/storage.ts`).
- `pnpm check` — runs `tsc -b` and the source regression tests without requiring `dist/`.
- `pnpm build` — runs Vite only and emits the userscript into `dist/`.
- `pnpm check:dist` — checks the emitted userscript syntax and runs the tests in `tests/artifacts/`.
- `pnpm changelog` — updates `CHANGELOG.md` via `changelogen`.
- `pnpm preview` — preview the built output.

Package manager is **pnpm** (see `pnpm-lock.yaml`). The CLI checks use the built-in Node test runner.

## Architecture

### Schema-driven config (the core pattern)

`src/config/schema.ts` is the single source of truth. Everything — the persisted data shape, the default values, and every row in the UI — is derived from the `SCHEMA` array. **To add a configurable feature, add one `ConfigItem` to the relevant group in `SCHEMA`**; a typed/defaulted/persisted flag and a panel row both appear automatically. Do not hand-add flags elsewhere.

Config flow:
- `schema.ts` — declares groups (`video`, `live`) and items; `createDefaultConfig()` builds defaults from it.
- `store.ts` — `normalizeConfig()` merges known persisted values over schema defaults. `startConfigSync()` watches changes, merges edited fields into the latest snapshot and listens for remote updates. `resetConfig()` / `activeCount()` are helpers.
- `storage.ts` — `loadValue`/`saveValue` prefer `GM_getValue`/`GM_setValue`, fall back to `localStorage`. All persistence goes through here.

Persisted under key `fd_config`; float-button position under `fd_fab_pos`. **`ConfigItem.key` values are persisted — never rename casually.**

### Feature application

`src/features/index.ts` starts the appropriate engines for the current host. Video skipping, quality selection and side actions share the active player in `src/core/player.ts`. Live settings use bounded, cancellable retries in `src/features/live.ts` and `src/features/live/settings.ts`. Site selectors are grouped in `src/core/`. Engines read reactive flags from `config` and release their timers, listeners and styles when stopped.

### UI & Reactivity

- Reactivity is powered by `@preact/signals` (`signal`, `effect`, `batch`); `store.ts` backs each `SCHEMA` key with a signal exposed via getters/setters on `config`.
- `src/main.ts` — mounts the Preact app into a `<div id="fd-root-box">` appended to `<body>`. Styles are injected page-wide via `GM_addStyle`.
- **Style isolation is deliberate and load-bearing**: all tokens, resets, and component styles are scoped to `.fd-root` (see `src/style.css`). There is **no global reset** — keep panel styles out of Douyin's DOM. Feature styles are managed separately by `syncStyle()` and removed on disable.
- `src/App.tsx` — owns the floating "dock": a draggable `FloatButton` + a lazily mounted `ConfigPanel` that springs from whichever screen corner the button currently sits in.
- `useDraggable.ts` (`src/composables/`) — drag/clamp/persist for the launcher; a movement threshold distinguishes drag from tap (`wasDragged()`), and `placement` reports which corner the panel expands toward.
- `src/components/ConfigPanel.tsx` renders tabs, collapsible sections, compact 2-column chips, and `ToggleRow`/`FdSwitch` entirely from `SCHEMA`, binding directly to `config[group][key]`.

### Icons

`src/components/icons.ts` inlines only the Remix Icon SVG paths the UI uses. When you reference a new `icon` name in `schema.ts`, add its inner SVG markup to `ICON_PATHS` too.

### Other conventions

- `@/` aliases `src/` (configured in `vite.config.ts` and the tsconfigs).
- **Zero external CDN `@require`**: `preact` and `@preact/signals` are bundled directly so the emitted `.user.js` is completely self-contained.
- **Styling is plain hand-written CSS** in `src/style.css` (scoped to `.fd-root`). There is no Tailwind and no CSS framework. Don't reintroduce one.
- TS is strict with `noUnusedLocals`/`noUnusedParameters` on — unused symbols fail the build.
