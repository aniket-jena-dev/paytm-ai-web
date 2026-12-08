"use client";

import { CircleAlert } from "lucide-react";

export default function WorkspaceError({ retry }: { retry: () => void }) {
  return (
    <section className="empty-panel">
      <span className="empty-icon"><CircleAlert size={24} /></span>
      <h2>Workspace data could not load</h2>
      <p>Retry to reconnect and load the page.</p>
      <button className="primary-button" onClick={retry}>Try again</button>
    </section>
  );
}
