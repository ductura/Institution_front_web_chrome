// The same sheets, in the same order, as the app's root layout, so the ground is the app's own.
import "@ductura/ui/fonts.css";
import "@ductura/ui/tokens.css";
import "@ductura/ui/reading-font.css";
import "../../../settings/display/appearance-settings.css";
import { createRoot } from "react-dom/client";
import frame from "../../n06/frame.module.css";
import TeacherDirectEdit from "../TeacherDirectEdit";
import { ANCHOR } from "../fake-port";
import { teacherEditPort } from "../port";

/**
 * ARH-E6: the direct-edit area with its real port, in the work page's own frame: the 330 px column beside the
 * work on a wide screen, the full width on a narrow one. The spec answers its requests. Invented text only.
 */
// The attributes the app sets by default (Appearance).
Object.assign(document.documentElement.dataset, { theme: "dark", look: "Original", face: "Ductura", surface: "normal", animation: "normal", textSize: "100" });
createRoot(document.getElementById("root")!).render(
  <main className="page" data-role="teacher" style={{ padding: 16 }}>
    <div className={frame.two}>
      <article className={frame.main}><h1>Ogledni rad</h1><p>Ovo je ogledni dio teksta.</p></article>
      <aside className={frame.aside} aria-label="Uz rad">
        <TeacherDirectEdit assignmentId="22222222-2222-4222-8222-222222222222" port={teacherEditPort()} segments={[]} anchor={ANCHOR} />
      </aside>
    </div>
  </main>,
);
