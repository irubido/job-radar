# Job Radar: development plan

Version 4.1 · 22 Dec 2026 · Written in Simplified Technical English (about 80% of ASD-STE100).

**Status:** Pivot to a local desktop app (Electron). Plan v3.3 (GitHub Actions, email, secrets) is replaced. **Phase 0 is done (22 Dec 2026).** Next: Phase 1.

## 1. Purpose

Job Radar is a desktop app. When the user clicks **Find new jobs**, it gets jobs from job sources, scores each job against the user's CV with Claude, and shows the result in two groups: **Best fit** and **Possible fit**.

The user marks a job as **Applied** with a checkmark. The app saves the checkmark. Later runs know that job and do not show it as new again.

Each run shows only the jobs that are new or changed since the last run.

The app also records the skills that each job asks for. A Skill gaps view shows the skills that are not in the CV.

**Open code:** the repository is public so that the code is transparent. Anyone can use the app with their own CV, settings and Claude login.

## 2. Rules for the tool

1. The app does not delete a job. It only sorts and labels jobs. The user can hide a job ("Not relevant"), and a filter can show hidden jobs again.
2. The app has no hard gates. Location, seniority, role type, pay and job age do not remove a job.
3. All remote jobs are valid. The remote area does not lower the score. The app shows the remote area as a label.
4. Onsite and hybrid jobs stay in the results. A job in a relocation country gets the same location points as a remote job.
5. Red flags are warnings only. A warning does not change the score or the group.
6. The app does not check jobs for malware. The user decides if a job is valid.
7. **Manual trigger only.** The app runs only when the user clicks Find new jobs. There is no schedule, no background job and no email.
8. The app costs nothing more than the user's Claude plan.
9. **All data stays on the user's computer**, in a data folder that the user selects. The app sends data out only to job sources (search terms) and to Claude (CV text and job text). No telemetry.
10. The app uses the CV as it is. It does not remove any part of it.
11. **Applied is final.** A job with the Applied checkmark never comes back as new. The same is true for a job marked Not relevant.
12. **Everything is documented:** the plan, a decision log (section 14), a run log in the app, and comments in the code where the reason is not clear.

## 3. Decisions (4 Dec 2026, v4)

| # | Decision | Value |
|---|---|---|
| 1 | App type | Electron desktop app. TypeScript in all parts. React for the user interface. |
| 2 | Trigger | Manual only: the **Find new jobs** button. No cron, no GitHub Actions run. |
| 3 | Repository | One public repository `job-radar`. It has no personal data. |
| 4 | Data | A local folder that the user selects at first start (Settings can change it). Default: the Electron user data folder. |
| 5 | Claude | The user's own Claude login on this computer (Claude Agent SDK, plan sign-in). No API key. |
| 6 | Applied | A checkmark on each job. The app saves the date. Later runs skip the job. |
| 7 | Output | Inside the app only. Export to HTML or JSON is optional. No email. |
| 8 | Existing data | Import the 81 seen jobs and the 3 applications from the manual workflow (section 9, Phase 1). |
| 9 | Platform | Windows first (the owner's computer). macOS and Linux builds are possible later. |

## 4. Cost

### 4.1 Claude: the user's plan

The app uses the Claude Agent SDK in the Electron main process. The SDK uses the Claude login on the computer (the same login as Claude Code). The user signs in one time: run `claude` in a terminal and follow the sign-in steps.

The Anthropic help article (page dated 30 Oct 2026) says this: when you sign in with your Claude plan, the Agent SDK and `claude -p` use your plan usage limits. They do not use API credits.

Result: Job Radar uses the same limits as the user's chat and Claude Code.

If the SDK cannot sign in, the app uses the rule score only and shows a banner: "Claude not available: rule score only". The run still finishes.

### 4.2 Controls that keep plan usage low

- Use the Haiku model (setting).
- Send 15 jobs in one request.
- Score only new jobs. Score each job one time only.
- Claude scores 60 jobs or fewer in each run (setting `claude.maxJobsPerRun`). The other jobs get a rule score now and go into a queue. The next run scores the queue first.
- The user decides when a run happens, so the user controls the usage.
- Do not enable "extra usage" in the Claude settings. Then Claude cannot charge more than the plan.

### 4.3 Other costs

| Item | Cost | Note |
|---|---|---|
| Job sources | $0 | Free APIs, RSS feeds and public job boards only. |
| Exchange rates | $0 | European Central Bank daily rates. |
| GitHub | $0 | Public repository. CI runs the tests only. |
| Code signing | $0 | Not used at first. Windows shows a "SmartScreen" warning for an unsigned app. |

## 5. How the app works

```
User clicks "Find new jobs"
 1 settings    read settings.json and the CV file from the data folder
 2 state       read jobs.json (all known jobs and their status)
 3 fetch       get jobs from each source with the search terms (sources run in parallel)
 4 normalize   change each job to one Job format
 5 dedupe      keep one record for each job; keep all its source links
 6 delta       compare with the state: new jobs; known jobs whose group goes up
 7 rule score  free; always runs
 8 AI score    Claude (Haiku); batches; queue first, then new jobs
 9 sort        Best fit / Possible fit; labels and warnings
10 save        write jobs.json and runs/<run-id>.json
11 show        the Results view opens with the new and changed jobs
```

The user sees the progress of each step and each source. A source error does not stop the run.

### 5.1 Main process and renderer

- **Main process (Node):** sources, dedupe, delta, scoring, Claude calls, file access. All network and file work runs here.
- **Preload:** a small typed bridge (`window.radar`) with a fixed list of functions. No Node access in the renderer.
- **Renderer (React):** the views in section 6. It calls the bridge and shows the data.
- Security: `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, and a strict Content Security Policy. External links open in the system browser.

### 5.2 Search scope

The app sends search terms to each source. This is the search. It is not a filter.

- If the user sets search terms in Settings, the app uses them.
- If not, the app takes the terms from the CV (known skills and job titles).

Each term gets a page limit for each source (setting `sources.maxPagesPerTerm`, default 3). The manual test run showed that a broad term like "typescript react" can return more than 2,000 jobs.

### 5.3 Score

Each job gets a score from 0 to 100.

| Factor | Max points | Full points when |
|---|---|---|
| Skills match | 30 | The main skills of the job are in the CV |
| Preferences match | 20 | The job matches the search terms and the preference notes |
| Location | 15 | Remote in any area, or onsite/hybrid in a relocation country. Other onsite/hybrid: 3 |
| Seniority | 10 | Senior 10 · Mid 8 · Lead 8 · Staff 6 · Manager/Director 4 · Entry/Intern 3 |
| Pay | 10 | Midpoint at the salary expectation or more, after conversion. Lower: in proportion. Not listed: 5 |
| Engagement | 5 | Contractor, B2B or EOR possible: 5. Other or unknown: 3 |
| Company | 5 | Known product or brand 4–5. Recruiter listing or unknown 2 |
| Recency | 5 | Posted ≤ 3 days 5 · ≤ 7 days 2 · older 0 · no date 3 |

The rule score uses parsed fields and keywords. Claude gives Skills and Preferences from the full job text, a short reason, the requirements and warnings. When both exist, the app shows the Claude score.

### 5.4 Groups, labels and warnings

- **Best fit:** score at or above `bestThreshold` (default 70).
- **Possible fit:** all other jobs.

**Labels** (they do not change the score):
- Remote area, for example "Remote: US only" or "Remote: Europe". From the manual test run: most Best fit jobs were remote in one country only.
- "Part time" and "Contract".
- "Relocation country" for onsite/hybrid jobs in a relocation country.

**Warnings** (they do not change the score):
- Contact only through Telegram, Discord or WhatsApp.
- The recruiter uses a free email address.
- The job asks for a payment.
- The job is not on the company website or job board.
- The pay is much higher than the market, and the company description is vague.

### 5.5 Job status

| Status | Set by | Effect |
|---|---|---|
| `new` | A run | Shown in the Results of that run |
| `seen` | Automatic, after the run | Not shown as new again. Visible in All jobs. |
| `applied` | The user (checkmark) | Never shown as new again. Shown in Applications with the date. |
| `not_relevant` | The user (button), optional reason | Never shown as new again. Hidden from All jobs unless the filter shows it. |
| `closed` | A run (no source shows the job now) | Kept in the state with the date. |

The user can remove the Applied checkmark. Then the status goes back to `seen`.

**Score updated:** a `seen` job that Claude scores later (from the queue) and that moves from Possible fit to Best fit shows again in the Results, in the section "Score updated". A job with status `applied` or `not_relevant` never shows again.

### 5.6 Gap tracking

Claude lists the requirements of each job (must or nice). For each requirement, it records if the CV shows it, and maps it to a skill key (a skill inventory file).

The Skill gaps view shows the requirements that the CV does not show, sorted by how many jobs ask for them (last 30 days and all time), and the new or rising skills.

**Export:** a button writes `gaps-YYYY-MM-DD.json`. The user can use this file to track skill gaps over time.

## 6. Views

| View | Content |
|---|---|
| **Results** | The latest run: Best fit cards (score, reason, labels, warnings, link), Possible fit list, Score updated, source summary. Each job has the Applied checkmark and a Not relevant button. |
| **All jobs** | Every job in the state. Search, filters (group, status, source, label, date), sort. The same checkmark and button. |
| **Applications** | Jobs with Applied, with the date and an optional note. Later: link to the company folder, the cover letter and the job summary. |
| **Skill gaps** | Section 5.6. Export button. |
| **Runs** | The run log: date, duration, jobs per source, errors, new jobs, Best fit, Possible fit, score mode, Claude batches. |
| **Settings** | Data folder, CV file, salary, relocation countries, search terms, preferences, threshold, Claude settings, source settings. |

A job card shows: title, company, score, group, labels, warnings, location text, pay, posted date, sources, reason (Claude), requirements and the factor points (on click).

## 7. Settings and data

### 7.1 The data folder

The user selects the data folder at first start. Settings can change it. The app remembers the path in the Electron user data folder.

```
<data folder>/
  settings.json        the user settings (section 7.2)
  jobs.json            all jobs and their status (the state)
  runs/
    <run-id>.json      one file for each run: counts, errors, the IDs of new and changed jobs
  exports/             HTML and JSON exports
  logs/
    radar.log          technical log (no CV text, no job text)
```

All files are plain JSON, so the user can read them and keep a backup. The app writes each file to a temporary file first and then renames it, so a crash cannot leave a broken file.

### 7.2 `settings.json`

```json
{
  "cvPath": "C:/path/to/cv.pdf",
  "salary": { "amount": 65000, "currency": "EUR" },
  "relocationCountries": ["AA", "BB"],
  "preferences": {
    "searchTerms": ["typescript", "react", "web3", "wallet"],
    "notes": "Prefer wallets, SDKs and developer tools."
  },
  "bestThreshold": 70,
  "claude": { "enabled": true, "model": "haiku", "batchSize": 15, "maxJobsPerRun": 60 },
  "sources": { "maxPagesPerTerm": 3, "disabled": [] }
}
```

The app validates the settings with zod. An error shows the name of the setting.

### 7.3 The CV

**Formats:** `.md`, `.txt`, `.tex`, `.pdf`, `.docx`, `.json` (JSON Resume). The app converts the file to plain text at the start of each run (the Phase 0 converters). Settings shows a preview of the text.

The CV stays where the user keeps it. The app reads it. It does not copy it.

A scanned PDF (image only) has no text. Settings shows an error and asks for another format.

### 7.4 `jobs.json`

One record for each job: ID, source IDs and links, company + title hash, title, company, location text, remote area, type, level, pay, posted date, first seen, last seen, rule score, Claude score and reason, factor points, labels, warnings, requirements, group, the group the user saw, status, applied date, note.

The state removes `seen` and `closed` jobs after 120 days. It keeps `applied` and `not_relevant` jobs always.

## 8. Sources

| Source | Method | Notes from the manual test run (4 Dec 2026) |
|---|---|---|
| Himalayas | JSON API, pages | The best source. Location text is a country restriction for remote work. |
| Remote OK | JSON API, tags | Few jobs. Some are months old. |
| CryptoJobsList | RSS | No date in the items. Mostly non-engineering jobs. |
| We Work Remotely | RSS | The full-stack feed gave non-programming jobs. Find the correct feed. |
| ECB | XML | EUR/USD and other rates. |

Phase 4 adds: cryptocurrencyjobs.co, Remotive, the Hacker News "Who is hiring?" thread, and a company watchlist (Greenhouse, Lever, Ashby).

Rules for sources: use APIs, RSS and public ATS endpoints only. Do not scrape LinkedIn. Send a clear User-Agent. Do not send more than one request each second to one host.

## 9. Development phases

Each phase has tasks and a "Done when" check. Do the phases in sequence.

### Phase 0: Rework and app shell (2 days) · done 22 Dec 2026

1. Remove the GitHub Actions parts: `daily.yml`, the setup command, `gh` code, SMTP mailer, secrets loader and state encryption. Keep `test.yml` (CI tests).
2. Keep and adapt: CV converters, types, the zod settings schema (section 7.2), logging rules.
3. Add the Electron app with electron-vite: main, preload (typed bridge) and renderer (React).
4. First start: select the data folder. Settings view: CV file with text preview, salary, countries, search terms, notes.
5. Save and load `settings.json` with atomic writes.

**Done when:** the app opens on Windows, the user selects the data folder and the CV, the CV preview shows, and the settings stay after a restart. `pnpm test` passes.

**Result:** 37 unit tests and an E2E smoke test pass (Playwright drives the built app on Linux: first start, page isolation, CV preview, a wrong setting, a good save, a restart). A first run on Windows (`pnpm dev`) is still to do. Code layout: `docs/architecture.md`.

### Phase 1: Sources, state, delta and import (2 days)

1. Write the sources Himalayas (pages, page limit), Remote OK, CryptoJobsList and We Work Remotely.
2. Normalize, dedupe (source ID or canonical URL; company + title hash) and merge source links.
3. Write `jobs.json` and `runs/<run-id>.json`. Write the delta step (section 5.5).
4. The Find new jobs button with progress for each source.
5. **Import:** read the Markdown tables of the manual workflow (seen jobs, applications) into `jobs.json`. Jobs keep their status. Applied jobs get the status `applied`.
6. Record one response from each source as a test fixture.

**Done when:** a run finds jobs and saves them. A second run directly after it finds 0 new jobs. The 81 imported jobs and the 3 applications do not show as new.

### Phase 2: Rule score and the main views (2 days)

1. Write the rule score (section 5.3) and the ECB rates.
2. Labels and warnings (section 5.4).
3. Results, All jobs and Applications views. The Applied checkmark and the Not relevant button save at once.
4. Runs view.

**Done when:** a run shows Best fit and Possible fit. A job with the Applied checkmark is in Applications, and the next run does not show it as new. The app works without Claude.

This phase gives a working tool at $0, without Claude.

### Phase 3: Claude score (1–2 days)

1. Call Claude through the Agent SDK in the main process, with the CV and the preferences. Batches of 15. Output in JSON.
2. Validate the output with zod. If it is not valid, try one more time. Then use the rule score.
3. Obey `maxJobsPerRun`. Put the other jobs in the queue. Score the queue first in the next run.
4. Show the reason, the requirements and the warnings from Claude. Show "Score updated" jobs.
5. Show a banner when Claude is not available.

**Done when:** new jobs show a Claude score and a reason. Without a Claude login, the run finishes with the rule score and the banner.

### Phase 4: More sources (1–2 days)

1. Add cryptocurrencyjobs.co, Remotive, the Hacker News thread and the company watchlist.
2. Health check: the Runs view marks a source that gave 0 jobs in two runs.

**Done when:** all sources run, and a source error does not stop the other sources.

### Phase 5: Skill gaps (1 day)

1. Count the requirements that the CV does not show (must = 2 points, nice = 1 point; last 30 days and all time; new and rising skills).
2. Skill gaps view and the JSON export.

**Done when:** the view shows the top 15 gaps, and the export file opens.

### Phase 6: Package and release (1 day)

1. Build a Windows installer with electron-builder.
2. GitHub Release with the installer (manual release, from a tag).
3. README: install, first start, Claude sign-in, data folder, privacy.

**Done when:** the owner installs the app from the release and runs it without the dev tools.

### Phase 7: Feedback and tuning (later)

1. Use Applied and Not relevant (with reasons) as examples in the Claude prompt.
2. Change the weights and the threshold from the results.
3. Optional: link Applications to the company folders in the Job hunt folder (summary, cover letter, PDF).

Total time: about 10–12 working days.

## 10. Tests

- **Unit tests (Vitest):** settings, CV converters, each source parser with fixtures, normalize, dedupe, delta, rule score, labels, the import from Markdown, atomic writes.
- **Contract tests:** the zod schema of the Claude output.
- **UI tests:** React Testing Library for the job card and the checkmark.
- **End-to-end (later):** Playwright with Electron: first start, a run with recorded fixtures, the checkmark.
- **CI:** the tests run on each push in GitHub Actions. They need no secrets and no network.

## 11. Code from Phase 0 (v3)

| Part | Action |
|---|---|
| `packages/cv` (converters) | Keep ✅ |
| `packages/core/types.ts` | Keep and extend (status, labels, requirements) ✅ |
| `packages/core/config.ts` | Replaced by `settings.ts` (`settings.json`) ✅ |
| `packages/core/log.ts` | Keep (counts only, no personal data) ✅ |
| `packages/core/state-crypto.ts` | Removed ✅ |
| `packages/report` (SMTP, test email) | Removed ✅. Phase 2 writes new HTML helpers for the export. |
| `apps/cli` (setup, `gh`, secrets) | Removed ✅ |
| `.github/workflows/daily.yml` | Removed ✅ |
| `.github/workflows/test.yml` | Keep. Now also runs the build. ✅ |

## 12. Public repository safety

1. The repository has no personal data: no CV, no settings, no job data. `.gitignore` blocks CV files, `settings.json`, `jobs.json` and data folders.
2. Test fixtures are real public job ads only. Test CVs are invented.
3. The app has no telemetry and no update server.
4. Logs show counts only. They do not contain CV text, job text or Claude reasons.

## 13. Risks and controls

| Risk | Control |
|---|---|
| The plan limit stops Claude | Rule score; queue; 60 jobs per run; Haiku; the user decides when to run |
| Claude is not signed in on the computer | Banner; rule score only; README tells how to sign in |
| A source changes its format | Fixtures; health check; the other sources continue |
| Too many Possible fit jobs | Page limit for each term; search terms; filters |
| A broken data file | Atomic writes; plain JSON; the user can keep a backup |
| Native modules in Electron | None used (JSON files, no SQLite) |
| Windows SmartScreen warning | Explain in the README. Code signing is optional later. |
| A site does not allow automated access | APIs, RSS and public ATS endpoints only; rate limit; no LinkedIn scraping |

## 14. Decision log

| Date | Decision | Reason |
|---|---|---|
| 4 Dec 2026 | Global market only | The owner follows the local market separately. |
| 4 Dec 2026 | No hard gates; warnings only; all remote jobs valid | Gates can hide good jobs. The user decides. |
| 4 Dec 2026 | Use the Claude plan, no API key | No cost above the plan. |
| 4 Dec 2026 | One public repository | Transparency. Two repositories are bad UX. |
| 4 Dec 2026 | Two runs each day, delta email (v3.3) | From roledar and jobhunt. **Replaced by v4.** |
| 4 Dec 2026 | Keep the name Job Radar | — |
| 4 Dec 2026 | Manual workflow in the claude.ai project for now | Get value before the code is ready. |
| 4 Dec 2026 | **Pivot to a local Electron app, manual trigger** (v4) | No cron needed. The owner wants a new list only on request. Electron is the most representative form for a public project. |
| 4 Dec 2026 | Applied checkmark saved by the app | Later runs must know which jobs the user applied to. |
| 4 Dec 2026 | Data in a local folder that the user selects | Data stays on the computer. The repository stays free of personal data. |
| 4 Dec 2026 | Claude through the Agent SDK with plan sign-in | Plan limits, no API key, works in the Electron main process. |
| 22 Dec 2026 | electron-vite 6, Vite 8, React 19, Electron 45 | Current versions at the start of the build. electron-vite gives main, preload and renderer builds and hot reload. |
| 22 Dec 2026 | Preload builds as CommonJS | A sandboxed preload must be CommonJS. The desktop package is CommonJS, so main can use `__dirname`. |
| 22 Dec 2026 | Strict CSP only in the built app | The dev server needs inline scripts and a WebSocket for hot reload. |
| 22 Dec 2026 | The renderer imports `@job-radar/core/settings` only | That file uses zod only. The main entry of core has file code that cannot run in the page. |
| 22 Dec 2026 | Settings can be saved incomplete; the run needs CV and salary | The user can save step by step. The Find new jobs button stays off until `missingForRun()` is empty. |
| 22 Dec 2026 | Moving to an empty data folder copies the settings | The user does not lose settings when changing the folder. A folder with `settings.json` loads its own settings. |
| 22 Dec 2026 | Claude model is a setting (haiku, sonnet, opus); default haiku | Haiku uses the least plan usage. The user can choose a better model. |
| 22 Dec 2026 | E2E smoke test with Playwright and a test-only `JOB_RADAR_USER_DATA` variable | The test drives the real app with an empty, temporary user data folder and never touches real data. |
| 22 Dec 2026 | The `dev`, `start` and `e2e` scripts run `install-electron` first | Electron 45 does not download its binary during `pnpm install`. CI does not start Electron, so it does not download it. |

## Sources

- [Use the Claude Agent SDK with your Claude plan (Anthropic help center, 30 Oct 2026)](https://support.claude.com/en/articles/15036540)
- [Electron security checklist](https://www.electronjs.org/docs/latest/tutorial/security)
- [electron-vite](https://electron-vite.org/)
- [electron-builder](https://www.electron.build/)
- Source notes: the manual test run (4 Dec 2026)
