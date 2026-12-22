import { describe, expect, it } from "vitest";
import { SettingsError, checkSettings, defaultSettings, missingForRun, parseSettings, splitList } from "./settings";

describe("settings", () => {
  it("fills all defaults from an empty object", () => {
    const s = defaultSettings();
    expect(s.version).toBe(1);
    expect(s.cvPath).toBe("");
    expect(s.salary).toEqual({ amount: 0, currency: "EUR" });
    expect(s.relocationCountries).toEqual([]);
    expect(s.preferences).toEqual({ searchTerms: [], notes: "" });
    expect(s.bestThreshold).toBe(70);
    expect(s.claude).toEqual({ enabled: true, model: "haiku", batchSize: 15, maxJobsPerRun: 60 });
    expect(s.sources).toEqual({ maxPagesPerTerm: 3, disabled: [] });
  });

  it("keeps defaults for nested parts that are only partly given", () => {
    const s = parseSettings({ salary: { amount: 65000 }, claude: { model: "sonnet" } });
    expect(s.salary).toEqual({ amount: 65000, currency: "EUR" });
    expect(s.claude).toEqual({ enabled: true, model: "sonnet", batchSize: 15, maxJobsPerRun: 60 });
  });

  it("makes country codes upper case and trims search terms", () => {
    const s = parseSettings({ relocationCountries: ["aa", " bb "], preferences: { searchTerms: ["  typescript "] } });
    expect(s.relocationCountries).toEqual(["AA", "BB"]);
    expect(s.preferences.searchTerms).toEqual(["typescript"]);
  });

  it("names each wrong setting and never its value", () => {
    const result = checkSettings({ salary: { amount: -5, currency: "GBP" }, relocationCountries: ["Atlantis"], bestThreshold: 101 });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    const paths = result.issues.map((i) => i.path).sort();
    expect(paths).toEqual(["bestThreshold", "relocationCountries.0", "salary.amount", "salary.currency"]);
    expect(JSON.stringify(result.issues)).not.toContain("Atlantis");
    expect(JSON.stringify(result.issues)).not.toContain("GBP");
  });

  it("throws SettingsError with issues", () => {
    expect(() => parseSettings({ bestThreshold: "high" })).toThrow(SettingsError);
    try {
      parseSettings({ bestThreshold: "high" });
    } catch (error) {
      expect((error as SettingsError).issues[0]?.path).toBe("bestThreshold");
    }
  });

  it("lists what a run still needs", () => {
    expect(missingForRun(defaultSettings()).map((i) => i.path)).toEqual(["cvPath", "salary.amount"]);
    expect(missingForRun(parseSettings({ cvPath: "/cv.pdf", salary: { amount: 1 } }))).toEqual([]);
  });

  it("splits comma and line lists", () => {
    expect(splitList("aa, bb ,\ncc\n\n, ")).toEqual(["aa", "bb", "cc"]);
  });
});
