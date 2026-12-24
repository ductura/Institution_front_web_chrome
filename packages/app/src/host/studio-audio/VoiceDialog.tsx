import { Dialog } from "@ductura/ui";
import { OglEmpty, OglScope, oglStyles as o } from "@/components/editor/ogl-dialog/parts";
import { useEffect, useRef, useState } from "react";
import { readExchange, type AudioItem, type ExchangeCommand } from "@/client/studio-exchange";
import { isClip } from "@/client/audio-check";
import { writeExchangeOnce } from "../shared/actions/exchange-write";
import { Player } from "./Player";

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
const unconfirmed = {
  create: "Nije poznato je li snimka podijeljena. Pokušaj ponovno za koji trenutak.",
  revoke: "Nije poznato je li pristup snimci opozvan. Ponovno učitaj popis prije nastavka.",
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
    const outcome = await writeExchangeOnce(documentId, command, active).catch(() => "unknown" as const);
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
      setError(outcome === "conflict" && command.op === "create" ? sharedLimit
        : outcome === "unknown" ? unconfirmed[command.op] : messages[outcome]);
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

  // Daniel 18. 12.: the window is the sample editor's #modal (sheet + ogl parts).
  return <Dialog open sheet title={preview ? "Podijeli snimku" : "Glasovne bilješke"} onClose={onClose} dismissible={!pending}>
    <OglScope />
    {preview && <div className={o.infoBox}>
      <p>Student će moći preslušati ovu snimku uz navedeni dio rada. Pristup možeš opozvati u popisu podijeljenih snimki.</p>
      <blockquote className={o.excerpt}>{preview.quote}</blockquote>
      <Player clip={preview.audio} />
      {preview.note && <>
        <label className={o.check}><input type="checkbox" checked={include} disabled={pending}
          onChange={event => setInclude(event.currentTarget.checked)} /><span>Podijeli i tekst bilješke</span></label>
        <p>{preview.note}</p>
      </>}
    </div>}
    {notice && <p role="status" className={o.note}>{notice}</p>}
    {!published && duplicate && <p role="status" className={o.note}>Ova snimka već je podijeljena uz odlomak.</p>}
    <div className={`${o.flex} ${o.between}`}>
      <h3 className={o.group}>Podijeljene snimke</h3>
      <button type="button" className={o.quiet} disabled={checking || pending} onClick={() => {
        setRemove(undefined); setNotice(""); void load();
      }}>Osvježi popis</button>
    </div>
    {checking && <p role="status" className={o.note}>Provjeravam snimke…</p>}
    {items?.length === 0 && <OglEmpty>Nema podijeljenih snimki.</OglEmpty>}
    {items?.map(item => <div key={item.id + ":" + item.revision} className={o.infoBox}>
      <blockquote className={o.excerpt}>{item.quote}</blockquote>
      {item.note && <p>{item.note}</p>}
      <Player clip={item.audio} allowed={teacher ? undefined : async () => {
        const updated = await load();
        return !!updated?.some(row => row.id === item.id && row.revision === item.revision && row.audio === item.audio);
      }} />
      {teacher && item.own && (remove === item.id ? <>
        <p>Student gubi pristup ovoj snimci i podijeljenom tekstu.</p>
        <div className={`${o.flex} ${o.wrap}`}>
          <button type="button" className={o.soft} disabled={pending || checking} onClick={() => void commit({
            lane: "audio", op: "revoke", id: item.id, revision: item.revision,
          })}>Potvrdi opoziv</button>
          <button type="button" className={o.quiet} onClick={() => setRemove(undefined)}>Odustani</button>
        </div>
      </> : <button type="button" className={o.quiet} disabled={pending || checking}
        onClick={() => setRemove(item.id)}>Opozovi pristup</button>)}
    </div>)}
    {(error || issue) && <p role="alert" className={o.error}>{error || issue}</p>}
    <div className={o.foot}>
      <button type="button" className={o.soft} disabled={pending} onClick={onClose}>{teacher ? "Natrag u Studio" : "Zatvori"}</button>
      {preview && <button type="button" className={o.primary} disabled={!items || checking || !!issue || pending} aria-busy={pending || undefined} onClick={publish}>Podijeli sa studentom</button>}
    </div>
  </Dialog>;
}
