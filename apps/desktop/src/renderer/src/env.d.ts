import type { RadarApi } from "../../shared/api";

declare global {
  interface Window {
    /** The typed bridge from the preload script. */
    radar: RadarApi;
  }
}
