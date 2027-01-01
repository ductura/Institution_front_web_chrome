import type { Rubric } from "./rubric-model";

/** Criteria shown before they are taken into the form: the titles, with the levels folded under each. */
export function RubricPreview({ rubric }: { rubric: Rubric }) {
  return (
    <ol>{rubric.map((c) => <li key={c.id}><details><summary>{c.title}</summary>
      {c.levels.map((level, i) => <p key={i}><strong>{level.label}</strong> {level.descriptor}</p>)}
    </details></li>)}</ol>
  );
}
