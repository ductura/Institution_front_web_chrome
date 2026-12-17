import type { Metadata, Viewport } from "next";
import { ExerciseScripts } from "./ExerciseScripts";
import { BASE_PATH } from "../../src/bases";
import manuscript from "../../../../src/components/editor/layout-prefs/StudentManuscript.module.css";
import "../../../../src/components/editor/experience/work-experience.css";

// Like the host, render per request so Next can attach the middleware nonce
// to the bootstrap scripts. A prerendered document cannot start under strict CSP.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Ogledni diplomski rad · Ductura",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};
export const viewport: Viewport = {
  width: "device-width", initialScale: 1, viewportFit: "cover", interactiveWidget: "resizes-content", themeColor: "#222323",
};

// The exercise has no assignment, journal, or submission endpoint. The document
// and all its local tools have their own tab, separate from the course editor.
export default function ThesisExercise() {
  const assets = `${BASE_PATH}/ogledni-rad`;
  return (
    <>
      {["theme", "editor", "mobile"].map((name) =>
        <link key={name} rel="stylesheet" precedence="exercise" href={`${assets}/${name}.css`} />)}
      <div id="app" data-work-experience="">
        <header id="head"></header>
        <div id="desk">
          <aside id="left" aria-label="Sadržaj i alati rada"></aside>
          <main id="stage" className={manuscript.frame}>
            <div id="tools" role="toolbar" aria-label="Alati za pisanje"></div>
            <div id="scroller" data-work-scroll tabIndex={-1}>
              <article id="paper" className={manuscript.paper}>
                <div id="sadrzaj" tabIndex={-1} />
                <div id="mast"></div>
                <div id="writing" className={manuscript.writing} role="textbox" aria-multiline="true" aria-label="Tekst rada" contentEditable={false} inputMode="text" spellCheck={true} autoCapitalize="sentences"></div>
                <div id="pins"></div>
                <div id="tail"></div>
              </article>
            </div>
            <div id="bottom"></div>
            <div id="bubble" hidden></div>
          </main>
          <button id="veil" aria-label="Zatvori ploču" data-act="hide" tabIndex={-1} hidden></button>
          <aside id="right" aria-label="Alati uz tekst"></aside>
        </div>
        <nav id="dock" aria-label="Brzi alati"></nav>
      </div>
      <dialog id="modal" aria-labelledby="modalHeading"></dialog>
      <div id="toast" role="status"></div>
      <div id="printRoot"></div>
      <input type="file" id="importDoc" accept=".docx,.txt,.md" hidden />
      <input type="file" id="uploadImage" accept="image/png,image/jpeg,image/webp" hidden />
      <input type="file" id="uploadBib" accept=".bib,.ris,.csv,.txt" hidden />
      <noscript>Uključi JavaScript za pisanje i lokalno spremanje.</noscript>
      <ExerciseScripts assets={assets} />
    </>
  );
}
