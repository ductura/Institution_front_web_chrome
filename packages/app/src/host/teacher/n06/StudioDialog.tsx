"use client";

import { CloseButton } from "@ductura/ui";
import { DucturaMark, SegmentedControl, fold } from "@ductura/ui";
import { useEffect, useRef, useState } from "react";
import { pinReplay, replayLink } from "../../shared/replay-entry/entry";
import { reviewPath } from "../work/review/model";
import styles from "./studio-dialog.module.css";

export type StudioTool = "voice" | "comments" | "mentor" | "tools" | "search" | "appearance" | "changes" | "timeline" | "sources";

type Props = {
  workHref: string; submitted: boolean; title?: string; version?: number;
  voice?: boolean; available?: Partial<Record<StudioTool, boolean>>;
  onClose: () => void; onTool: (tool: StudioTool) => void;
};

const icons = {
  back: "M20 12H4m7-7-7 7 7 7", next: "m9 6 6 6-6 6", close: "M5 5l14 14m0-14L5 19",
  arrow: "M5 19 18 6M7 6h11v11", search: "M17 17l5 5M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0Z",
  cap: "M1 9l11-5 11 5-11 5L1 9Zm5 3v5q6 5 12 0v-5m4-2v8",
  talk: "M3 19V6q0-3 3-3h12q3 0 3 3v8q0 3-3 3H8l-5 4ZM7 8h10M7 12h6",
  book: "M12 6Q8 3 2 4v15q7-1 10 2 3-3 10-2V4q-6-1-10 2v15",
  check: "M8 5H4v17h16V5h-4M8 3h8v4H8ZM8 14l3 3 5-6",
  desk: "M2 3h20v7H2ZM2 14h12v7H2Zm16 0h4v7h-4Z",
  compare: "M2 3h8v18H2Zm12 0h8v18h-8Z",
  history: "M2 4v6h6M3 10a9 9 0 1 1 2 9M12 7v6l4 2",
  play: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM10 8v8l6-4Z",
  file: "M4 2h10l6 6v14H4ZM14 2v6h6M8 13h8M8 17h5",
  graph: "M3 20v-6m6 6V9m6 11V8m6 12V3M2 10l6-5 6-1 4-3",
  theme: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 2v20M16 4v16M20 6v12",
  people: "M3 21v-2q0-5 5-5h4q5 0 5 5v2M14 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0Zm4-4q6 4 0 8m1 4q3 1 3 6",
  list: "M3 5h1m4 0h13M3 12h1m4 0h13M3 19h1m4 0h13",
};
function Icon({ name, size = 17 }: { name: keyof typeof icons; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><path d={icons[name]} /></svg>;
}

function ManuscriptNote() {
  return <div className={styles.art} aria-hidden="true">
    <svg viewBox="0 0 320 180" width="100%" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      <g transform="rotate(-6 145 90)" strokeWidth="1.5">
        <rect x="76" y="16" width="123" height="148" rx="5" fill="var(--studio-panel)" />
        <path d="M94 41h52" strokeWidth="4" />
        <path d="M94 57h86M94 65h78M94 73h83M94 81h54M94 104h85M94 112h78M94 120h82M94 128h47" opacity=".55" />
        <path d="M92 73h87" stroke="var(--studio-gold)" strokeWidth="9" opacity=".28" />
        <path d="M184 73h35" stroke="var(--studio-gold)" strokeDasharray="3 4" />
      </g>
      <g stroke="var(--studio-gold)" strokeWidth="2">
        <path d="M222 35h42q7 0 7 7v24q0 7-7 7h-31l-13 11V73q-6 0-6-7V42q0-7 8-7Z" fill="var(--studio-panel)" />
        <path d="M227 49h32M227 58h20" />
      </g>
    </svg>
  </div>;
}

type Entry = [label: string, icon: keyof typeof icons, destination: StudioTool | { href: string }, keywords?: string];
type Group = [title: string, icon: keyof typeof icons, entries: Entry[]];

// Only commands with a real destination in this work. The server still decides which actions are available there.
function directory(work: string, submitted: boolean, version?: number): Group[] {
  const onlySubmitted = (entry: Entry): Entry[] => submitted ? [entry] : [];
  const versions: Entry = ["Usporedba verzija", "compare", { href: work + "/usporedba" }, "dvije verzije"];
  const receipt: Entry = ["Potvrda predaje", "check", { href: work + "/predaja" }];
  return [
    ["Tekst i argumenti", "list", [
      ...onlySubmitted(versions),
      ["Od zadnjeg pregleda", "history", "changes", "promjene izmjene"],
      ["Pronađi u radu", "search", "search", "traži tekst"],
    ]],
    ["Istraživanje", "book", [
      ["Izvori i literatura", "book", "sources", "citati dokazi bibliografija"],
      ...onlySubmitted(["Podrijetlo teksta", "graph", { href: reviewPath(work, "podrijetlo") }, "karta"]),
      ...onlySubmitted(["Izjava", "file", { href: reviewPath(work, "izjava") }]),
    ]],
    ["Pregled", "check", [
      ["Komentari i prijedlozi", "talk", "comments", "odgovori"],
      ["Kriteriji i procjene", "check", "tools", "ocjena rubrika banka komentara međurokovi"],
      ["Sažetak procesa", "list", { href: work + "/sazetak" }],
      ["Reprodukcija", "play", { href: pinReplay(replayLink(work + "/reprodukcija", "studio"), version) }],
    ]],
    ["Radni prostor", "desk", [
      ["Čitaj naglas", "book", "voice", "čitanje glas brzina odlomak"],
      ["Prikaz", "theme", "appearance", "tema izgled papir veličina"],
      ["Razvoj rada", "graph", "timeline", "sesije vrijeme povijest"],
      ...onlySubmitted(["Pregled rada", "desk", { href: reviewPath(work, "tekst") }, "izvoz"]),
    ]],
    ["Obrana", "cap", [
      ["Priprema za razgovor", "talk", { href: work + "/priprema-razgovora" }, "pitanja"],
      ["Konzultacije", "people", { href: work + "/konzultacije" }, "zapisnici"],
      ["Mentorstvo", "book", "mentor", "etape poruke"],
      ...onlySubmitted(receipt),
    ]],
  ];
}

export default function StudioDialog({ workHref, submitted, title, version, voice, available, onClose, onTool }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("Sve");
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  const words = fold(query).trim().split(/\s+/);
  const results = directory(workHref, submitted, version).flatMap(([group, icon, tools]) => {
    const items = tools.filter(([label, , target, keywords = ""]) => {
      if (typeof target === "string" && (available?.[target] === false || (target === "voice" && !voice))) return false;
      if (filter !== "Sve" && (filter === "U radu") !== (typeof target === "string")) return false;
      const text = fold([group, label, keywords].join(" "));
      return words.every((word) => text.includes(word));
    });
    return items.length ? [{ group, icon, items }] : [];
  });
  const choose = (tool: StudioTool) => { onClose(); onTool(tool); };

  return <dialog ref={dialog} className={styles.dialog} aria-label="Studio" onCancel={onClose} onKeyDown={(e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.stopPropagation(); e.preventDefault(); search.current?.select();
    }
  }}>
    <header className={styles.header}>
      <button type="button" onClick={onClose} aria-label="Na rad"><Icon name="back" /><span>Na rad</span></button>
      <span className={styles.logo}><DucturaMark />Studio</span>
      <span className={styles.title}>{title} {version != null && <span>V{version}</span>}</span>
      <span className={styles.role}><Icon name="cap" />Nastavnik</span>
      <CloseButton type="button" onClick={onClose} aria-label="Zatvori Studio" />
    </header>
    <div className={styles.scroll}>
      <div className={styles.wrap}>
        <section className={styles.hero}>
          <div>
            <div className={styles.kicker}>Ductura &nbsp; / &nbsp; Mentorski rad</div>
            <h2>Od pitanja do obrane</h2>
            <p>Postavi pitanje uz tvrdnju i pogledaj na kojim dokazima student temelji svoj odgovor.</p>
            <div className={styles.actions}>
              <a href={workHref + "/priprema-razgovora"}><Icon name="talk" />Pripremi razgovor</a>
              <button type="button" onClick={() => choose("comments")}>Komentari <Icon name="arrow" size={16} /></button>
            </div>
          </div>
          <ManuscriptNote />
        </section>
        <div className={styles.find}>
          <SegmentedControl slide className={styles.switch} label="Izbor alata" value={filter}
            options={["Sve", "U radu", "Pogledi"].map(value => ({ value, label: value }))}
            onChange={value => { setFilter(value); setQuery(""); }} />
          <label className={styles.search}><Icon name="search" size={18} />
            <input ref={search} type="search" aria-label="Pretraži sve alate" placeholder="Naziv alata" autoComplete="off"
              value={query} onChange={(e) => { setQuery(e.target.value); setFilter("Sve"); }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.nativeEvent.isComposing) dialog.current?.querySelector<HTMLElement>("[data-studio-item]")?.click();
              }} />
          </label>
        </div>
        <div className={styles.directory}>
          {results.map(({ group, icon, items }) => <section key={group}>
            <h3><Icon name={icon} size={19} />{group}</h3>
            {items.map(([label, glyph, destination]) => {
              const content = <><Icon name={glyph} />{label}<Icon name="next" size={14} /></>;
              return typeof destination === "string"
                ? <button data-studio-item key={label} type="button" onClick={() => choose(destination)}>{content}</button>
                : <a data-studio-item key={label} href={destination.href}>{content}</a>;
            })}
          </section>)}
        </div>
        {results.length === 0 && <p className={styles.empty} role="status">Nema rezultata. Pokušaj dio naziva alata.</p>}
        <footer><a href="/aplikacija/studio60/index.html" target="_blank" rel="noopener noreferrer">Ogledni rad, 60 radnji</a><button type="button" onClick={onClose}><Icon name="book" />Pregledaj rad</button></footer>
      </div>
    </div>
  </dialog>;
}
