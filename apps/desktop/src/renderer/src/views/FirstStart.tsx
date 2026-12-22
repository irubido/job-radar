import { useState } from "react";
import type { AppState } from "../../../shared/api";

interface Props {
  defaultDataDir: string;
  onDone(state: AppState): void;
}

export function FirstStart({ defaultDataDir, onDone }: Props) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function use(path: string | null) {
    if (!path) return;
    setBusy(true);
    setError(null);
    const res = await window.radar.setDataFolder(path);
    setBusy(false);
    if (res.ok) onDone(res.state);
    else setError(res.error);
  }

  return (
    <div className="first">
      <div className="first-card">
        <h1>Welcome to Job Radar</h1>
        <p>
          Job Radar keeps all its data in one folder on this computer: your settings, the jobs that it finds, and your{" "}
          <b>Applied</b> checkmarks. Nothing goes to a server.
        </p>
        <p>Select the data folder. You can select an empty folder or a folder that Job Radar used before.</p>
        <div className="actions">
          <button className="primary" disabled={busy} onClick={async () => use(await window.radar.chooseFolder())}>
            Select folder…
          </button>
          <button disabled={busy} onClick={() => use(defaultDataDir)}>
            Use the default folder
          </button>
        </div>
        <p className="hint">
          Default folder: <code>{defaultDataDir}</code>
        </p>
        {error ? <div className="banner error">{error}</div> : null}
      </div>
    </div>
  );
}
