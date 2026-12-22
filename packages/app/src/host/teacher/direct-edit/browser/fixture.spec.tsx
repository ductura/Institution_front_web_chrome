import "@ductura/ui/fonts.css";
import "@ductura/ui/tokens.css";
import { createRoot } from "react-dom/client";
import TeacherDirectEdit from "../TeacherDirectEdit";
import { ANCHOR } from "../fake-port";
import { teacherEditPort } from "../port";

/**
 * ARH-E6: the direct-edit area with its real port, in the 330 px column it has beside the work on a wide
 * screen and in the full width on a narrow one. The spec answers its requests. Invented text only.
 */
document.documentElement.dataset.theme = "dark";
const layout = `body { margin: 0; background: var(--bg); color: var(--ink); font-family: var(--ff-ui); }
  .frame { box-sizing: border-box; width: 100%; display: grid; gap: 24px; padding: 16px; }
  @media (min-width: 1000px) { .frame { grid-template-columns: minmax(0, 1fr) 330px; } }`;
createRoot(document.getElementById("root")!).render(
  <main className="page" data-role="teacher">
    <style>{layout}</style>
    <div className="frame">
      <article><h1>Ogledni rad</h1><p>Ovo je ogledni dio teksta.</p></article>
      <aside aria-label="Uz rad">
        <TeacherDirectEdit assignmentId="22222222-2222-4222-8222-222222222222" port={teacherEditPort()} segments={[]} anchor={ANCHOR} />
      </aside>
    </div>
  </main>,
);
