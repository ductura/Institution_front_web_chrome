// Device-only test. Use the real settings form and account adapter with an in-memory inbox.
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { NotificationSettingsForm } from "../../src/host/shell/notifications/NotificationSettingsForm";
import { StudentMutes, muteQueue } from "../../src/host/shell/notifications/student-settings";
import type { InboxTransport } from "../../src/host/shell/notifications/inbox";
import "@ductura/ui/tokens.css";

let kinds: readonly string[] = ["deadline_reminder"];
let fail = true;
const queue = muteQueue();
const unused = async () => ({ ok: false as const, status: 503 });
const inbox: InboxTransport = {
  list: unused, markRead: unused,
  mutedKinds: async () => ({ ok: true, body: { kinds } }),
  setMutedKinds: async next => {
    if (fail) { fail = false; return unused(); }
    if (!next.includes("deadline_reminder")) return unused();
    kinds = [...next];
    return { ok: true, body: { kinds } };
  },
};

function Settings() {
  const [revision, reopen] = useState(0);
  return <StudentMutes value={queue}>
    <main style={{ padding: 16, maxWidth: 450, margin: "auto" }}>
      <button id="reopen" type="button" onClick={() => reopen(n => n + 1)}>Ponovno otvori</button>
      <section key={revision} data-revision={revision}>
        <NotificationSettingsForm studentInbox={inbox} />
      </section>
    </main>
  </StudentMutes>;
}
createRoot(document.getElementById("app")!).render(<Settings />);
