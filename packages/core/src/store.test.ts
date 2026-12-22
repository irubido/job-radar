import { mkdtemp, readFile, readdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { loadSettings, prepareDataFolder, saveSettings } from "./data-folder";
import { parseSettings } from "./settings";
import { StoreError, readJson, writeJsonAtomic } from "./store";

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "radar-"));
});

const Schema = z.object({ n: z.number() });

describe("store", () => {
  it("writes JSON and leaves no temporary file", async () => {
    const file = join(dir, "sub", "a.json");
    await writeJsonAtomic(file, { n: 1 });
    await writeJsonAtomic(file, { n: 2 });
    expect(JSON.parse(await readFile(file, "utf8"))).toEqual({ n: 2 });
    expect(await readdir(join(dir, "sub"))).toEqual(["a.json"]);
  });

  it("returns undefined for a missing file", async () => {
    expect(await readJson(join(dir, "none.json"), Schema)).toBeUndefined();
  });

  it("reads a file with a byte order mark (Windows editors add it)", async () => {
    await writeFile(join(dir, "bom.json"), '\uFEFF{"n": 3}');
    expect(await readJson(join(dir, "bom.json"), Schema)).toEqual({ n: 3 });
  });

  it("throws StoreError for broken JSON, with the file name only", async () => {
    await writeFile(join(dir, "bad.json"), "{nope");
    await expect(readJson(join(dir, "bad.json"), Schema)).rejects.toThrow(new StoreError("bad.json is not valid JSON"));
  });
});

describe("data folder", () => {
  it("makes the subfolders", async () => {
    const data = join(dir, "data");
    await prepareDataFolder(data);
    expect((await readdir(data)).sort()).toEqual(["exports", "logs", "runs"]);
  });

  it("gives default settings for a new folder and keeps saved settings", async () => {
    expect((await loadSettings(dir)).bestThreshold).toBe(70);
    await saveSettings(dir, parseSettings({ cvPath: "/x/cv.pdf", bestThreshold: 75 }));
    const loaded = await loadSettings(dir);
    expect(loaded.cvPath).toBe("/x/cv.pdf");
    expect(loaded.bestThreshold).toBe(75);
  });

  it("names the wrong settings in a hand-edited file", async () => {
    await writeFile(join(dir, "settings.json"), JSON.stringify({ bestThreshold: 500, salary: { amount: "a lot" } }));
    await expect(loadSettings(dir)).rejects.toThrow(/settings\.json has wrong values: .*bestThreshold/);
  });
});
