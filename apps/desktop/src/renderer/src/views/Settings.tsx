import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  CLAUDE_MODELS,
  CURRENCIES,
  splitList,
  type Settings,
  type SettingsInput,
  type SettingsIssue,
} from "@job-radar/core/settings";
import type { AppState, CvPreview } from "../../../shared/api";

interface Props {
  state: AppState;
  onState(state: AppState): void;
}

/** Form values as the inputs hold them (lists as text, numbers as text). */
interface Form {
  cvPath: string;
  salaryAmount: string;
  currency: string;
  countries: string;
  terms: string;
  notes: string;
  threshold: string;
  claudeEnabled: boolean;
  model: string;
  batchSize: string;
  maxJobs: string;
  maxPages: string;
}

function toForm(s: Settings): Form {
  return {
    cvPath: s.cvPath,
    salaryAmount: s.salary.amount ? String(s.salary.amount) : "",
    currency: s.salary.currency,
    countries: s.relocationCountries.join(", "),
    terms: s.preferences.searchTerms.join("\n"),
    notes: s.preferences.notes,
    threshold: String(s.bestThreshold),
    claudeEnabled: s.claude.enabled,
    model: s.claude.model,
    batchSize: String(s.claude.batchSize),
    maxJobs: String(s.claude.maxJobsPerRun),
    maxPages: String(s.sources.maxPagesPerTerm),
  };
}

/** Text that is not a number stays text, so the validator names the field. */
function num(text: string): number | string {
  const t = text.trim().replace(/[\s,_]/g, "");
  if (t === "") return 0;
  const n = Number(t);
  return Number.isFinite(n) ? n : text;
}

function toInput(f: Form, base: Settings): SettingsInput {
  return {
    ...base,
    cvPath: f.cvPath,
    salary: { amount: num(f.salaryAmount) as number, currency: f.currency as Settings["salary"]["currency"] },
    relocationCountries: splitList(f.countries),
    preferences: { searchTerms: splitList(f.terms), notes: f.notes },
    bestThreshold: num(f.threshold) as number,
    claude: {
      enabled: f.claudeEnabled,
      model: f.model as Settings["claude"]["model"],
      batchSize: num(f.batchSize) as number,
      maxJobsPerRun: num(f.maxJobs) as number,
    },
    sources: { ...base.sources, maxPagesPerTerm: num(f.maxPages) as number },
  };
}

interface FieldProps {
  /** The id of the input that the label names. Leave it out when the field has no single input. */
  id?: string;
  label: string;
  hint?: ReactNode;
  issues: string[];
  children: ReactNode;
}

function Field({ id, label, hint, issues, children }: FieldProps) {
  return (
    <div className={`field ${issues.length ? "bad" : ""}`}>
      {id ? (
        <label className="label" htmlFor={id}>
          {label}
        </label>
      ) : (
        <span className="label">{label}</span>
      )}
      {children}
      {issues.map((m) => (
        <span key={m} className="issue">
          {m}
        </span>
      ))}
      {hint ? <span className="hint">{hint}</span> : null}
    </div>
  );
}

export function SettingsView({ state, onState }: Props) {
  const base = state.settings;
  const [form, setForm] = useState<Form | null>(base ? toForm(base) : null);
  const [issues, setIssues] = useState<SettingsIssue[]>([]);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [folderError, setFolderError] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ path: string; data?: CvPreview; error?: string; loading?: boolean } | null>(null);

  useEffect(() => {
    if (base) setForm(toForm(base));
  }, [base]);

  // Show the CV preview for the saved CV when the view opens.
  useEffect(() => {
    if (base?.cvPath) void loadPreview(base.cvPath);
  }, []);

  // After a failed save, show the first wrong field. Advanced settings are in a closed
  // <details>, so open it first. This runs after React has drawn the marked fields.
  useEffect(() => {
    if (!issues.length) return;
    const bad = document.querySelector(".field.bad");
    const details = bad?.closest("details");
    if (details) details.open = true;
    bad?.scrollIntoView({ block: "center" });
  }, [issues]);

  const dirty = useMemo(() => !!(form && base && JSON.stringify(form) !== JSON.stringify(toForm(base))), [form, base]);

  async function loadPreview(path: string) {
    setPreview({ path, loading: true });
    const res = await window.radar.previewCv(path);
    setPreview(res.ok ? { path, data: res.preview } : { path, error: res.error });
  }

  if (!form || !base) {
    return (
      <div className="banner error">
        The app cannot show the settings now. {state.loadError ?? ""} Correct settings.json in the data folder, or select another data
        folder.
      </div>
    );
  }

  const set = <K extends keyof Form>(key: K, value: Form[K]) => {
    setForm({ ...form, [key]: value });
    setSaved(false);
  };
  const issuesFor = (...paths: string[]) =>
    issues.filter((i) => paths.some((p) => i.path === p || i.path.startsWith(`${p}.`))).map((i) => i.message);

  async function save() {
    if (!form || !base) return;
    setBusy(true);
    const res = await window.radar.saveSettings(toInput(form, base));
    setBusy(false);
    if (res.ok) {
      setIssues([]);
      setSaved(true);
      onState(res.state);
    } else {
      setIssues(res.issues);
      setSaved(false);
    }
  }

  async function changeFolder() {
    const path = await window.radar.chooseFolder();
    if (!path) return;
    setFolderError(null);
    const res = await window.radar.setDataFolder(path);
    if (res.ok) onState(res.state);
    else setFolderError(res.error);
  }

  async function chooseCv() {
    const path = await window.radar.chooseCvFile();
    if (!path) return;
    set("cvPath", path);
    await loadPreview(path);
  }

  const general = issuesFor("");

  return (
    <div className="settings">
      <section className="card">
        <h2>Data folder</h2>
        <p className="muted">All data of the app is in this folder: settings.json, jobs.json, runs, exports and logs.</p>
        <div className="path-row">
          <code className="path">{state.dataDir}</code>
          <button onClick={changeFolder}>Change…</button>
          <button onClick={() => window.radar.openDataFolder()}>Open folder</button>
        </div>
        {folderError ? <div className="banner error">{folderError}</div> : null}
      </section>

      <section className="card">
        <h2>CV</h2>
        <p className="muted">
          The app reads the CV from this file at the start of each run. It does not copy the file. Formats: .md, .txt, .tex, .pdf, .docx,
          .json (JSON Resume).
        </p>
        <Field label="CV file" issues={issuesFor("cvPath")}>
          <div className="path-row">
            <code className="path">{form.cvPath || "No CV selected"}</code>
            <button onClick={chooseCv}>Select CV…</button>
          </div>
        </Field>
        {preview && preview.path === form.cvPath ? (
          preview.loading ? (
            <div className="preview muted">Reading the CV…</div>
          ) : preview.error ? (
            <div className="banner error">{preview.error}</div>
          ) : preview.data ? (
            <div className="preview">
              <div className="preview-head">
                Text that Claude gets · {preview.data.format.toUpperCase()} · {preview.data.chars.toLocaleString()} characters
              </div>
              <pre>{preview.data.text}</pre>
            </div>
          ) : null
        ) : null}
      </section>

      <section className="card">
        <h2>Search and scoring</h2>
        <div className="grid2">
          <Field id="salary" label="Salary expectation (per year)" issues={issuesFor("salary")}>
            <div className="row">
              <input id="salary" inputMode="numeric" placeholder="65000" value={form.salaryAmount} onChange={(e) => set("salaryAmount", e.target.value)} />
              <select aria-label="Currency" value={form.currency} onChange={(e) => set("currency", e.target.value)}>
                {CURRENCIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </div>
          </Field>
          <Field
            id="countries" label="Relocation countries"
            hint="2-letter country codes, for example PT, SI. Onsite and hybrid jobs in these countries get the same location points as remote jobs."
            issues={issuesFor("relocationCountries")}
          >
            <input id="countries" placeholder="PT, SI" value={form.countries} onChange={(e) => set("countries", e.target.value)} />
          </Field>
        </div>
        <div className="grid2">
          <Field
            id="terms" label="Search terms"
            hint="One term on each line. The app sends them to the job sites. Empty: the app takes terms from your CV."
            issues={issuesFor("preferences.searchTerms")}
          >
            <textarea id="terms" rows={5} placeholder={"typescript react\nweb3"} value={form.terms} onChange={(e) => set("terms", e.target.value)} />
          </Field>
          <Field id="notes" label="Notes for Claude" hint="What you prefer, in your words. Claude uses this text when it scores jobs." issues={issuesFor("preferences.notes")}>
            <textarea id="notes" rows={5} placeholder="Prefer wallets, SDKs and developer tools." value={form.notes} onChange={(e) => set("notes", e.target.value)} />
          </Field>
        </div>
      </section>

      <details className="card">
        <summary>
          <h2>Advanced</h2>
        </summary>
        <div className="grid3">
          <Field id="threshold" label="Best fit threshold" hint="Score 0–100. Jobs at or above it are Best fit." issues={issuesFor("bestThreshold")}>
            <input id="threshold" inputMode="numeric" value={form.threshold} onChange={(e) => set("threshold", e.target.value)} />
          </Field>
          <Field id="pages" label="Pages for each search term" hint="For each source. More pages give more jobs." issues={issuesFor("sources")}>
            <input id="pages" inputMode="numeric" value={form.maxPages} onChange={(e) => set("maxPages", e.target.value)} />
          </Field>
          <span />
          <Field id="claude" label="Claude score" hint="Off: the free rule score only." issues={issuesFor("claude.enabled")}>
            <span className="check">
              <input id="claude" type="checkbox" checked={form.claudeEnabled} onChange={(e) => set("claudeEnabled", e.target.checked)} /> Use Claude
            </span>
          </Field>
          <Field id="model" label="Claude model" hint="Haiku uses the least of your plan." issues={issuesFor("claude.model")}>
            <select id="model" value={form.model} onChange={(e) => set("model", e.target.value)} disabled={!form.claudeEnabled}>
              {CLAUDE_MODELS.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </Field>
          <span />
          <Field id="batch" label="Jobs in one Claude request" issues={issuesFor("claude.batchSize")}>
            <input id="batch" inputMode="numeric" value={form.batchSize} onChange={(e) => set("batchSize", e.target.value)} disabled={!form.claudeEnabled} />
          </Field>
          <Field id="maxjobs" label="Claude jobs for each run" hint="The other jobs wait for the next run." issues={issuesFor("claude.maxJobsPerRun")}>
            <input id="maxjobs" inputMode="numeric" value={form.maxJobs} onChange={(e) => set("maxJobs", e.target.value)} disabled={!form.claudeEnabled} />
          </Field>
        </div>
      </details>

      <div className="savebar">
        {general.length ? <span className="issue">{general.join(" ")}</span> : null}
        {issues.length && !general.length ? <span className="issue">Correct the marked settings.</span> : null}
        {saved && !dirty ? <span className="ok">Saved.</span> : dirty ? <span className="muted">Not saved</span> : null}
        <button className="primary" disabled={busy || !dirty} onClick={save}>
          Save settings
        </button>
      </div>
    </div>
  );
}
