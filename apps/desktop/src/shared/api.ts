import type { Settings, SettingsInput, SettingsIssue } from "@job-radar/core/settings";

/**
 * The typed bridge between the renderer and the main process (plan v4 §5.1).
 * The preload script exposes exactly these functions as `window.radar`.
 * The renderer has no other way to reach Node, the file system or the network.
 */

export interface AppState {
  /** The selected data folder, or null before the first start is complete. */
  dataDir: string | null;
  /** The folder that "Use the default folder" selects. */
  defaultDataDir: string;
  settings: Settings | null;
  /** Set when settings.json exists but cannot be read. The text names settings, never values. */
  loadError: string | null;
  /** What a run still needs (empty when the Find new jobs button can work). */
  missing: SettingsIssue[];
  version: string;
}

export type Result<T> = ({ ok: true } & T) | { ok: false; error: string };

export type SaveSettingsResult = { ok: true; state: AppState } | { ok: false; issues: SettingsIssue[] };

export interface CvPreview {
  format: string;
  chars: number;
  /** The first part of the converted text, for the preview box. */
  text: string;
}

export interface RadarApi {
  getState(): Promise<AppState>;
  /** Opens a folder picker. Returns the path, or null when the user cancels. */
  chooseFolder(): Promise<string | null>;
  /**
   * Selects the data folder. If the folder has no settings.json yet, the current
   * settings are copied there, so a move to a new folder keeps them.
   */
  setDataFolder(path: string): Promise<Result<{ state: AppState }>>;
  saveSettings(input: SettingsInput): Promise<SaveSettingsResult>;
  /** Opens a file picker for CV files. Returns the path, or null when the user cancels. */
  chooseCvFile(): Promise<string | null>;
  /** Converts the CV to text. Works only for a path from chooseCvFile or the saved settings. */
  previewCv(path: string): Promise<Result<{ preview: CvPreview }>>;
  openDataFolder(): Promise<void>;
  /** Opens an http or https link in the system browser. Other links are ignored. */
  openExternal(url: string): Promise<void>;
}

export const CHANNEL_PREFIX = "radar:";
export const API_METHODS = [
  "getState",
  "chooseFolder",
  "setDataFolder",
  "saveSettings",
  "chooseCvFile",
  "previewCv",
  "openDataFolder",
  "openExternal",
] as const satisfies readonly (keyof RadarApi)[];

export type ApiMethod = (typeof API_METHODS)[number];

export const PREVIEW_CHARS = 4000;
