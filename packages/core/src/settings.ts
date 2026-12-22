import { z } from "zod";

/**
 * User settings. The app keeps them in `<data folder>/settings.json` (plan v4 §7.2).
 *
 * Error messages name the setting, never its value, so they are safe to show and to log.
 */

export const SETTINGS_FILE = "settings.json";
export const SETTINGS_VERSION = 1;

export class SettingsError extends Error {
  override name = "SettingsError";
  readonly issues: SettingsIssue[];
  constructor(issues: SettingsIssue[], heading = "Invalid settings") {
    super(`${heading}:\n- ${issues.map((i) => `${i.path || "(root)"}: ${i.message}`).join("\n- ")}`);
    this.issues = issues;
  }
}

export interface SettingsIssue {
  /** Dotted path of the setting, for example "salary.amount". */
  path: string;
  message: string;
}

const countryCode = z
  .string()
  .trim()
  .regex(/^[A-Za-z]{2}$/, "use 2-letter ISO country codes")
  .transform((s) => s.toUpperCase());

const term = z.string().trim().min(1);

export const CLAUDE_MODELS = ["haiku", "sonnet", "opus"] as const;
export const CURRENCIES = ["EUR", "USD"] as const;

export const SettingsSchema = z.object({
  version: z.literal(SETTINGS_VERSION).default(SETTINGS_VERSION),
  /** Absolute path of the CV file. The app reads it at the start of each run. It does not copy it. */
  cvPath: z.string().trim().default(""),
  /** Yearly salary expectation. `amount: 0` means "not set yet". */
  salary: z
    .object({
      amount: z.number("must be a number").min(0, "must be 0 or more").default(0),
      currency: z.enum(CURRENCIES, "use EUR or USD").default("EUR"),
    })
    .prefault({}),
  /** Onsite and hybrid jobs in these countries get the same location points as remote jobs. */
  relocationCountries: z.array(countryCode).default([]),
  preferences: z
    .object({
      /** Sent to the job sources. Empty: the app takes terms from the CV. */
      searchTerms: z.array(term).default([]),
      /** Free text for Claude. */
      notes: z.string().trim().max(2000, "use 2000 characters or less").default(""),
    })
    .prefault({}),
  bestThreshold: z.number().int("must be a whole number").min(0).max(100, "must be 100 or less").default(70),
  claude: z
    .object({
      enabled: z.boolean().default(true),
      model: z.enum(CLAUDE_MODELS, "use haiku, sonnet or opus").default("haiku"),
      batchSize: z.number().int().min(1).max(50, "must be 50 or less").default(15),
      maxJobsPerRun: z.number().int().min(0).max(1000, "must be 1000 or less").default(60),
    })
    .prefault({}),
  sources: z
    .object({
      maxPagesPerTerm: z.number().int().min(1).max(20, "must be 20 or less").default(3),
      disabled: z.array(z.string()).default([]),
    })
    .prefault({}),
});

export type Settings = z.infer<typeof SettingsSchema>;
/** What the Settings form sends. Missing parts get their defaults. */
export type SettingsInput = z.input<typeof SettingsSchema>;

export function defaultSettings(): Settings {
  return SettingsSchema.parse({});
}

function toIssues(error: z.ZodError): SettingsIssue[] {
  return error.issues.map((i) => ({ path: i.path.join("."), message: i.message }));
}

/** Validates settings. Throws `SettingsError` with one issue for each wrong setting. */
export function parseSettings(input: unknown): Settings {
  const result = SettingsSchema.safeParse(input);
  if (!result.success) throw new SettingsError(toIssues(result.error));
  return result.data;
}

/** Like `parseSettings`, but returns the issues instead of throwing. */
export function checkSettings(input: unknown): { ok: true; settings: Settings } | { ok: false; issues: SettingsIssue[] } {
  const result = SettingsSchema.safeParse(input);
  return result.success ? { ok: true, settings: result.data } : { ok: false, issues: toIssues(result.error) };
}

/**
 * The settings that a run needs. The app can save incomplete settings, but the
 * Find new jobs button stays off until this list is empty.
 */
export function missingForRun(settings: Settings): SettingsIssue[] {
  const missing: SettingsIssue[] = [];
  if (!settings.cvPath) missing.push({ path: "cvPath", message: "select your CV file" });
  if (settings.salary.amount <= 0) missing.push({ path: "salary.amount", message: "enter your salary expectation" });
  return missing;
}

/** Splits "pt, si ,IT" or one term per line into a clean list. Used by the Settings form. */
export function splitList(text: string): string[] {
  return text
    .split(/[,\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
}
