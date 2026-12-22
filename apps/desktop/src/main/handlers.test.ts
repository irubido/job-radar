import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createHandlers, type HandlerDeps } from "./handlers";

let root: string;
let deps: HandlerDeps & { picks: { folder: string | null; cv: string | null } };

const CV_TEXT = `# Test Person\n\n${"Senior TypeScript engineer. React, Node.js and testing. ".repeat(10)}`;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "radar-app-"));
  const picks = { folder: null as string | null, cv: null as string | null };
  deps = {
    picks,
    userDataDir: join(root, "userData"),
    version: "0.0.0-test",
    chooseFolder: async () => picks.folder,
    chooseCvFile: async () => picks.cv,
    openPath: vi.fn(async () => {}),
    openExternal: vi.fn(async () => {}),
  };
});

describe("first start", () => {
  it("has no data folder at first", async () => {
    const api = createHandlers(deps);
    const s = await api.getState();
    expect(s.dataDir).toBeNull();
    expect(s.defaultDataDir).toBe(join(root, "userData", "data"));
    expect(s.settings).toBeNull();
  });

  it("selects a folder, makes defaults, and remembers it after a restart", async () => {
    const data = join(root, "Job hunt", "radar");
    const res = await createHandlers(deps).setDataFolder(data);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.state.dataDir).toBe(data);
    expect(res.state.settings?.bestThreshold).toBe(70);
    expect(res.state.missing.map((m) => m.path)).toEqual(["cvPath", "salary.amount"]);

    const restarted = await createHandlers(deps).getState();
    expect(restarted.dataDir).toBe(data);
  });

  it("refuses a relative path", async () => {
    const res = await createHandlers(deps).setDataFolder("relative/folder");
    expect(res).toEqual({ ok: false, error: "select a full folder path" });
  });

  it("shows the first start again when the remembered folder is gone", async () => {
    const api = createHandlers(deps);
    await api.setDataFolder(join(root, "gone"));
    const { rm } = await import("node:fs/promises");
    await rm(join(root, "gone"), { recursive: true });
    expect((await createHandlers(deps).getState()).dataDir).toBeNull();
  });
});

describe("settings", () => {
  it("saves settings, and they stay after a restart", async () => {
    const data = join(root, "data");
    const api = createHandlers(deps);
    await api.setDataFolder(data);
    const res = await api.saveSettings({
      cvPath: join(root, "cv.md"),
      salary: { amount: 65000, currency: "EUR" },
      relocationCountries: ["aa"],
      preferences: { searchTerms: ["typescript"], notes: "Prefer SDKs." },
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.state.missing).toEqual([]);

    const again = await createHandlers(deps).getState();
    expect(again.settings?.relocationCountries).toEqual(["AA"]);
    expect(again.settings?.preferences.notes).toBe("Prefer SDKs.");
    expect(JSON.parse(await readFile(join(data, "settings.json"), "utf8")).salary.amount).toBe(65000);
  });

  it("returns issues for wrong settings and does not save them", async () => {
    const api = createHandlers(deps);
    await api.setDataFolder(join(root, "data"));
    const res = await api.saveSettings({ bestThreshold: 300 });
    expect(res).toEqual({ ok: false, issues: [expect.objectContaining({ path: "bestThreshold" })] });
    expect((await api.getState()).settings?.bestThreshold).toBe(70);
  });

  it("copies the settings to a new, empty folder", async () => {
    const api = createHandlers(deps);
    await api.setDataFolder(join(root, "a"));
    await api.saveSettings({ bestThreshold: 80 });
    const res = await api.setDataFolder(join(root, "b"));
    expect(res.ok && res.state.settings?.bestThreshold).toBe(80);
  });

  it("loads the settings of a folder that has them", async () => {
    const api = createHandlers(deps);
    await api.setDataFolder(join(root, "a"));
    await api.saveSettings({ bestThreshold: 80 });
    await api.setDataFolder(join(root, "b"));
    await api.saveSettings({ bestThreshold: 60 });
    const res = await api.setDataFolder(join(root, "a"));
    expect(res.ok && res.state.settings?.bestThreshold).toBe(80);
  });

  it("reports a broken settings.json by setting name", async () => {
    const data = join(root, "data");
    await createHandlers(deps).setDataFolder(data);
    await writeFile(join(data, "settings.json"), JSON.stringify({ bestThreshold: "x" }));
    const s = await createHandlers(deps).getState();
    expect(s.settings).toBeNull();
    expect(s.loadError).toMatch(/bestThreshold/);
  });
});

describe("CV preview", () => {
  it("previews a CV that the user selected", async () => {
    const cv = join(root, "cv.md");
    await writeFile(cv, CV_TEXT);
    deps.picks.cv = cv;
    const api = createHandlers(deps);
    expect(await api.chooseCvFile()).toBe(cv);
    const res = await api.previewCv(cv);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.preview.format).toBe("md");
      expect(res.preview.text).toContain("Senior TypeScript engineer");
    }
  });

  it("refuses a path that the user did not select", async () => {
    const res = await createHandlers(deps).previewCv("/etc/passwd");
    expect(res).toEqual({ ok: false, error: "select the CV file with the Select button" });
  });

  it("explains a CV with too little text", async () => {
    const cv = join(root, "short.txt");
    await writeFile(cv, "Too short");
    deps.picks.cv = cv;
    const api = createHandlers(deps);
    await api.chooseCvFile();
    const res = await api.previewCv(cv);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toMatch(/scanned PDF/);
  });
});

describe("links", () => {
  it("opens http and https links only", async () => {
    const api = createHandlers(deps);
    await api.openExternal("https://example.com/job");
    await api.openExternal("file:///C:/Windows");
    await api.openExternal("javascript:alert(1)");
    expect(deps.openExternal).toHaveBeenCalledTimes(1);
    expect(deps.openExternal).toHaveBeenCalledWith("https://example.com/job");
  });
});
