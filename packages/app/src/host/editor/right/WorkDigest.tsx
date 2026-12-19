"use client";

// ED-CIJELI plan step 7 (prototype review2.js r2digest): "Sažetak rada na jednoj stranici" and the item
// "Promjene od zadnjeg slanja" of the Pregled start screen. The summary is composed from the text as it is
// now; the changes need a draft compare route, so they are shown disabled with the reason.
import { useMemo, useState } from "react";
import { Button, Dialog } from "@ductura/ui";

import type { ReviewDoc } from "../../../../../../src/components/editor/review/model";
import { wordRangeHr } from "../../../../../../src/lib/i18n/length-line";
import { digestHr as t } from "./digest/messages.hr";
import { workDigest } from "./digest-model";
import v from "./PregledViews.module.css";
import { thousands } from "./messages.hr";

type Range = { readonly min: number | null; readonly max: number | null } | null;

export function digestPlain(doc: ReviewDoc, range: Range): string {
  const d = workDigest(doc);
  const target = wordRangeHr(range);
  return [
    d.title || t.untitled,
    "",
    `${t.sizeLabel}: ${t.size(thousands(d.words), target)}`,
    "",
    `${t.structure}:`,
    ...d.rows.map((r) => `  ${r.title}: ${thousands(r.words)} ${t.wordsHead}, ${r.citations} ${t.citationsHead}`),
    "",
    `${t.hypotheses}: ${d.hypotheses.join(", ") || t.hypothesesNone}`,
    `${t.conclusion}: ${d.conclusionStart || t.conclusionNone}`,
    "",
    `${t.unreadLabel}: ${t.unread}`,
  ].join("\n");
}

export function WorkDigestButton({ doc, wordRange }: { doc: ReviewDoc; wordRange: Range }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const d = useMemo(() => workDigest(doc), [doc]);
  const target = wordRangeHr(wordRange);
  const copy = () => {
    const clip = typeof navigator === "undefined" ? undefined : navigator.clipboard;
    if (!clip) { setNote(t.copyFailed); return; }
    clip.writeText(digestPlain(doc, wordRange)).then(() => setNote(t.copied), () => setNote(t.copyFailed));
  };
  return (
    <>
      <Button size="dense" tone="secondary" data-digest-open="" onClick={() => { setNote(""); setOpen(true); }}>{t.open}</Button>
      {open && (
        <Dialog open title={t.title} onClose={() => setOpen(false)} actions={<>
          <Button tone="quiet" onClick={copy}>{t.copy}</Button>
          <Button tone="primary" onClick={() => setOpen(false)}>{t.close}</Button>
        </>}>
          <div data-work-digest="" className={v.digest}>
            <h3>{d.title || t.untitled}</h3>
            <dl>
              <dt>{t.sizeLabel}</dt><dd>{t.size(thousands(d.words), target)}</dd>
              <dt>{t.hypotheses}</dt><dd>{d.hypotheses.join(", ") || t.hypothesesNone}</dd>
              <dt>{t.conclusion}</dt><dd>{d.conclusionStart || t.conclusionNone}</dd>
            </dl>
            <h4>{t.structure}</h4>
            {d.rows.length === 0 ? <p>{t.noStructure}</p> : (
              <table>
                <thead><tr><th scope="col">{t.chapter}</th><th scope="col">{t.wordsHead}</th><th scope="col">{t.citationsHead}</th></tr></thead>
                <tbody>{d.rows.map((r) => <tr key={r.title}><th scope="row">{r.title}</th><td>{thousands(r.words)}</td><td>{r.citations}</td></tr>)}</tbody>
              </table>
            )}
            <p role="note"><strong>{t.unreadLabel}</strong> {t.unread}</p>
            <p>{t.note}</p>
            {note !== "" && <p role="status">{note}</p>}
          </div>
        </Dialog>
      )}
    </>
  );
}

/** "Promjene od zadnjeg slanja": disabled until the server can compare the draft with the last sent text. */
export function ChangesSinceSend() {
  return (
    <div data-changes-since-send="">
      {/* The prototype's `.r2tool` row: a dot, the title with its note, nothing to open while the compare is missing. */}
      <div className="r2tool" aria-disabled="true">
        <span className="s dot" aria-hidden="true" />
        <span className="r2tl"><b>{t.changes}</b><small id="changes-since-send-note">{t.changesNote}</small></span>
      </div>
      <details><summary>{t.changesMore}</summary><p>{t.changesHint}</p></details>
    </div>
  );
}
