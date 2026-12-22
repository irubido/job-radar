import { access, constants, mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { SETTINGS_FILE, SettingsSchema, defaultSettings, type Settings } from "./settings";
import { StoreError, readJson, writeJsonAtomic } from "./store";

/**
 * The data folder holds all user data (plan v4 §7.1):
 *
 *   settings.json   jobs.json   runs/   exports/   logs/
 */

export const DATA_SUBFOLDERS = ["runs", "exports", "logs"] as const;

export function dataPaths(dataDir: string) {
  return {
    settings: join(dataDir, SETTINGS_FILE),
    jobs: join(dataDir, "jobs.json"),
    runs: join(dataDir, "runs"),
    exports: join(dataDir, "exports"),
    logs: join(dataDir, "logs"),
  };
}

/** Makes the folder and its subfolders, and checks that the app can write there. */
export async function prepareDataFolder(dataDir: string): Promise<void> {
  await mkdir(dataDir, { recursive: true });
  for (const sub of DATA_SUBFOLDERS) await mkdir(join(dataDir, sub), { recursive: true });
  const probe = join(dataDir, ".write-test");
  try {
    await writeFile(probe, "ok");
    await rm(probe, { force: true });
    await access(dataDir, constants.R_OK | constants.W_OK);
  } catch {
    throw new StoreError("the app cannot write to this folder; select another folder");
  }
}

/**
 * Loads settings.json from the data folder. A folder without the file gets default
 * settings, so the user can select a new, empty folder or an old one with data.
 */
export async function loadSettings(dataDir: string): Promise<Settings> {
  try {
    return (await readJson(dataPaths(dataDir).settings, SettingsSchema)) ?? defaultSettings();
  } catch (error) {
    if (error instanceof z.ZodError) {
      throw new StoreError(`settings.json has wrong values: ${error.issues.map((i) => i.path.join(".")).join(", ")}`);
    }
    throw error;
  }
}

export async function saveSettings(dataDir: string, settings: Settings): Promise<void> {
  await writeJsonAtomic(dataPaths(dataDir).settings, SettingsSchema.parse(settings));
}
