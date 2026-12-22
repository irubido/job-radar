import { contextBridge, ipcRenderer } from "electron";
import { API_METHODS, CHANNEL_PREFIX, type RadarApi } from "../shared/api";

/**
 * Exposes the fixed bridge as `window.radar`. Each function sends its arguments to the
 * main process and returns the answer. Nothing else from Electron or Node reaches the page.
 */
const api = Object.fromEntries(
  API_METHODS.map((method) => [method, (...args: unknown[]) => ipcRenderer.invoke(`${CHANNEL_PREFIX}${method}`, ...args)]),
) as unknown as RadarApi;

contextBridge.exposeInMainWorld("radar", api);
