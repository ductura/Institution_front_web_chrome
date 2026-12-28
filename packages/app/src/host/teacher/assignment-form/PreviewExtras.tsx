"use client";

import { useEffect, useState } from "react";

import type { Rubric } from "../rubric/rubric-model";
import { previewExtrasHr as t, templateFieldHr } from "./messages.hr";
import type { LoadOutline, OutlineRead } from "./TemplateField";

/** NTE-ZDK-1: the parts of "Kako student vidi zadatak" that come from the template and the rubric. */
export function PreviewExtras({ rubric, useTemplate, workType, load }: {
  rubric: Rubric; useTemplate: boolean; workType: string; load: LoadOutline;
}) {
  const [read, setRead] = useState<OutlineRead>({ kind: "loading" });
  useEffect(() => {
    if (!useTemplate) return;
    let current = true;
    setRead({ kind: "loading" });
    load(workType).then((next) => { if (current) setRead(next); }, () => { if (current) setRead({ kind: "unavailable" }); });
    return () => { current = false; };
  }, [useTemplate, workType, load]);
  const criteria = rubric.filter((c) => c.title.trim() !== "");

  return (
    <>
      {useTemplate && (
        <div data-testid="preview-template">
          <h4>{t.sections}</h4>
          {read.kind === "loading" ? <p className="meta" role="status">{templateFieldHr.loading}</p>
            : read.kind === "unavailable" ? <p className="meta">{templateFieldHr.unavailable}</p>
              : read.kind === "none" ? <p className="meta">{templateFieldHr.none}</p>
                : read.outline.sections.length === 0 ? <p className="meta">{templateFieldHr.noSections}</p>
                  : <ol>{read.outline.sections.map((s, i) => <li key={i}>{s.title}</li>)}</ol>}
        </div>
      )}
      {criteria.length > 0 && (
        <div data-testid="preview-rubric">
          <h4>{t.criteria}</h4>
          <ul>
            {criteria.map((c) => {
              const levels = c.levels.map((l) => l.label.trim()).filter(Boolean).join(" / ");
              return <li key={c.id}>{c.title.trim()}{levels && <span className="meta"> ({levels})</span>}</li>;
            })}
          </ul>
        </div>
      )}
    </>
  );
}
