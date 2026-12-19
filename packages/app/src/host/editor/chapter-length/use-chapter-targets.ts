"use client";

import { useContext, useEffect, useState } from "react";

import { assignmentIdOf } from "../../../../../../src/components/editor/EditorPage.read.ts";
import { ChapterReads } from "./chapter-reads";
import type { ChapterTargets } from "./chapter-length";

const NO_TARGETS: ChapterTargets = new Map();

export function useChapterTargets(enabled: boolean): ChapterTargets {
  const read = useContext(ChapterReads);
  const [answer, setAnswer] = useState<{ read: typeof read; targets: ChapterTargets } | null>(null);

  useEffect(() => {
    // The editor surface remounts with the document. It also runs outside Next in the layout fixture.
    const match = /^(?:\/aplikacija)?\/student\/radni-prostor\/([^/]+)\/?$/u.exec(window.location.pathname);
    const assignmentId = assignmentIdOf(match?.[1] ?? "");
    if (!enabled || !assignmentId) return;
    let active = true;
    void read(assignmentId).catch(() => NO_TARGETS).then((targets) => {
      if (active) setAnswer(targets.size === 0 ? null : { read, targets });
    });
    return () => { active = false; };
  }, [enabled, read]);

  return enabled && answer?.read === read ? answer.targets : NO_TARGETS;
}
