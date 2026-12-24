"use client";

import { useState } from "react";
import type { Editor } from "@tiptap/core";
import { Button, formatDateTime } from "@ductura/ui";
import { useLocalEditorIfAny, useLocalSignedOutIfAny } from "@/components/editor/LocalDocument";
import { useEditorRead } from "@/components/editor/use-editor-read";
import { studioBlockLabel } from "@/client/replay-record/studio-origin";
import { oglStyles as o } from "../../../../../../src/components/editor/ogl-dialog/parts";
import { readStudioReceipt, type Stamp, type StudioReceipt } from "./studio-receipt";

const titles = { text: "Tekst", code: "Kôd", ink: "Rukopis", sketch: "Skica", image: "Slika", model: "3D model" };

const cache = new WeakMap<Editor["state"]["doc"], Stamp[]>();
function labels(editor: Editor): Stamp[] {
  const { doc } = editor.state;
  const known = cache.get(doc);
  if (known) return known;
  const list: Stamp[] = [];
  const seen = new Set<string>();
  doc.forEach(block => {
    if (block.type.name !== "paragraph" || block.childCount !== 1 || !block.firstChild?.text?.startsWith("Iz Studija · ")) return;
    const stamp = studioBlockLabel(block.toJSON());
    if (stamp && !seen.has(stamp.blockId)) {
      list.push(stamp);
      seen.add(stamp.blockId);
    }
  });
  cache.set(doc, list);
  return list;
}

function Receipt({ documentId, stamp }: { documentId: string; stamp: Stamp }) {
  const [result, setResult] = useState<"idle" | "loading" | null | StudioReceipt>("idle");
  return <>
    <Button tone="secondary" disabled={result === "loading"} onClick={async () => {
      setResult("loading");
      setResult(await readStudioReceipt(documentId, stamp));
    }}>{result === "loading" ? "Provjeravam…" : "Provjeri zapis uvoza"}</Button>
    {result === null ? <p role="status">Za ovaj blok nije pronađen dostupan zapis s istim datumom izvoza.</p> : null}
    {result && typeof result === "object" ? <div role="status">
      <b>{titles[result.kind]}</b>
      <p>Uvoz u rad · {formatDateTime(result.importedAt, "hr")}</p>
      <p>Izvoz prema uređaju · {formatDateTime(stamp.exportedAt, "hr")}</p>
      <p>{result.steps === null ? "Povijest nije poslana." : "Broj zapisa u paketu · " + result.steps}</p>
      <details><summary>Otisak izvornog bloka</summary><code style={{ overflowWrap: "anywhere" }}>{result.hash}</code>
        <p>Ovaj zapis opisuje uvoz. Tekst u radu mogao se poslije promijeniti.</p>
      </details>
    </div> : null}
  </>;
}

export function StudioReceipts({ documentId }: { documentId: string }) {
  const editor = useLocalEditorIfAny();
  const signedOut = useLocalSignedOutIfAny();
  const stamps = useEditorRead(editor, labels, []);
  const [choice, setChoice] = useState("");
  const stamp = stamps.find(x => x.blockId === choice) ?? stamps[0];
  if (!editor || signedOut || !stamp) return null;
  return <section aria-label="Uvozi iz Studija">
    <h3 className={o.group}>Iz Studija</h3>
    <div className={o.field}><select aria-label="Blok iz Studija" value={stamp.blockId} onChange={event => setChoice(event.target.value)}>
      {stamps.map((item, i) => <option key={item.blockId} value={item.blockId}>Blok {i + 1} · {item.blockId.slice(-8)}</option>)}
    </select></div>
    <Receipt key={JSON.stringify([documentId, stamp.blockId, stamp.exportedAt])} documentId={documentId} stamp={stamp} />
  </section>;
}
