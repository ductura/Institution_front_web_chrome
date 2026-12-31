"use client";

// 3-R11: the chart of the sessions as a table, for a screen reader and for whoever reads figures more easily than columns.
// The same columns and the same figures; drawn only once opened.
import { useState } from "react";

import { RuledTable } from "../../shared/ruled-table/RuledTable";
import { duration } from "../n10/model";
import type { Column } from "./columns";
import { overviewMessages as m } from "./messages.hr";
import styles from "./overview.module.css";

const nf = new Intl.NumberFormat("hr-HR");

const byKind = (c: Column): string => [
  ...(c.parts ?? []).map((p) => `${m.kind[p.kind]} ${nf.format(p.words)}`),
  ...(c.removed > 0 ? [`${m.removed} ${nf.format(c.removed)}`] : []),
].join(", ");

export default function SessionTable({ columns }: { columns: readonly Column[] }) {
  const [open, setOpen] = useState(false);
  return (
    <details className={styles.counted} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{m.table.open}</summary>
      {open && <RuledTable caption={m.chart} hideCaption empty={m.noSessions} rows={columns} rowKey={(c) => String(c.index)} columns={[
        { id: "number", header: m.table.session, rowHeader: true, numeric: true, cell: (c) => c.number },
        { id: "day", header: m.table.day, cell: (c) => (c.pause === undefined ? c.day : `${c.day} (${m.pause(c.pause)})`) },
        { id: "length", header: m.table.length, cell: (c) => duration(c.minutes) },
        { id: "words", header: m.table.words, numeric: true, cell: (c) => (c.words === null && c.parts === null ? m.table.unknown : nf.format(c.words ?? c.parts!.reduce((n, p) => n + p.words, 0))) },
        { id: "kinds", header: m.table.kinds, cell: byKind },
        { id: "events", header: m.table.events, cell: (c) => c.events.map((e) => m.events[e]).join(", ") },
      ]} />}
    </details>
  );
}
