import { join } from "node:path";
import { BrowserWindow, app, dialog, ipcMain, shell, type OpenDialogOptions } from "electron";
import { CV_EXTENSIONS } from "@job-radar/cv";
import { logError } from "@job-radar/core";
import { API_METHODS, CHANNEL_PREFIX } from "../shared/api";
import { createHandlers } from "./handlers";

/**
 * Main process. All file and network work runs here (plan v4 §5.1).
 * The window runs with context isolation, no Node integration and the Chromium sandbox.
 */

const DEV_URL = process.env["ELECTRON_RENDERER_URL"];

// Tests start the app with an empty, temporary user data folder.
const testUserData = process.env["JOB_RADAR_USER_DATA"];
if (testUserData) app.setPath("userData", testUserData);

if (!app.requestSingleInstanceLock()) app.quit();

let win: BrowserWindow | null = null;

function createWindow(): BrowserWindow {
  const w = new BrowserWindow({
    width: 1240,
    height: 820,
    minWidth: 960,
    minHeight: 600,
    title: "Job Radar",
    show: false,
    autoHideMenuBar: true,
    backgroundColor: "#f6f7f9",
    webPreferences: {
      preload: join(__dirname, "../preload/index.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      spellcheck: false,
    },
  });

  w.once("ready-to-show", () => w.show());

  // New windows never open inside the app. Web links go to the system browser.
  w.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) void shell.openExternal(url);
    return { action: "deny" };
  });
  // The app has one page. Any navigation away from it is blocked.
  w.webContents.on("will-navigate", (event, url) => {
    if (DEV_URL && url.startsWith(DEV_URL)) return;
    event.preventDefault();
  });

  if (DEV_URL) void w.loadURL(DEV_URL);
  else void w.loadFile(join(__dirname, "../renderer/index.html"));
  return w;
}

async function pick(options: OpenDialogOptions): Promise<string | null> {
  const r = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options);
  return r.canceled ? null : (r.filePaths[0] ?? null);
}

function registerIpc(): void {
  const handlers = createHandlers({
    userDataDir: app.getPath("userData"),
    version: app.getVersion(),
    chooseFolder: () =>
      pick({ title: "Select the Job Radar data folder", properties: ["openDirectory", "createDirectory"] }),
    chooseCvFile: () =>
      pick({
        title: "Select your CV",
        properties: ["openFile"],
        filters: [{ name: "CV", extensions: CV_EXTENSIONS.map((e) => e.slice(1)) }],
      }),
    async openPath(path) {
      const error = await shell.openPath(path);
      if (error) logError("open folder failed", new Error(error));
    },
    openExternal: (url) => shell.openExternal(url),
  });

  for (const method of API_METHODS) {
    ipcMain.handle(`${CHANNEL_PREFIX}${method}`, async (event, ...args: unknown[]) => {
      // Answer only our own window.
      if (!win || event.sender !== win.webContents) throw new Error("unknown sender");
      const fn = handlers[method] as (...a: unknown[]) => Promise<unknown>;
      return fn(...args);
    });
  }
}

app.on("second-instance", () => {
  if (win) {
    if (win.isMinimized()) win.restore();
    win.focus();
  }
});

app.whenReady().then(() => {
  registerIpc();
  win = createWindow();
  win.on("closed", () => (win = null));
});

app.on("window-all-closed", () => app.quit());
