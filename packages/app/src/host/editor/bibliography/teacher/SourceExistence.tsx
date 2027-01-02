"use client";

// OC-62: the teacher's catalogue check of the work's sources, with the rubric criterion about sources beside an entry that
// was not found. The same check as the student's; it states what the catalogues hold and judges nothing.
import { ExistenceCheck } from "../existence/ExistenceCheck";
import { bibSources } from "../student/bibliography-model";
import type { SourceCriterion } from "./literature-read";

/** Opens the fold around the criterion's marks and moves there; false when the marks are not on the page. */
function showCriterion(id: string): boolean {
  const input = [...document.querySelectorAll<HTMLInputElement>("input")].find((i) => i.name === `rubric-${id}`);
  if (!input) return false;
  for (let fold = input.closest("details"); fold; fold = fold.parentElement?.closest("details") ?? null) fold.open = true;
  const group = input.closest("fieldset") ?? input;
  group.scrollIntoView({ block: "center" });
  input.focus({ preventScroll: true });
  return true;
}

export default function SourceExistence({ sources, criterion, check }: {
  sources: unknown;
  criterion: SourceCriterion | null;
  check?: Parameters<typeof ExistenceCheck>[0]["check"];
}) {
  return <ExistenceCheck sources={bibSources({ attrs: { sources } } as Parameters<typeof bibSources>[0])} check={check}
    criterion={criterion ? { title: criterion.title, open: () => showCriterion(criterion.id) } : undefined} />;
}
