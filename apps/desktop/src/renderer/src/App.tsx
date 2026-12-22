import { useCallback, useEffect, useState } from "react";
import type { AppState } from "../../shared/api";
import { FirstStart } from "./views/FirstStart";
import { Placeholder } from "./views/Placeholder";
import { SettingsView } from "./views/Settings";

export type ViewId = "results" | "jobs" | "applications" | "gaps" | "runs" | "settings";

const NAV: { id: ViewId; label: string }[] = [
  { id: "results", label: "Results" },
  { id: "jobs", label: "All jobs" },
  { id: "applications", label: "Applications" },
  { id: "gaps", label: "Skill gaps" },
  { id: "runs", label: "Runs" },
  { id: "settings", label: "Settings" },
];

export function App() {
  const [state, setState] = useState<AppState | null>(null);
  const [view, setView] = useState<ViewId>("results");

  const refresh = useCallback(async () => setState(await window.radar.getState()), []);
  useEffect(() => {
    void refresh();
  }, [refresh]);

  if (!state) return <div className="loading">Loading…</div>;

  if (!state.dataDir) {
    return (
      <FirstStart
        defaultDataDir={state.defaultDataDir}
        onDone={(next) => {
          setState(next);
          setView("settings");
        }}
      />
    );
  }

  const ready = state.missing.length === 0 && !state.loadError;

  return (
    <div className="shell">
      <aside className="side">
        <div className="brand">
          Job Radar
          <small>v{state.version}</small>
        </div>
        <nav>
          {NAV.map((n) => (
            <button key={n.id} className={view === n.id ? "on" : ""} onClick={() => setView(n.id)}>
              {n.label}
              {n.id === "settings" && !ready ? <span className="dot" title="Settings need your attention" /> : null}
            </button>
          ))}
        </nav>
      </aside>
      <main className="main">
        <header className="top">
          <h1>{NAV.find((n) => n.id === view)?.label}</h1>
          <button
            className="primary"
            disabled
            title={ready ? "The job search comes in Phase 1." : "Complete the settings first."}
          >
            Find new jobs
          </button>
        </header>

        {state.loadError ? (
          <div className="banner error">
            The app cannot read settings.json: {state.loadError}. Correct the file, or save the settings again in Settings.
          </div>
        ) : !ready && view !== "settings" ? (
          <div className="banner">
            Complete your settings before the first run: {state.missing.map((m) => m.message).join(", ")}.{" "}
            <button className="link" onClick={() => setView("settings")}>
              Open Settings
            </button>
          </div>
        ) : null}

        <section className="content">
          {view === "settings" ? (
            <SettingsView state={state} onState={setState} />
          ) : (
            <Placeholder view={view} />
          )}
        </section>
      </main>
    </div>
  );
}
