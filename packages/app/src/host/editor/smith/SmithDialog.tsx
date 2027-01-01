"use client";

import type { Editor } from "@tiptap/core";
import { Button, Dialog } from "@ductura/ui";
import { useEffect, useRef, useState } from "react";

import { createApi } from "@/client/api";
import { tableImageMessages } from "@/components/editor/rich/table-image/messages.hr";
import { uploadWorkImage } from "../image/upload-work-image";
import { insertSmith } from "./insert-smith";
import { smithHr as t } from "./messages.hr";
import { SIZE, drawSmith, readNumber, stepsOf, type Move } from "./smith";
import styles from "./SmithDialog.module.css";

const MAX_MOVES = 6;

export default function SmithDialog({ editor, workId, toast, onClose }: {
  editor: Editor; workId: string; toast: (text: string, tone?: "error") => void; onClose: () => void;
}) {
  const [text, setText] = useState({ z0: "", r: "", x: "" });
  const [moves, setMoves] = useState<{ id: number; kind: Move["kind"]; text: string }[]>([]);
  const nextId = useRef(0);
  const [busy, setBusy] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const open = useRef(true);
  useEffect(() => { open.current = true; return () => { open.current = false; }; }, []);

  const z0 = readNumber(text.z0), r = readNumber(text.r), x = readNumber(text.x);
  const read = moves.map((move) => ({ kind: move.kind, value: readNumber(move.text) }));
  const valid = z0 !== null && z0 > 0 && r !== null && r >= 0 && x !== null && read.every((move) => move.value !== null);
  const input = valid ? { z0, load: { re: r, im: x }, moves: read as Move[] } : null;
  const wrong = !input && [...Object.values(text), ...moves.map((move) => move.text)].every((value) => value.trim() !== "");

  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (ctx && input) drawSmith(ctx, input.z0, input.load, input.moves);
  });

  const insert = async () => {
    const node = canvas.current;
    if (!input || !node || busy) return;
    const steps = stepsOf(input.z0, input.load, input.moves);
    setBusy(true);
    try {
      const png = await new Promise<Blob | null>((resolve) => node.toBlob(resolve, "image/png"));
      if (!png || !open.current) return;
      const stored = await uploadWorkImage(createApi(), workId, png);
      // Closed while uploading: nothing is written into the work.
      if (!open.current) return;
      if (!stored.ok) return toast(tableImageMessages.failed[stored.reason], "error");
      if (!insertSmith(editor, stored.value, steps)) return toast(t.failed, "error");
      toast(t.done);
      onClose();
    } catch {
      if (open.current) toast(t.failed, "error");
    } finally {
      if (open.current) setBusy(false);
    }
  };

  const add = (kind: Move["kind"]) => setMoves((now) => [...now, { id: nextId.current++, kind, text: "" }]);

  return (
    <Dialog open sheet title={t.title} onClose={onClose} actions={<>
      <Button tone="quiet" onClick={onClose}>{t.cancel}</Button>
      <Button disabled={!input || busy} onClick={() => void insert()}>{busy ? t.inserting : t.insert}</Button>
    </>}>
      <div className={styles.smith}>
        <p>{t.note}</p>
        <div className={styles.fields}>
          {(["z0", "r", "x"] as const).map((key) => (
            <label key={key}>{t[key]}
              <input inputMode="text" autoComplete="off" value={text[key]} readOnly={busy}
                onChange={(event) => setText((now) => ({ ...now, [key]: event.target.value }))} />
            </label>
          ))}
        </div>
        {moves.map((move) => (
          <div key={move.id} className={styles.moves}>
            <label>{t[move.kind]}
              <input inputMode="text" autoComplete="off" value={move.text} readOnly={busy}
                onChange={(event) => setMoves((now) => now.map((m) => (m.id === move.id ? { ...m, text: event.target.value } : m)))} />
            </label>
            <Button tone="quiet" disabled={busy} onClick={() => setMoves((now) => now.filter((m) => m.id !== move.id))}>{t.remove}</Button>
          </div>
        ))}
        <div className={styles.add}>
          <Button tone="quiet" disabled={busy || moves.length >= MAX_MOVES} onClick={() => add("series")}>{t.addSeries}</Button>
          <Button tone="quiet" disabled={busy || moves.length >= MAX_MOVES} onClick={() => add("line")}>{t.addLine}</Button>
        </div>
        {wrong && <p role="alert">{t.invalid}</p>}
        <canvas ref={canvas} width={SIZE} height={SIZE} role="img" aria-label={t.preview} hidden={!input} />
        {input && <ol aria-label={t.stepsTitle}>{stepsOf(input.z0, input.load, input.moves).map((step, i) => <li key={i}>{step}</li>)}</ol>}
      </div>
    </Dialog>
  );
}
