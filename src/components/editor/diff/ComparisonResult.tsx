import { DiffView } from "@ductura/ui";

import { countWords, type Comparison } from "./comparison-read";
import { comparisonHr as t } from "./messages.hr";

const wrap = { whiteSpace: "pre-wrap", overflowWrap: "anywhere" } as const;

type Block = Comparison["blocks"][number];

/** With the switch on, each run of unchanged blocks becomes one count; deleted and replaced blocks stay as they are. */
function groupBlocks(blocks: readonly Block[], onlyChanges: boolean): (Block | { hidden: number })[] {
  if (!onlyChanges) return [...blocks];
  const out: (Block | { hidden: number })[] = [];
  for (const block of blocks) {
    const last = out[out.length - 1];
    if (block.change !== "unchanged") out.push(block);
    else if (last !== undefined && "hidden" in last) last.hidden += 1;
    else out.push({ hidden: 1 });
  }
  return out;
}

export function ComparisonResult({ comparison, onlyChanges }: { comparison: Comparison; onlyChanges: boolean }) {
  const { blocks } = comparison;
  const { addedWords, removedWords } = countWords(comparison);
  const changed = blocks.some(({ change }) => change !== "unchanged");
  return (
    <>
      <p role="status">{t.added(addedWords)}, {t.removed(removedWords).toLocaleLowerCase("hr")}</p>
      {!changed && <p>{t.noChanges}</p>}
      {groupBlocks(blocks, onlyChanges).map((item, index) => "hidden" in item ? (
        <p key={index} data-unchanged-count={item.hidden}>{t.unchangedParagraphs(item.hidden)}</p>
      ) : item.change === "unchanged" ? (
        <p key={index} style={wrap}>{item.text}</p>
      ) : <DiffView key={index} parts={[{ kind: item.change, text: item.text }]} />)}
    </>
  );
}
