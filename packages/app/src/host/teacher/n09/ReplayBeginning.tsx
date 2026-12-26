"use client";

// ARH-R1: the text of the record's first part while the rest is read and checked. It is a text only: no player, no
// steps, no saved place. It says that the whole record is not checked yet, and the final answer always replaces it.
import { PageState } from "@ductura/ui";
import { useMemo } from "react";

import type { PageFormat } from "@/components/editor/pages/page-format";
import type { ReplayBeginning } from "@/client/replay";
import { ReplayChecked, type ReplayChecking } from "@/components/replay/ReplayChecked";
import { replayBlocks, replaySources } from "@/components/replay/replay-view";

import { n09Messages as m } from "./messages.hr";
import { Stage, Text } from "./Stage";

const NONE: ReadonlySet<string> = new Set();
const NO_ENTRIES = new Map<string, never>();

export function ReplayLoading({ label, beginning, checking, format }: { label: string; checking?: ReplayChecking | undefined; format?: PageFormat; beginning?: ReplayBeginning | undefined }) {
  const nodes = useMemo(() => (beginning === undefined ? null : replayBlocks(beginning.document)), [beginning]);
  return (
    <>
      <PageState kind="loading" label={label} />
      {checking !== undefined && <ReplayChecked {...checking} />}
      {beginning !== undefined && nodes !== null && (
        <section aria-label={m.beginningLabel} data-replay-beginning="">
          <p className="meta">{m.beginningNote}</p>
          <Stage stageRef={null}>
            <Text {...(format === undefined ? {} : { format })} nodes={nodes} touched={NONE} edits={NO_ENTRIES} origins={NO_ENTRIES} pasteNow={false} sources={replaySources(beginning.document)} />
          </Stage>
        </section>
      )}
    </>
  );
}
