// End-to-end smoke test for v4 Phase 0 (plan v4 §9 "Done when").
// It drives the built app: first start, data folder, CV preview, settings, restart.
//
//   pnpm test:e2e                     build, then run this test
//   JOB_RADAR_SHOTS=dir pnpm test:e2e  also save screenshots to dir
//
// The OS file dialogs cannot be clicked in a test, so the test replaces
// dialog.showOpenDialog in the main process with a stub that returns a fixed path.

import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { _electron as electron } from "playwright-core";

const here = dirname(fileURLToPath(import.meta.url));
const appDir = join(here, "..");
const cvPath = join(here, "test-cv.md");
const shots = process.env.JOB_RADAR_SHOTS;
const userData = await mkdtemp(join(tmpdir(), "job-radar-e2e-"));

// Chromium refuses to start as root with its sandbox (CI containers often run as root).
const args = [appDir, ...(process.getuid?.() === 0 ? ["--no-sandbox"] : [])];

async function launch() {
  const app = await electron.launch({ args, env: { ...process.env, JOB_RADAR_USER_DATA: userData } });
  const page = await app.firstWindow();
  await page.setViewportSize({ width: 1240, height: 820 });
  return { app, page };
}

async function shot(page, name) {
  if (shots) await page.screenshot({ path: join(shots, `${name}.png`) });
}

async function stubDialog(app, path) {
  await app.evaluate(({ dialog }, p) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [p] });
  }, path);
}

let failed = false;
try {
  // 1. First start
  let { app, page } = await launch();
  await page.getByRole("heading", { name: "Welcome to Job Radar" }).waitFor();

  // The page must not reach Node. It sees only the bridge.
  const isolation = await page.evaluate(() => ({
    require: typeof globalThis.require,
    process: typeof globalThis.process,
    bridge: Object.keys(window.radar).sort(),
  }));
  assert.equal(isolation.require, "undefined");
  assert.equal(isolation.process, "undefined");
  assert.deepEqual(isolation.bridge, [
    "chooseCvFile", "chooseFolder", "getState", "openDataFolder", "openExternal", "previewCv", "saveSettings", "setDataFolder",
  ]);
  await shot(page, "1-first-start");

  // 2. Select the default data folder: the app opens Settings
  await page.getByRole("button", { name: "Use the default folder" }).click();
  await page.getByRole("heading", { name: "Data folder" }).waitFor();
  assert.ok(await page.getByText("Complete your settings before the first run").count() === 0, "no banner on Settings");
  assert.ok(await page.locator(".dot").count() === 1, "Settings shows the attention dot");

  // 3. Select the CV: the preview shows
  await stubDialog(app, cvPath);
  await page.getByRole("button", { name: "Select CV…" }).click();
  await page.getByText(/Text that Claude gets · MD/).waitFor();
  assert.ok((await page.locator(".preview pre").innerText()).includes("Senior frontend engineer"));

  // 4. A wrong value shows an issue and does not save
  await page.getByPlaceholder("65000").fill("65000");
  await page.getByPlaceholder("PT, SI").fill("aa, Atlantis");
  await page.getByRole("button", { name: "Save settings" }).click();
  await page.getByText("use 2-letter ISO country codes").waitFor();
  await shot(page, "2-settings-issue");

  // 5. Correct values save
  await page.getByPlaceholder("PT, SI").fill("aa, bb");
  await page.getByPlaceholder("typescript react\nweb3").fill("typescript react\nweb3");
  await page.getByPlaceholder("Prefer wallets, SDKs and developer tools.").fill("Prefer SDKs.");
  await page.getByRole("button", { name: "Save settings" }).click();
  await page.getByText("Saved.").waitFor();
  assert.ok(await page.locator(".dot").count() === 0, "attention dot is gone after a complete save");
  await shot(page, "3-settings-saved");

  const saved = JSON.parse(await readFile(join(userData, "data", "settings.json"), "utf8"));
  assert.equal(saved.cvPath, cvPath);
  assert.deepEqual(saved.relocationCountries, ["AA", "BB"]);
  assert.deepEqual(saved.preferences.searchTerms, ["typescript react", "web3"]);
  assert.equal(saved.salary.amount, 65000);

  // 6. Restart: the app opens the main view, and the settings stay
  await app.close();
  ({ app, page } = await launch());
  await page.getByRole("heading", { name: "Results" }).waitFor();
  await shot(page, "4-results-placeholder");
  await page.getByRole("button", { name: "Settings" }).click();
  assert.equal(await page.getByPlaceholder("PT, SI").inputValue(), "AA, BB");
  await page.getByText(/Text that Claude gets/).waitFor();
  await app.close();

  console.log("e2e smoke: all checks passed");
} catch (error) {
  failed = true;
  console.error("e2e smoke FAILED:", error);
} finally {
  await rm(userData, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
