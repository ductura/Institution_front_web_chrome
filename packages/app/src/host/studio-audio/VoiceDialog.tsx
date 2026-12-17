import { Button, Dialog } from "@ductura/ui";
import { useEffect, useRef, useState } from "react";
import { readExchange, writeExchange, type AudioItem, type ExchangeCommand } from "@/client/studio-exchange";
import { isClip } from "@/client/audio-check";
import { Player } from "./Player";
import styles from "./audio.module.css";

type Draft = Pick<AudioItem, "nodeId" | "quote" | "note" | "audio">;
export type TeacherOptions = {
  initial?: Draft;
  verify: (nodeId: string, quote: string) => boolean;
};
type Props = {
  documentId: string; current: () => boolean; onClose: () => void;
  teacher?: TeacherOptions; onSessionEnd?: () => void;
};

const messages = {
  unknown: "Nije moguće potvrditi stanje snimki. Ponovno učitaj popis prije nastavka.",
  conflict: "Popis snimki se promijenio. Ponovno ga učitaj.",
  denied: "Snimke više nisu dostupne.",
  signedOut: "Prijava je istekla.",
  invalid: "Provjeri vrstu i veličinu snimke te odabrani odlomak.",
};
const sharedLimit = "Na ovom radu svi nastavnici zajedno mogu podijeliti najviše pet snimki. Osvježi popis i po potrebi opozovi neku svoju snimku.";
const changed = "Odlomak se promijenio. Provjeri rad prije dijeljenja.";
function matches(item: Draft) {
  return (other: AudioItem) => other.nodeId === item.nodeId && other.audio === item.audio;
}

export function VoiceDialog({ teacher, documentId, current, onClose, onSessionEnd }: Props) {
  const [items, setItems] = useState<AudioItem[]>();
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);
  const [pending, setPending] = useState(false);
  const [published, setPublished] = useState(false);
  const [include, setInclude] = useState(false);
  const [remove, setRemove] = useState<string>();
  const live = useRef(false);
  const writing = useRef(false);
  const request = useRef(0);
  const reading = useRef(false);
  const caller = useRef({ current, onSessionEnd });
  useEffect(() => { caller.current = { current, onSessionEnd }; });
  const active = () => live.current && caller.current.current();

  function forget() {
    // Drop the excerpt, note and the mounted audio player together. Pending
    // reads cannot restore old data when the tab becomes visible again.
    request.current++;
    reading.current = false;
    setChecking(false);
    setItems(undefined);
    setRemove(undefined);
  }

  async function load(background = false) {
    if (!active() || document.hidden) { if (live.current) forget(); return; }
    const n = ++request.current;
    const valid = () => active() && !document.hidden && n === request.current;
    reading.current = true;
    if (!background) setChecking(true);
    const result = await readExchange(documentId, "audio", valid).catch(() => ({ kind: "unknown" as const }));
    if (!live.current || n !== request.current) return;
    if (!valid()) { forget(); return; }
    reading.current = false;
    setChecking(false);
    if (result.kind !== "ok") {
      forget();
      setError(messages[result.kind]);
      if (result.kind === "signedOut") caller.current.onSessionEnd?.();
      return;
    }
    const rows = result.data.items.filter((item): item is AudioItem => item.lane === "audio");
    setItems(rows);
    setRemove(id => rows.some(row => row.id === id) ? id : undefined);
    if (!background) setError("");
    return rows;
  }

  useEffect(() => {
    live.current = true;
    const refresh = () => {
      if (document.hidden) forget();
      else if (!writing.current) void load();
    };
    document.addEventListener("visibilitychange", refresh);
    refresh();
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      live.current = false;
      request.current++;
    };
  }, [documentId]);

  // A list failure leaves no stale clips on screen. Resume on explicit refresh
  // or when the teacher or student returns to the tab.
  const loaded = items !== undefined;
  useEffect(() => {
    if (!loaded) return;
    const timer = setInterval(() => {
      if (!document.hidden && !reading.current && !writing.current) void load(true);
    }, 5000);
    return () => clearInterval(timer);
  }, [documentId, loaded]);

  const clip = teacher?.initial;
  const duplicate = clip && items?.some(matches(clip));
  const preview = clip && !published && !duplicate ? clip : undefined;
  const full = (items?.length ?? 0) >= 5;
  const issue = !preview ? "" : !isClip(preview.audio) ? messages.invalid : full ? sharedLimit : "";

  async function commit(command: ExchangeCommand & { lane: "audio" }) {
    if (!teacher || !active() || writing.current || checking || !items) return;
    if (command.op === "create" && !teacher.verify(command.nodeId, command.quote)) {
      setError(changed);
      return;
    }
    writing.current = true;
    request.current++;
    reading.current = false;
    setPending(true);
    setRemove(undefined);
    setNotice("");
    const outcome = await writeExchange(documentId, command, active).catch(() => "unknown" as const);
    if (!live.current) return;
    if (!active()) {
      forget();
      writing.current = false;
      setPending(false);
      return;
    }
    if (outcome === "ok") {
      if (command.op === "create") setPublished(true);
      setNotice(command.op === "create" ? "Snimka je podijeljena sa studentom." : "Pristup snimci je opozvan.");
      await load();
    } else {
      setError(outcome === "conflict" && command.op === "create" ? sharedLimit : messages[outcome]);
      forget();
      if (outcome === "signedOut") caller.current.onSessionEnd?.();
    }
    writing.current = false;
    setPending(false);
  }

  function publish() {
    if (!preview || issue) return;
    const { audio, nodeId, quote, note } = preview;
    void commit({ lane: "audio", op: "create", audio, nodeId, quote, note: include ? note : "" });
  }

  return <Dialog open title={preview ? "Podijeli snimku" : "Glasovne bilješke"} onClose={onClose}
    dismissible={!pending} error={error || issue || undefined} actions={<>
      <Button tone="quiet" disabled={pending} onClick={onClose}>{teacher ? "Natrag u Studio" : "Zatvori"}</Button>
      {preview && <Button disabled={!items || checking || !!issue} busy={pending} onClick={publish}>Podijeli sa studentom</Button>}
    </>}>
    {preview && <section className={styles.card}>
      <p>Student će moći preslušati ovu snimku uz navedeni dio rada. Pristup možeš opozvati u popisu podijeljenih snimki.</p>
      <blockquote>{preview.quote}</blockquote>
      <Player clip={preview.audio} />
      {preview.note && <>
        <label><input type="checkbox" checked={include} disabled={pending}
          onChange={event => setInclude(event.currentTarget.checked)} /> Podijeli i tekst bilješke</label>
        <p>{preview.note}</p>
      </>}
    </section>}
    {notice && <p role="status">{notice}</p>}
    {!published && duplicate && <p role="status">Ova snimka već je podijeljena uz odlomak.</p>}
    <div className={styles.row}>
      <strong>Podijeljene snimke</strong>
      <Button tone="quiet" size="dense" disabled={checking || pending} onClick={() => {
        setRemove(undefined); setNotice(""); void load();
      }}>Osvježi popis</Button>
    </div>
    {checking && <p role="status">Provjeravam snimke…</p>}
    {items?.length === 0 && <p>Nema podijeljenih snimki.</p>}
    {items?.map(item => <section key={item.id + ":" + item.revision} className={styles.card}>
      <blockquote>{item.quote}</blockquote>
      {item.note && <p>{item.note}</p>}
      <Player clip={item.audio} allowed={teacher ? undefined : async () => {
        const updated = await load();
        return !!updated?.some(row => row.id === item.id && row.revision === item.revision && row.audio === item.audio);
      }} />
      {teacher && item.own && (remove === item.id ? <>
        <p>Student gubi pristup ovoj snimci i podijeljenom tekstu.</p>
        <div className={styles.row}>
          <Button size="dense" disabled={pending || checking} onClick={() => void commit({
            lane: "audio", op: "revoke", id: item.id, revision: item.revision,
          })}>Potvrdi opoziv</Button>
          <Button size="dense" tone="quiet" onClick={() => setRemove(undefined)}>Odustani</Button>
        </div>
      </> : <Button size="dense" tone="quiet" disabled={pending || checking}
        onClick={() => setRemove(item.id)}>Opozovi pristup</Button>)}
    </section>)}
  </Dialog>;
}
