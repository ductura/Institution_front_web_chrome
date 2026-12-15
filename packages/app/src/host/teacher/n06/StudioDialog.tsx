"use client";

import { fold } from "@ductura/ui";
import { useEffect, useId, useRef, useState } from "react";
import { pinReplay, replayLink } from "../n09/entry";
import { reviewPath } from "../work/review/model";
import { BrandMark } from "./StudioIcons";
import styles from "./studio-dialog.module.css";

export type StudioTool = "comments" | "mentor" | "tools" | "search" | "appearance" | "changes" | "timeline" | "sources";

type Props = {
  workHref: string; submitted: boolean; title?: string; version?: number;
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

// The Studio 60 engraving is decorative. It never represents an assessment or a graph of the student's work.
const points = ["19 125", "94 58", "100 196", "192 132", "243 37", "257 220", "313 107", "405 72", "412 177", "478 116"];
function Engraving() {
  const dots = useId();
  return <div className={styles.art}><svg aria-hidden="true" viewBox="-12 -5 518 268" fill="none" stroke="#a68650" width="100%">
    <defs><pattern id={dots} width="13" height="13" patternUnits="userSpaceOnUse">
      <circle cx="7" cy="7" r=".75" fill="#80602c" opacity=".27" stroke="none" /></pattern></defs>
    <rect x="-20" width="560" height="270" fill={`url(#${dots})`} stroke="none" />
    <g opacity=".43"><ellipse cx="198" cy="132" rx="157" ry="78" transform="rotate(-23 198 132)" />
      <circle cx="192" cy="132" r="118" strokeDasharray="3 5" /><circle cx="192" cy="132" r="107" />
      <circle cx="313" cy="107" r="90" /><circle cx="313" cy="107" r="95" strokeDasharray="1 3" /></g>
    <path strokeWidth="1.25" d="M19 125 94 58 192 132 100 196ZM94 58 243 37 313 107 257 220 100 196M192 132 313 107 405 72 478 116 412 177 313 107M243 37 192 132 257 220" />
    {points.map((p, i) => <g key={p} transform={`translate(${p})`}>
      <circle r={i === 3 ? 34 : i === 6 ? 19 : 8} fill="#fdfbf4" />
      <circle r={i === 3 ? 29 : i === 6 ? 15 : 4} fill={i === 3 ? "#262825" : i % 3 === 0 ? "#ab7832" : "#dab675"} stroke="none" />
    </g>)}
    <g transform="translate(170 115) scale(1.14)" stroke="none"><BrandMark /></g>
  </svg></div>;
}

type Entry = [label: string, icon: keyof typeof icons, destination: StudioTool | { href: string }, keywords?: string];
type Group = [title: string, icon: keyof typeof icons, entries: Entry[]];

// Only commands with a real destination in this work. The server still decides which actions are available there.
function directory(work: string, submitted: boolean, version?: number): Group[] {
  const versions: Entry = ["Usporedba verzija", "compare", { href: work + "/usporedba" }, "dvije verzije"];
  const receipt: Entry = ["Potvrda predaje", "check", { href: work + "/predaja" }];
  return [
    ["Tekst i argumenti", "list", [
      ...(submitted ? [versions] : []),
      ["Od zadnjeg pregleda", "history", "changes", "promjene izmjene"],
      ["Pronađi u radu", "search", "search", "traži tekst"],
    ]],
    ["Istraživanje", "book", [
      ["Izvori i literatura", "book", "sources", "citati dokazi bibliografija"],
      ["Podrijetlo teksta", "graph", { href: reviewPath(work, "podrijetlo") }, "karta"],
      ["Izjava", "file", { href: reviewPath(work, "izjava") }],
    ]],
    ["Pregled", "check", [
      ["Komentari i prijedlozi", "talk", "comments", "odgovori"],
      ["Kriteriji i procjene", "check", "tools", "ocjena rubrika banka komentara međurokovi"],
      ["Sažetak procesa", "list", { href: work + "/sazetak" }],
      ["Reprodukcija", "play", { href: pinReplay(replayLink(work + "/reprodukcija", "studio"), version) }],
    ]],
    ["Radni prostor", "desk", [
      ["Prikaz", "theme", "appearance", "tema izgled papir veličina"],
      ["Razvoj rada", "graph", "timeline", "sesije vrijeme povijest"],
      ["Pregled rada", "desk", { href: reviewPath(work, "tekst") }, "izvoz"],
    ]],
    ["Obrana", "cap", [
      ["Priprema za razgovor", "talk", { href: work + "/priprema-razgovora" }, "pitanja"],
      ["Konzultacije", "people", { href: work + "/konzultacije" }, "zapisnici"],
      ["Mentorstvo", "book", "mentor", "etape poruke"],
      ...(submitted ? [receipt] : []),
    ]],
  ];
}

export default function StudioDialog({ workHref, submitted, title, version, onClose, onTool }: Props) {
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
      <span className={styles.logo}><BrandMark />Studio</span>
      <span className={styles.title}>{title} {version != null && <span>V{version}</span>}</span>
      <span className={styles.role}><Icon name="cap" />Nastavnik</span>
      <button type="button" onClick={onClose} aria-label="Zatvori Studio"><Icon name="close" size={20} /></button>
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
          <Engraving />
        </section>
        <div className={styles.find}>
          <div className={styles.switch} role="group" aria-label="Izbor alata">
            {["Sve", "U radu", "Pogledi"].map((item) => <button key={item} type="button" aria-pressed={filter === item}
              onClick={() => { setFilter(item); setQuery(""); }}>{item}</button>)}
          </div>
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
