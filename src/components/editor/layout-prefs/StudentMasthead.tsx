"use client";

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
