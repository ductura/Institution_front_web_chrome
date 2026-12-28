"use client";

import { Button } from "@ductura/ui";
import type { Node as PmNode } from "@tiptap/pm/model";
import { useMemo, useState } from "react";
import { personalHits } from "./personal-check";
import { personalCheckHr as t } from "./personal-check.hr";

type Hit = { pos: number; kind: ReturnType<typeof personalHits>[number]["kind"] };

/** Scan only on request. Store positions and categories, never copies of the matches. */
function findInText(doc: PmNode): Hit[] {
  const hits: Hit[] = [];
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    if (node.type.name === "codeBlock") return false;
    // Keep offsets across text marks. Every inline atom takes one position and splits a match.
    const text = node.textBetween(0, node.content.size, "", "\ufffc");
    for (const { kind, offset } of personalHits(text)) hits.push({ kind, pos: pos + offset });
    return false;
  });
  return hits;
}

export default function PersonalDataCheck({ doc, onJump }: { doc: PmNode; onJump: (pos: number) => void }) {
  // A stale result must not retain an earlier document or navigate in the new one.
  const revision = useMemo(() => Symbol(), [doc]);
  const [scan, setScan] = useState<{ revision: symbol; hits: Hit[]; count: number } | null>(null);
  const hits = scan?.revision === revision ? scan.hits : null;
  return (
    <section aria-label={t.title}>
      <h3>{t.title}</h3>
      <p>{t.help}</p>
      <Button tone="quiet" onClick={() => setScan({ revision, hits: findInText(doc), count: 10 })}>{t.check}</Button>
      <p role="status">{hits ? t.result(hits.length) : scan ? t.changed : ""}</p>
      {hits && scan && hits.length > 0 && <>
        <ol>
          {hits.slice(0, scan.count).map(({ pos, kind }, index) => (
            <li key={index}>
              <Button tone="quiet" onClick={() => onJump(pos)}>{t.jump(index + 1, t.kinds[kind])}</Button>
            </li>
          ))}
        </ol>
        {hits.length > scan.count && <Button tone="quiet" onClick={() => setScan({ ...scan, count: scan.count + 10 })}>{t.more}</Button>}
      </>}
    </section>
  );
}
