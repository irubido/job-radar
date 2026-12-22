# Job Radar

Job Radar is a desktop app that finds remote jobs for you. Click **Find new jobs**. The app gets jobs from job sites, scores each job against your CV with Claude, and shows you the new jobs in two groups: **Best fit** and **Possible fit**.

Mark a job with the **Applied** checkmark. The app saves it. Later runs do not show that job as new again.

You can use it with your own CV, settings and Claude login.

- **It does not remove jobs.** It only sorts and labels them. You decide.
- **It runs only when you click.** No schedule, no background jobs, no email.
- **No extra cost.** Claude scoring uses your own Claude plan login, not an API key. Without Claude, a free rule score runs.
- **Your data stays on your computer**, in a folder that you select. No telemetry.

**Status:** Phase 0 is done: the app opens, you select the data folder and your CV, and you save your settings. The job search comes in Phase 1. See [`docs/plan.md`](docs/plan.md).

## How it works

1. **Fetch:** the app gets jobs from Himalayas, Remote OK, CryptoJobsList and We Work Remotely (more sources later). It uses your search terms, or terms from your CV.
2. **Dedupe and compare:** it merges the same job from different sites and compares it with the jobs it already knows.
3. **Score:** each new job gets a score from 0 to 100 (skills, preferences, location, seniority, pay, engagement, company, recency). Claude reads the full job text and gives a reason. A rule score is the fallback.
4. **Show:** Best fit (score 70 or more) and Possible fit, with labels such as "Remote: US only" or "Part time", and warnings for red flags. Labels and warnings never change the score.
5. **You act:** open the job, mark it **Applied** or **Not relevant**. The app remembers.

The app also records what each job asks for. The **Skill gaps** view shows the skills that jobs want and your CV does not show.

## Requirements

- Windows (macOS and Linux later)
- A Claude plan (Pro or higher) and a Claude login on the computer: install Claude Code and run `claude` one time to sign in. Without it, the app uses the rule score only.
- Your CV as `.md`, `.txt`, `.tex`, `.pdf` (with text, not a scan), `.docx` or `.json` (JSON Resume)

## Where your data goes

Everything is in the data folder that you select at first start:

| File | Content |
|---|---|
| `settings.json` | Your settings: CV path, salary, relocation countries, search terms, preferences |
| `jobs.json` | All jobs the app found, with their scores and status (seen, applied, not relevant) |
| `runs/` | One file for each run |
| `exports/` | HTML and JSON exports |

All files are plain JSON. Keep a backup if you want. The app reads your CV from where you keep it. It does not copy it.

Data leaves your computer only in two ways: search terms go to the job sites, and your CV text and the job text go to Claude for scoring.

## Development

Requirements: Node.js 22 and pnpm 10.

```sh
pnpm install
pnpm dev         # start the app with hot reload (the first start downloads Electron)
pnpm check       # typecheck + unit tests
pnpm test:e2e    # build, then drive the real app with Playwright
pnpm build       # build to apps/desktop/out
```

How the code is organized: [`docs/architecture.md`](docs/architecture.md). The plan, the phases and the decision log: [`docs/plan.md`](docs/plan.md).

## Rules for this public repository

- No personal data in code, tests, fixtures, docs or commits.
- Test CVs are invented. Fixtures are public job ads.
- Logs contain counts only, never CV text, job text or settings values.
