"use client";

import { useId } from "react";

import { editorPanelLayoutsHr as t } from "../../../lib/i18n/messages.hr";

import sheet from "../EditorPage.module.css";
import manuscript from "./StudentManuscript.module.css";
import "../experience/work-experience.css";

export type StudentByline = {
  kind?: string | null;
  author?: string | null;
  institution?: string | null;
  course?: string | null;
};

/** The same cover before and after Start. A fragment keeps the direct h1 used by PagedSheet. */
export function StudentMasthead({ title, kind, author, institution, course }: StudentByline & { title: string }) {
  return <>
    <div className={manuscript.mast}>
      <Engraving />
      <span className={manuscript.kind}>{kind?.trim() || t.groups.work}</span>
    </div>
    <h1 className={sheet.title} data-work-title>{title}</h1>
    <div className={manuscript.byline}>
      {author && <span>{author}</span>}
      {institution && <span>{institution}</span>}
      {!author && course && <span>{course}</span>}
    </div>
  </>;
}

// The original Ductura_Student ornament, drawn once. The paths never enter the editor.
const waves = Array.from({ length: 34 }, (_, index) => {
  const t = index / 33;
  return <path key={index} d={`M-10 ${142 + t * 10}C85 ${112 + t * 77} 135 ${25 + t * 99} 224 ${61 + t * 39}S350 ${14 + t * 144} 434 ${-32 + t * 120}`} />;
});
const wing = "M-25 -9 Q-9 -10 0 1 Q9 -10 25 -11 Q9 -6 0 6 Q-9 -5 -25 -9Z";

function Engraving() {
  const paint = useId();
  return <svg className={manuscript.engraving} aria-hidden="true" focusable="false" viewBox="0 0 405 165" preserveAspectRatio="xMaxYMin slice">
    <defs>
      <linearGradient id={paint}>
        <stop stopColor="currentColor" stopOpacity="0" />
        <stop offset=".47" stopColor="currentColor" stopOpacity=".48" />
        <stop offset="1" stopColor="currentColor" stopOpacity=".96" />
      </linearGradient>
    </defs>
    <g stroke={`url(#${paint})`} strokeWidth=".67" fill="none">{waves}</g>
    <g fill="currentColor">
      <path d={wing} transform="translate(295 48) rotate(-15) scale(.65)" />
      <path d={wing} transform="translate(258 30) rotate(4) scale(.43)" />
      <path d={wing} transform="translate(316 19) rotate(-4) scale(.32)" />
    </g>
  </svg>;
}
