"use client";

import { useId, useMemo, useState, type KeyboardEvent } from "react";
import type { Editor } from "@tiptap/react";

import { jumpTo } from "../crossref/jump-trail";
import { OglButton, OglField, OglTitleRow, oglStyles } from "../ogl-modal/OglModal";
import { GO_TO_KINDS, goToPlaces, placeAt, type GoToKind } from "./go-to";
import { findReplaceHr } from "./messages.hr";

const t = findReplaceHr.goTo;

/** ED-POB-134: "Idi na" by the number on the sheet. The jump is remembered, so the student can go back to the place it left. */
export function GoTo({ editor, onGone }: { editor: Editor; onGone: () => void }) {
  const places = useMemo(() => goToPlaces(editor.state), [editor]);
  const kinds = GO_TO_KINDS.filter((kind) => places[kind].length > 0);
  const [kind, setKind] = useState<GoToKind | undefined>(kinds[0]);
  const [typed, setTyped] = useState("");
  const [missed, setMissed] = useState(false);
  const error = useId();
  if (!kind) return null;
  const { [0]: first, length } = places[kind];
  const last = places[kind].at(-1)!;
  const go = () => {
    const place = placeAt(places[kind], typed);
    if (!place) return setMissed(true);
    onGone();
    jumpTo(editor, place.pos);
  };
  const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Enter") { event.preventDefault(); go(); } };
  return (
    <section aria-label={t.title}>
      <OglTitleRow title={t.title} />
      <div className={oglStyles.grid2}>
        <OglField name={t.kindLabel}>
          <select value={kind} onChange={(e) => { setKind(e.currentTarget.value as GoToKind); setMissed(false); }}>
            {kinds.map((value) => <option key={value} value={value}>{t.kind[value]}</option>)}
          </select>
        </OglField>
        <OglField name={t.number}>
          <input type="text" value={typed} autoComplete="off" spellCheck={false} placeholder={t.example(first!.number)} aria-invalid={missed || undefined}
            aria-describedby={error} onKeyDown={onKeyDown} onChange={(e) => { setTyped(e.target.value); setMissed(false); }} />
        </OglField>
      </div>
      <p id={error} role="status" className={oglStyles.note}>{missed ? t.missing(length, first!.number, last.number) : ""}</p>
      <OglButton kind="quiet" disabled={typed.trim() === ""} onClick={go}>{t.go}</OglButton>
    </section>
  );
}
