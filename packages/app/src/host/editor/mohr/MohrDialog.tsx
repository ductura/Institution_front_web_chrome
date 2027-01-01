"use client";

import type { Editor } from "@tiptap/core";
import { Button, Dialog } from "@ductura/ui";
import { useEffect, useRef, useState } from "react";

import { createApi } from "@/client/api";
import { tableImageMessages } from "@/components/editor/rich/table-image/messages.hr";
import { uploadWorkImage } from "../image/upload-work-image";
import { insertMohr } from "./insert-mohr";
import { mohrHr as t } from "./messages.hr";
import { HEIGHT, UNITS, WIDTH, drawMohr, readNumber, stepsOf, type Unit } from "./mohr";
import styles from "./MohrDialog.module.css";

export default function MohrDialog({ editor, workId, toast, onClose }: {
  editor: Editor; workId: string; toast: (text: string, tone?: "error") => void; onClose: () => void;
}) {
  const [text, setText] = useState({ sx: "", sy: "", txy: "" });
  const [unit, setUnit] = useState<Unit>("MPa");
  const [busy, setBusy] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const open = useRef(true);
  useEffect(() => { open.current = true; return () => { open.current = false; }; }, []);
  const sx = readNumber(text.sx), sy = readNumber(text.sy), txy = readNumber(text.txy);
  const stress = sx !== null && sy !== null && txy !== null ? { sx, sy, txy } : null;
  const wrong = !stress && Object.values(text).every((value) => value.trim() !== "");

  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (ctx && sx !== null && sy !== null && txy !== null) drawMohr(ctx, { sx, sy, txy }, unit);
  }, [sx, sy, txy, unit]);

  const insert = async () => {
    const node = canvas.current;
    if (!stress || !node || busy) return;
    const steps = stepsOf(stress, unit);
    setBusy(true);
    try {
      const png = await new Promise<Blob | null>((resolve) => node.toBlob(resolve, "image/png"));
      if (!png || !open.current) return;
      const stored = await uploadWorkImage(createApi(), workId, png);
      // Closed while uploading: nothing is written into the work.
      if (!open.current) return;
      if (!stored.ok) return toast(tableImageMessages.failed[stored.reason], "error");
      if (!insertMohr(editor, stored.value, steps)) return toast(t.failed, "error");
      toast(t.done);
      onClose();
    } catch {
      if (open.current) toast(t.failed, "error");
    } finally {
      if (open.current) setBusy(false);
    }
  };

  return (
    <Dialog open sheet title={t.title} onClose={onClose} actions={<>
      <Button tone="quiet" onClick={onClose}>{t.cancel}</Button>
      <Button disabled={!stress || busy} onClick={() => void insert()}>{busy ? t.inserting : t.insert}</Button>
    </>}>
      <div className={styles.mohr}>
        <p>{t.note}</p>
        <div className={styles.fields}>
          {(["sx", "sy", "txy"] as const).map((key) => (
            <label key={key}>{t[key]}
              <input inputMode="text" autoComplete="off" value={text[key]} readOnly={busy}
                onChange={(event) => setText((now) => ({ ...now, [key]: event.target.value }))} />
            </label>
          ))}
          <label>{t.unit}
            <select value={unit} disabled={busy} onChange={(event) => setUnit(event.target.value as Unit)}>
              {UNITS.map((u) => <option key={u}>{u}</option>)}
            </select>
          </label>
        </div>
        {wrong && <p role="alert">{t.invalid}</p>}
        <canvas ref={canvas} width={WIDTH} height={HEIGHT} role="img" aria-label={t.preview} hidden={!stress} />
        {stress && <ol aria-label={t.stepsTitle}>{stepsOf(stress, unit).map((step) => <li key={step}>{step}</li>)}</ol>}
      </div>
    </Dialog>
  );
}
