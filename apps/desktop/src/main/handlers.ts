import { access, readFile } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import {
  StoreError,
  checkSettings,
  dataPaths,
  loadSettings,
  logError,
  missingForRun,
  prepareDataFolder,
  readJson,
  saveSettings,
  writeJsonAtomic,
  type Settings,
} from "@job-radar/core";
import { CvError, formatFromPath, prepareCv } from "@job-radar/cv";
import { z } from "zod";
import { PREVIEW_CHARS, type AppState, type RadarApi } from "../shared/api";

/**
 * The main-process side of the bridge. Electron APIs come in through `deps`, so the
 * tests can run these handlers in plain Node.
 */
export interface HandlerDeps {
  /** Electron `app.getPath("userData")`. The app remembers the data folder here. */
  userDataDir: string;
  version: string;
  chooseFolder(): Promise<string | null>;
  chooseCvFile(): Promise<string | null>;
  openPath(path: string): Promise<void>;
  openExternal(url: string): Promise<void>;
}

const AppConfigSchema = z.object({ dataDir: z.string().nullable().default(null) });

async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

function message(error: unknown): string {
  if (error instanceof StoreError || error instanceof CvError) return error.message;
  return "unexpected error; see the log file";
}

export function createHandlers(deps: HandlerDeps): RadarApi {
  const appConfigPath = join(deps.userDataDir, "app.json");
  const defaultDataDir = join(deps.userDataDir, "data");
  /** CV paths that the renderer may preview: the ones the user selected in a dialog. */
  const allowedCvPaths = new Set<string>();

  let dataDir: string | null | undefined;
  let settings: Settings | null = null;
  let loadError: string | null = null;

  async function readAppConfig(): Promise<string | null> {
    try {
      return (await readJson(appConfigPath, AppConfigSchema))?.dataDir ?? null;
    } catch {
      return null;
    }
  }

  async function load(dir: string): Promise<void> {
    try {
      settings = await loadSettings(dir);
      loadError = null;
      if (settings.cvPath) allowedCvPaths.add(settings.cvPath);
    } catch (error) {
      settings = null;
      loadError = message(error);
    }
  }

  async function init(): Promise<void> {
    if (dataDir !== undefined) return;
    const remembered = await readAppConfig();
    dataDir = null;
    if (remembered) {
      // If the folder is gone (for example a removed drive), the first start shows again.
      if (await exists(remembered)) {
        dataDir = remembered;
        await load(remembered);
      }
    }
  }

  function state(): AppState {
    return {
      dataDir: dataDir ?? null,
      defaultDataDir,
      settings,
      loadError,
      missing: settings ? missingForRun(settings) : [],
      version: deps.version,
    };
  }

  return {
    async getState() {
      await init();
      return state();
    },

    chooseFolder: () => deps.chooseFolder(),

    async setDataFolder(path) {
      await init();
      if (typeof path !== "string" || !isAbsolute(path)) return { ok: false, error: "select a full folder path" };
      try {
        await prepareDataFolder(path);
        // Moving to an empty folder keeps the current settings.
        if (settings && !(await exists(dataPaths(path).settings))) await saveSettings(path, settings);
        await writeJsonAtomic(appConfigPath, { dataDir: path });
        dataDir = path;
        await load(path);
        return { ok: true, state: state() };
      } catch (error) {
        logError("set data folder failed", error);
        return { ok: false, error: message(error) };
      }
    },

    async saveSettings(input) {
      await init();
      if (!dataDir) return { ok: false, issues: [{ path: "", message: "select the data folder first" }] };
      const result = checkSettings(input);
      if (!result.ok) return { ok: false, issues: result.issues };
      try {
        await saveSettings(dataDir, result.settings);
        settings = result.settings;
        loadError = null;
        if (settings.cvPath) allowedCvPaths.add(settings.cvPath);
        return { ok: true, state: state() };
      } catch (error) {
        logError("save settings failed", error);
        return { ok: false, issues: [{ path: "", message: message(error) }] };
      }
    },

    async chooseCvFile() {
      const path = await deps.chooseCvFile();
      if (path) allowedCvPaths.add(path);
      return path;
    },

    async previewCv(path) {
      if (!allowedCvPaths.has(path)) return { ok: false, error: "select the CV file with the Select button" };
      try {
        const format = formatFromPath(path);
        const cv = await prepareCv(await readFile(path), format);
        return { ok: true, preview: { format, chars: cv.text.length, text: cv.text.slice(0, PREVIEW_CHARS) } };
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return { ok: false, error: "the CV file does not exist now" };
        if (!(error instanceof CvError)) logError("CV preview failed", error);
        return { ok: false, error: error instanceof CvError ? error.message : "the app cannot read this file" };
      }
    },

    async openDataFolder() {
      await init();
      if (dataDir) await deps.openPath(dataDir);
    },

    async openExternal(url) {
      try {
        const u = new URL(url);
        if (u.protocol === "https:" || u.protocol === "http:") await deps.openExternal(u.toString());
      } catch {
        // Not a URL: ignore.
      }
    },
  };
}
