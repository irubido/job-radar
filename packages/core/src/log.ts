/**
 * Technical logger.
 *
 * Fields accept numbers and booleans only, so that personal data (CV text, job text,
 * settings values, Claude reasons) cannot reach the log by accident. Logs can end up
 * in bug reports, so they must stay free of personal data (plan v4 §12).
 */
export type LogFields = Record<string, number | boolean>;

export function log(message: string, fields: LogFields = {}): void {
  const parts = Object.entries(fields).map(([k, v]) => `${k}=${v}`);
  console.log(`[job-radar] ${message}${parts.length ? ` ${parts.join(" ")}` : ""}`);
}

export function logError(message: string, error: unknown): void {
  // Print the error class and message only. Stack traces and causes can carry data.
  const detail = error instanceof Error ? `${error.name}: ${error.message}` : "unknown error";
  console.error(`[job-radar] ${message}: ${detail}`);
}
