import { Button, FileInput, TextField } from "@ductura/ui";
import { useEffect, useId, useRef, useState } from "react";
import { photoNotesHr as t } from "./photo-messages.hr";
import { devicePhotoStore, PhotoOwnerUnknown, type PhotoNote, type PhotoStore } from "./photo-store";
import styles from "./StudentBibliography.module.css";

const MAX_IMAGE = 10_000_000;

/** CSP allows no blob: or data: images, so the photo is drawn on a canvas. */
function Photo({ image, label }: { image: Blob; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let off = false;
    void (async () => {
      try {
        const bitmap = await createImageBitmap(image);
        const canvas = ref.current;
        if (!off && canvas) {
          const scale = Math.min(1, 640 / bitmap.width);
          canvas.width = Math.round(bitmap.width * scale);
          canvas.height = Math.round(bitmap.height * scale);
          canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        }
        bitmap.close();
      } catch { if (!off) setFailed(true); }
    })();
    return () => { off = true; };
  }, [image]);
  return failed ? <small>{t.noImage}</small>
    : <canvas ref={ref} className={styles.picture} role="img" aria-label={t.image(label)} />;
}

export function PhotoNotes({ documentId, store: given }: { documentId: string; store?: PhotoStore }) {
  const id = useId();
  const [store] = useState(() => given ?? devicePhotoStore());
  const reason = (e: unknown, other: string) => (e instanceof PhotoOwnerUnknown ? t.noOwner : other);
  const [notes, setNotes] = useState<PhotoNote[]>([]);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [picker, setPicker] = useState(0);
  const reload = () => store.list(documentId).then(setNotes, (e) => setError(reason(e, t.loadFailed)));
  useEffect(() => { void reload(); }, [documentId, store]); // eslint-disable-line react-hooks/exhaustive-deps

  const write = async (action: () => Promise<void>) => {
    setError("");
    try { await action(); } catch (e) { setError(reason(e, t.failed)); return false; }
    await reload();
    return true;
  };
  const add = async (file: File | undefined) => {
    if (!file) return;
    setPicker((n) => n + 1);
    if (!file.type.startsWith("image/") || file.size > MAX_IMAGE) { setError(t.notImage); return; }
    const saved = await write(() => store.put({
      id: crypto.randomUUID(), documentId, at: new Date().toISOString(), image: file, note: text.trim(), done: false,
    }));
    if (saved) setText("");
  };

  const open = notes.filter((n) => !n.done);
  const done = notes.filter((n) => n.done);
  const item = (n: PhotoNote) => {
    const label = n.note || t.unnamed;
    return <li key={n.id} className={styles.item}>
      <strong>{label}</strong>
      <small>{new Date(n.at).toLocaleDateString("hr-HR", { timeZone: "Europe/Zagreb" })}</small>
      <Photo image={n.image} label={label} />
      <div className={styles.row} role="group" aria-label={label}>
        <Button tone="quiet" size="dense" onClick={() => void write(() => store.put({ ...n, done: !n.done }))}>{n.done ? t.reopen : t.done}</Button>
        {n.done && <Button tone="quiet" size="dense" onClick={() => void write(() => store.remove(n.id))}>{t.remove}</Button>}
      </div>
    </li>;
  };

  return <div data-photo-notes="">
    <p><small>{t.device}</small></p>
    <TextField label={t.note} value={text} maxLength={200} onChange={(e) => setText(e.target.value)} />
    <label className={styles.row} htmlFor={`${id}-file`}>{t.field}</label>
    <FileInput key={picker} id={`${id}-file`} accept="image/*" capture="environment"
      labels={{ choose: t.add, none: t.none, many: t.many }} onChange={(e) => void add(e.currentTarget.files?.[0])} />
    {error && <p role="alert">{error}</p>}
    <b>{t.open(open.length)}</b>
    {open.length === 0 ? <p><small>{t.empty}</small></p> : <ul className={styles.list}>{open.map(item)}</ul>}
    {done.length > 0 && <details><summary>{t.doneList(done.length)}</summary><ul className={styles.list}>{done.map(item)}</ul></details>}
  </div>;
}
