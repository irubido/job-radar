import type { ViewId } from "../App";

const TEXT: Record<Exclude<ViewId, "settings">, { phase: number; body: string }> = {
  results: {
    phase: 2,
    body: "This view will show the new jobs of the last run: Best fit cards first, then Possible fit. Each job will have the Applied checkmark and a Not relevant button.",
  },
  jobs: {
    phase: 2,
    body: "This view will show every job that the app knows, with search and filters for group, status, source and label.",
  },
  applications: {
    phase: 2,
    body: "This view will show the jobs that you marked Applied, with the date and a note.",
  },
  gaps: {
    phase: 5,
    body: "This view will show the skills that jobs ask for and your CV does not show, with an export to JSON.",
  },
  runs: {
    phase: 2,
    body: "This view will show the run log: date, duration, jobs for each source, errors and the score mode.",
  },
};

export function Placeholder({ view }: { view: Exclude<ViewId, "settings"> }) {
  const t = TEXT[view];
  return (
    <div className="empty">
      <span className="phase">Phase {t.phase}</span>
      <p>{t.body}</p>
    </div>
  );
}
