import { randomBytes } from "node:crypto";
import { mkdir, open, readFile, rename, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { z } from "zod";

/**
 * Plain JSON files with atomic writes (plan v4 §7.1).
 *
 * The app writes to a temporary file in the same folder, flushes it to disk and then
 * renames it over the old file. A crash during the write leaves the old file as it was.
 * On Windows, Node's rename replaces an existing file.
 */

export class StoreError extends Error {
  override name = "StoreError";
}

export async function writeJsonAtomic(path: string, data: unknown): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  const tmp = join(dirname(path), `.${randomBytes(6).toString("hex")}.tmp`);
  const text = `${JSON.stringify(data, null, 2)}\n`;
  const handle = await open(tmp, "w");
  try {
    await handle.writeFile(text, "utf8");
    await handle.sync();
  } finally {
    await handle.close();
  }
  try {
    await rename(tmp, path);
  } catch (error) {
    await rm(tmp, { force: true });
    throw error;
  }
}

/**
 * Reads a JSON file and validates it.
 * Returns `undefined` when the file does not exist. Throws `StoreError` when the file
 * is not valid JSON; the zod error goes to the caller when the content is wrong.
 */
export async function readJson<S extends z.ZodType>(path: string, schema: S): Promise<z.infer<S> | undefined> {
  let text: string;
  try {
    text = await readFile(path, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw error;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch {
    throw new StoreError(`${path.split(/[\\/]/).pop()} is not valid JSON`);
  }
  return schema.parse(parsed);
}
