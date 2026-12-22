# Job Radar: architecture

Written in Simplified Technical English. This document tells how the code is organized. The plan, the phases and the decision log are in [`plan.md`](plan.md).

## Layout

```
packages/core       settings schema (zod), job types, atomic JSON store, data folder, safe logger
packages/cv         CV file → plain text (.md .txt .tex .pdf .docx .json)
apps/desktop        the Electron app
  src/main          main process: window, security, IPC, all file and network work
  src/preload       the typed bridge: window.radar
  src/shared        types that main, preload and renderer share (the bridge API)
  src/renderer      React user interface
  e2e               Playwright smoke test that drives the built app
```

Phase 1 adds `packages/sources` (one module for each job source) and `packages/engine` (normalize, dedupe, delta, score).

## Processes

| Part | Runs in | Can use |
|---|---|---|
| Main | Node (Electron main process) | Files, network, dialogs, Claude (from Phase 3) |
| Preload | Sandboxed renderer, before the page | `ipcRenderer.invoke` only |
| Renderer | Chromium page | `window.radar` only. No Node, no `require`, no `process` |

Security settings of the window: `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`. The built page has a strict Content Security Policy (`connect-src 'none'`: the page cannot send network requests). The page cannot open new windows or navigate away. Web links open in the system browser, and only `http` and `https` links are allowed.

## The bridge

`src/shared/api.ts` defines the `RadarApi` interface and the list of methods. The preload script makes one function for each method. Each function calls `ipcRenderer.invoke("radar:<method>", ...)`. The main process answers only its own window.

`src/main/handlers.ts` holds the logic of each method. Electron APIs (dialogs, `shell`) come in as parameters, so the Vitest tests run the handlers in plain Node.

Rules for the bridge:
- A method returns data or a result object (`{ ok: true, ... }` or `{ ok: false, error }`). It does not throw for user errors.
- Error text names a setting or a file, never a value from the user's data.
- `previewCv` reads only a path that the user selected in a dialog, or the saved CV path.

## Data

The user selects the data folder at first start. The app remembers the path in `app.json` in the Electron user data folder.

```
<data folder>/
  settings.json     user settings, validated with zod (packages/core/src/settings.ts)
  jobs.json         all jobs and their status (Phase 1)
  runs/             one file for each run (Phase 1)
  exports/          HTML and JSON exports
  logs/             technical log, counts only
```

All writes are atomic: the app writes a temporary file, flushes it, and renames it over the old file (`packages/core/src/store.ts`).

When the user selects an empty folder, the app copies the current settings into it. When the folder already has `settings.json`, the app loads it.

## Settings

`SettingsSchema` gives a default for each setting, so an empty object is valid. The app can save incomplete settings. `missingForRun()` lists what a run still needs (CV and salary). The Find new jobs button stays off until that list is empty.

The renderer imports `@job-radar/core/settings`. That file uses zod only, so it is safe in the browser bundle. The main `@job-radar/core` entry also has Node code (files).

## Build

`electron-vite` builds three parts into `apps/desktop/out`: main and preload as CommonJS, renderer as a web bundle. The workspace packages export TypeScript source, so the build bundles them into main. Other dependencies (zod, unpdf, mammoth) stay external and load from `node_modules`.

Electron 45 does not download its binary during `pnpm install`. The `dev`, `start` and `e2e` scripts run `install-electron` first. That command does nothing when the binary is already there.

## Tests

| Command | What it checks |
|---|---|
| `pnpm test` | Unit tests (Vitest): settings, store, data folder, CV converters, bridge handlers |
| `pnpm test:e2e` | Builds the app and drives it with Playwright: first start, isolation of the page, CV preview, a wrong setting, a good save, a restart |
| `pnpm typecheck` | Two TypeScript projects: Node code (`tsconfig.json`) and browser code (`apps/desktop/tsconfig.web.json`) |

The E2E test starts the app with `JOB_RADAR_USER_DATA=<temp folder>`, so it never touches real data. It replaces the OS file dialog in the main process with a stub. Set `JOB_RADAR_SHOTS=<folder>` to save screenshots.

CI (`.github/workflows/test.yml`) runs typecheck, unit tests and the build. It does not download Electron, because the unit tests and the build do not start it.
