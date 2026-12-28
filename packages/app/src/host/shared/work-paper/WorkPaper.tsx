"use client";

// A work, or two of its versions in one, on the editor's paper: for any screen or window that shows a work only to be read.
// The band between two pages takes the colour the place gives it as `--ground`.
import { type ComponentProps } from "react";

import manuscript from "@/components/editor/layout-prefs/StudentManuscript.module.css";

import type { MergedVersions } from "./merge-versions";
import { PaperSheet } from "./PaperSheet";
import paper from "./Paper.module.css";

/** `work` is `{ nodes }` for one version, or what `mergeVersions` answers for two. */
export function WorkPaper({ work, ...rest }: { work: Pick<MergedVersions, "nodes"> & Partial<MergedVersions> }
  & Pick<ComponentProps<typeof PaperSheet>, "label" | "format" | "sources" | "omitted" | "zoom" | "whole">) {
  return (
    <div className={manuscript.frame}>
      <div className={paper.wrap} data-work-scroll="">
        <PaperSheet {...rest} nodes={work.nodes} highlights={work.marks} atoms={work.atoms} blocks={work.blocks} tables={work.tables} gone={work.gone} notesAtFoot />
      </div>
    </div>
  );
}
