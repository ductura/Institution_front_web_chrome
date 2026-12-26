"use client";

import { ActionRow, Button } from "@ductura/ui";
import { useEffect, useState } from "react";

import { copyText } from "../../editor/ogl-alati/copy-text";
import { copyStorage } from "../../editor/save-status/recovery";
import { useRegion } from "../../settings/region/use-region";
import { shellScope } from "../../shell-session";
import { unsentHr as t } from "./messages.hr";
import { fillUnsent, readUnsent, replaceUnsent, type KeptCopy, type UnsentField } from "./unsent-text";
import s from "./UnsentOffer.module.css";

const nameOf = ({ label, about }: UnsentField) => [about, label || t.field].filter(Boolean).join(", ");
const wholeOf = (fields: readonly UnsentField[]) => fields.length === 1 ? fields[0]!.text : fields.map((field) => `${nameOf(field)}\n${field.text}`).join("\n\n");

/** The texts this person did not send before an earlier session ended; nobody else's. */
export function UnsentOffer() {
  const [kept, setKept] = useState<readonly KeptCopy[]>([]);
  const [note, setNote] = useState("");
  const region = useRegion("hr");
  useEffect(() => {
    const scope = shellScope();
    if (scope !== null) setKept(readUnsent(copyStorage(), scope));
  }, []);
  const replace = (next: KeptCopy) => {
    replaceUnsent(copyStorage(), next);
    setKept((all) => all.flatMap((one) => one.key !== next.key ? [one] : next.copy.fields.length === 0 ? [] : [next]));
  };
  const restore = async ({ key, copy }: KeptCopy) => {
    const { left, first } = await fillUnsent(copy.fields);
    replace({ key, copy: { ...copy, fields: left } });
    setNote(left.length === 0 ? t.restored : t.left);
    first?.focus();
  };
  const copy = async (fields: readonly UnsentField[]) => {
    setNote((await copyText("", wholeOf(fields))).kind === "copied" ? t.copied : t.notCopied);
  };
  const here = typeof window === "undefined" ? "" : window.location.pathname + window.location.search;
  return <>
    {kept.length > 0 && <section className={`card ${s.offer}`} aria-labelledby="neposlani-tekst" data-unsent-offer="">
      <h2 id="neposlani-tekst">{t.title}</h2>
      <p className="note">{t.offer}</p>
      {kept.map((one) => <div key={one.key} className={s.copy}>
        <p><a href={one.copy.path}>{one.copy.title}</a>{" "}
          <time dateTime={new Date(one.copy.at).toISOString()}>{region.dateTime(new Date(one.copy.at))}</time></p>
        <dl>{one.copy.fields.map((field, i) => <div key={i}><dt>{nameOf(field)}</dt><dd tabIndex={0}>{field.text}</dd></div>)}</dl>
        <ActionRow>
          {one.copy.path === here && one.copy.fields.some((field) => field.fill) && <Button onClick={() => void restore(one)}>{t.restore}</Button>}
          <Button tone="secondary" onClick={() => void copy(one.copy.fields)}>{t.copy}</Button>
          <Button tone="quiet" onClick={() => { replace({ ...one, copy: { ...one.copy, fields: [] } }); setNote(""); }}>{t.remove}</Button>
        </ActionRow>
      </div>)}
    </section>}
    {(kept.length > 0 || note !== "") && <p role="status" className={note === "" ? "visually-hidden" : "note"}>{note}</p>}
  </>;
}
