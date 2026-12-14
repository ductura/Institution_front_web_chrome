import { useEffect, useRef, useState } from "react";
import { Button, Select, TextArea, TextField } from "@ductura/ui";
import { readExchange, writeExchange, type ExchangeCommand, type ExchangeFeed, type MentorItem } from "@/client/studio-exchange";
import { pagePerson } from "@/client/page-person";
import { Icon } from "./StudioIcons";
import styles from "./mentor-pairs.module.css";

type Props = {
  documentId: string; title: string; initial: string;
  blocks: readonly { id: string; text: string; level?: number }[];
  current: () => boolean;
  verify: (id: string, quote: string) => boolean;
  onClose: () => void;
  onComment: (id: string, quote: string, text: string) => boolean;
};

const clean = (s: string) => s.trim().normalize("NFC");
const excerpt = (s: string) => Array.from(s.trimStart()).slice(0, 180).join("").trimEnd();
const messages = {
  signedOut: "Prijava je istekla.",
  denied: "Pristup razgovoru nije dostupan.",
  invalid: "Provjeri podatke, duljinu teksta i odabir nastavnika.",
  unknown: "Nije moguće potvrditi stanje razgovora. Osvježi prikaz prije nastavka.",
  conflict: "Razgovor se promijenio. Pregledaj najnoviji prijedlog.",
  changed: "Odlomak se promijenio. Provjeri rad prije nastavka.",
};

const draftKey = (item: MentorItem) => [item.id, item.side, item.revision].join("/");
type Message = { side: MentorItem["side"] | ""; text: string; label: string };
type Discussion = { item: MentorItem; notes: Message[] };
type Conversations = { feed: ExchangeFeed; discussions: Map<string, Discussion> };

// Prefer the recorded rounds, even after skipped revisions or a reopened discussion.
// Older servers expose only the last objection. Never infer an author for missed rounds.
function update(previous: Conversations | null, feed: ExchangeFeed): Conversations {
  const discussions = new Map<string, Discussion>();
  for (const item of feed.items) {
    if (item.lane !== "mentors") continue;
    if (item.history) {
      const notes: Message[] = [];
      for (const round of item.history) {
        notes.push({ side: round.proposedBy, text: round.proposal, label: "Prijedlog" });
        notes.push({ side: round.proposedBy === "lead" ? "second" : "lead", text: round.objection, label: "Napomena za doradu" });
      }
      discussions.set(item.id, { item, notes });
      continue;
    }
    const old = previous?.discussions.get(item.id);
    const same = old && old.item.side === item.side && old.item.revision <= item.revision;
    const last = same ? old.item : undefined;
    const notes = same ? [...old.notes] : [];
    const returned = last?.proposal && !last.final && item.revision > last.revision &&
      (!item.final || item.revision > last.revision + 1);
    if (returned) {
      notes.push({ side: last.proposedBy, text: last.proposal, label: "Prijedlog" });
    }
    if (item.objection && (returned || item.objection !== last?.objection)) {
      // If intermediate revisions were missed, the author is unknown.
      const direct = returned && item.revision === last.revision + 1;
      const side = direct && last.proposedBy ? (last.proposedBy === "lead" ? "second" : "lead") : "";
      notes.push({ side, text: item.objection, label: "Napomena za doradu" });
    }
    discussions.set(item.id, { item, notes });
  }
  return { feed, discussions };
}

export function MentorPairs(props: Props) {
  return <Conversation key={props.documentId} {...props} />;
}

// The caller is identified by the session. No role switch, author name or
// evidence of acceptance is supplied by the sandbox or sent in a command.
function Conversation({ documentId, blocks, initial, title, current, verify, onClose, onComment }: Props) {
  const [person] = useState(pagePerson);
  const [view, setView] = useState<Conversations | null>(null);
  const here = () => current() && person === pagePerson();
  const feed = here() ? view?.feed : null;
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [anchor, setAnchor] = useState(initial);
  const [other, setOther] = useState("");
  const [topic, setTopic] = useState("");
  const [lead, setLead] = useState("");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const generation = useRef(0);

  const items = (feed?.items ?? []).filter((item): item is MentorItem => item.lane === "mentors");
  const pair = selected === null ? items[0] : items.find(item => item.id === selected);
  const notes = pair ? view?.discussions.get(pair.id)?.notes ?? [] : [];
  const paragraphs = blocks.filter(b => !b.level && b.text.trim());
  const block = paragraphs.find(b => b.id === anchor) ?? (!anchor ? paragraphs[0] : undefined);
  const candidate = feed?.candidates.find(c => c.id === other);
  const entry = pair ? draftKey(pair) : "";
  const draft = drafts[entry] ?? "";
  const valid = pair && verify(pair.nodeId, pair.quote);

  function clearPrivate() {
    setView(null); setSelected(null); setDrafts({}); setTopic(""); setLead(""); setOther("");
  }

  async function load(command?: ExchangeCommand, pass?: MentorItem) {
    const attempt = ++generation.current;
    const active = () => generation.current === attempt && here();
    setBusy(true);
    setError("");
    try {
      if (!active()) { clearPrivate(); setError(messages.signedOut); return; }
      if (command) {
        const outcome = await writeExchange(documentId, command, active);
        if (!active()) return;
        if (outcome !== "ok") {
          setError(messages[outcome]);
          if (outcome !== "invalid") clearPrivate();
          return;
        }
        if (command.op === "create") {
          setTopic(""); setLead(""); setOther(""); setSelected(null);
        }
      }
      const result = await readExchange(documentId, "mentors", active);
      if (!active()) return;
      if (result.kind !== "ok") { setError(messages[result.kind]); clearPrivate(); return; }
      setView(previous => update(previous, result.data));
      setDrafts(previous => {
        const keep: Record<string, string> = {};
        for (const item of result.data.items) {
          if (item.lane !== "mentors") continue;
          const key = draftKey(item);
          if (previous[key]) keep[key] = previous[key];
        }
        return keep;
      });
      if (command?.lane === "mentors" && command.op === "create") {
        const created = result.data.items.find(item => item.lane === "mentors" && item.side === "lead" &&
          item.topic === command.topic && item.nodeId === command.nodeId && item.lead === command.lead &&
          !feed?.items.some(old => old.id === item.id));
        if (created) setSelected(created.id);
      }
      if (pass) {
        const confirmed = result.data.items.find(item => item.id === pass.id);
        if (confirmed?.lane !== "mentors" || !confirmed.final || confirmed.revision !== pass.revision ||
            confirmed.final !== pass.final || confirmed.nodeId !== pass.nodeId || confirmed.quote !== pass.quote) {
          setError(messages.conflict);
        } else if (!verify(confirmed.nodeId, confirmed.quote)) {
          setError(messages.changed);
        } else if (!onComment(confirmed.nodeId, confirmed.quote, confirmed.final)) {
          setError("Dovrši otvoreni komentar ili provjeri označeni odlomak prije prijenosa upute.");
        }
      }
    } catch {
      if (active()) { clearPrivate(); setError(messages.unknown); }
    } finally {
      if (generation.current === attempt) {
        if (!here()) { clearPrivate(); setError(messages.signedOut); }
        setBusy(false);
      }
    }
  }

  useEffect(() => {
    void load();
    return () => { generation.current++; };
  }, [documentId, current]);

  function invite() {
    if (busy || !candidate || !block || !clean(topic) || !clean(lead)) return;
    const quote = excerpt(block.text);
    if (!verify(block.id, quote)) return setError(messages.changed);
    void load({ lane: "mentors", op: "create", otherId: candidate.id, nodeId: block.id,
      quote, topic: clean(topic), lead: clean(lead) });
  }

  function send(op: "second" | "propose" | "approve" | "return") {
    if (busy || !pair || pair.final) return;
    if (!verify(pair.nodeId, pair.quote)) return setError(messages.changed);
    const base = { lane: "mentors" as const, id: pair.id, revision: pair.revision };
    if (op === "approve" || op === "return") {
      if (!pair.proposal || !pair.proposedBy || pair.side === pair.proposedBy) return;
      if (op === "approve") {
        if (!clean(draft)) void load({ ...base, op });
        return;
      }
    } else if (op === "second" ? pair.side !== "second" || pair.second : !pair.second || pair.proposal) return;
    if (clean(draft)) void load({ ...base, op, text: clean(draft) });
  }

  const field = (label: string, placeholder: string) => <TextArea label={label} placeholder={placeholder} rows={3} value={draft} maxLength={1800} busy={busy}
    onChange={event => { const text = event.target.value; setDrafts(old => ({ ...old, [entry]: text })); }} />;
  const submit = (op: "second" | "propose" | "return", label: string) =>
    <Button tone={op === "return" ? "secondary" : "primary"} onClick={() => send(op)} disabled={busy || !clean(draft)}>{op === "second" && <Icon name="plus" />}{label}</Button>;

  return <section className={styles.review} aria-label="Dva mentora">
    <header>
      <Button tone="secondary" onClick={onClose} autoFocus>Natrag u Studio</Button>
      <span>{title}</span>
      <Button tone="secondary" onClick={() => void load()} disabled={busy}>Osvježi</Button>
    </header>
    <div className={styles.content}>
      <h1>Dva mentora</h1>
      <p>Uskladi različite preporuke za isti dio rada.</p>
      {busy && <p role="status">Provjeravam razgovore…</p>}
      {(!here() || error) && <p role="alert">{here() ? error : messages.signedOut}</p>}
      {feed && <div className={styles.columns}>
        <div className={styles.stack}>
          {!pair && selected ? <p>Razgovor više nije dostupan.</p> : !pair ? <section className={styles.panel}>
            <div className={styles.between}>
              <h2>Uključi komentora</h2>
              <Button tone="quiet" disabled={busy} onClick={() => {
                setTopic(""); setOther(""); setLead(""); setError("");
                if (items.length) setSelected(null); else onClose();
              }}><Icon name="close" />Odustani</Button>
            </div>
            {!feed.candidates.length ? <p>Još nijedan drugi nastavnik nema pristup ovom radu.</p> :
              !paragraphs.length ? <p>Za raspravu je potreban odlomak rada.</p> : <>
              <Select label="Dio rada" value={block?.id ?? ""} placeholder="Odaberi odlomak" disabled={busy}
                options={paragraphs.map((b, i) => ({ value: b.id, label: (i + 1) + ". " + excerpt(b.text) }))}
                onChange={e => setAnchor(e.target.value)} />
              <Select label="Komentor" placeholder="Odaberi nastavnika" value={candidate?.id ?? ""} disabled={busy}
                options={feed.candidates.map(c => ({ value: c.id, label: c.name }))} onChange={e => setOther(e.target.value)} />
              <TextField label="O čemu želite dogovor?" placeholder="Jedna odluka vezana uz ovaj odlomak." value={topic} maxLength={180} busy={busy} onChange={e => setTopic(e.target.value)} />
              <TextArea label="Mentorski prijedlog" placeholder="Kako predlažete da se pitanje riješi?" value={lead} maxLength={1800} busy={busy} onChange={e => setLead(e.target.value)} />
              <Button onClick={invite} disabled={busy || !candidate || !block || !clean(topic) || !clean(lead)}><Icon name="chats" />Otvori raspravu</Button>
            </>}
            <p>Raspravu čitate samo vas dvoje. Studentu možeš poslati dogovorenu uputu nakon potvrde druge strane.</p>
          </section> : <>
          <section className={styles.panel} key={pair.id}>
            <div className={styles.between}>
              <div className={styles.kicker}>Usklađivanje preporuka</div>
              <span className={styles.tag} data-done={!!pair.final}>{pair.final ? "Dogovoreno" : "Otvoreno"}</span>
            </div>
            <h2>{pair.topic}</h2>
            <details><summary>Prikaži dio rada</summary><blockquote>{pair.quote}</blockquote></details>
            <div className={styles.people}>{(["lead", "second"] as const).map(side =>
              <section key={side} data-own={side === pair.side}>
                <small>{side === "lead" ? "Mentor" : "Komentor"}</small>
                <strong>{side === pair.side ? "Ti" : pair.otherName}</strong>
                <p>{pair[side] || "Čeka se prijedlog."}</p>
              </section>)}</div>
            {notes.length > 0 && <details open={!pair.final} key={pair.final ? "closed" : "open"}>
              <summary>Razmjena mišljenja ({notes.length})</summary>
              <div className={styles.stack}>
                {notes.map((note, i) => <div key={i} className={styles.bubble}>
                  <strong>{note.side ? (note.side === pair.side ? "Ti" : pair.otherName) + ", " : ""}{note.label}</strong>
                  <p>{note.text}</p>
                </div>)}
                {!pair.history && <p>Prikazane su poruke dostupne od otvaranja ovog pregleda.</p>}
              </div>
            </details>}
          </section>
          <section className={styles.panel}>
            {pair.proposal && !pair.final && <>
              <div className={styles.kicker}>Prijedlog ({pair.proposedBy === pair.side ? "ti" : pair.otherName})</div>
              <blockquote>{pair.proposal}</blockquote>
            </>}
            {pair.final && <><div className={styles.kicker}>Zajednička uputa</div><blockquote>{pair.final}</blockquote></>}
            {!valid ? <p role="alert">{messages.changed}</p> : pair.final ? <>
              <p>U nacrt komentara prelazi samo uputa. Pregledaj je prije slanja.</p>
              <Button onClick={() => void load(undefined, pair)} disabled={busy}>Prenesi uputu u komentar</Button>
            </> : !pair.second ? pair.side === "second" ? <>
              {field("Preporuka komentora", "Opiši svoje viđenje.")}{submit("second", "Dodaj preporuku")}
            </> : <p>Čeka se preporuka komentora.</p> : !pair.proposal ? <>
              {field("Prijedlog zajedničke upute", "Što točno student treba napraviti?")}{submit("propose", "Zatraži potvrdu druge strane")}
            </> : pair.proposedBy === pair.side ? <p>Čeka se potvrda druge strane.</p> : <>
              {field("Napomena za doradu", "Što još treba uskladiti?")}
              <div className={styles.actions}>
                <Button disabled={busy || !!clean(draft)} onClick={() => send("approve")}><Icon name="check" />Potvrdi dogovor</Button>
                {(pair.history?.length ?? 0) >= 50
                ? <p>Ovaj razgovor dosegnuo je 50 dorada. Za daljnju raspravu otvori novi razgovor.</p>
                : submit("return", "Vrati na doradu")}
              </div>
            </>}
          </section>
          </>}
        </div>
        <aside className={styles.panel} aria-label="Dogovori uz rad">
          <div className={styles.between}><h3>Dogovori uz rad</h3><span className={styles.tag}>{items.length}</span></div>
          {!items.length && <div className={styles.blank}>Još nema dogovora.</div>}
          {items.map((item, index) => <button key={item.id} disabled={busy} type="button" aria-pressed={pair?.id === item.id}
            onClick={() => { setSelected(item.id); setError(""); }}>
            <span className={styles.index} data-done={!!item.final}>{item.final ? <Icon name="check" size={16} /> : index + 1}</span>
            <span><strong>{item.topic}</strong><small>{item.otherName}, {item.final ? "Dogovoreno" : item.proposal ? "Čeka potvrdu" : "Otvoreno"}</small></span>
            <Icon name="right" size={16} />
          </button>)}
          <Button tone="secondary" disabled={busy} onClick={() => { setSelected(""); setError(""); }}><Icon name="plus" />Nova rasprava</Button>
        </aside>
      </div>}
    </div>
  </section>;
}
