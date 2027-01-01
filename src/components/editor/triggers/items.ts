import type { Editor } from "@tiptap/core";
import type { ResolvedPos } from "@tiptap/pm/model";

import { canBeHeading } from "../../../../packages/editor-core/src/editor/citation";
import { crossReferenceTargets, type CrossReferenceGroup } from "../../../../packages/editor-core/src/editor/cross-references";
import { TOOL_NAMES } from "../commands/tool-names";
import { appChange } from "../origin/origin-tracker";
import { editorTriggersHr as t } from "./messages.hr";

export type Source = {
  id: string;
  label: string;
  title: string;
  search: string;
  notes?: readonly { id: string; page: string; text: string }[];
};

export type Command = keyof typeof t.command;
type BuiltIn = "provjera" | "izvor" | "naslov" | "poglavlje" | "potpoglavlje" | "citat" | "tekst" | "numerirano" | "popis";
export type Actions = {
  cite?: (sourceId: string, page: string) => void;
  addSource?: (author: string) => void;
  /** ED-POB-126: writes a cross-reference to the chosen place. */
  refer?: (targetId: string) => void;
  commands?: Partial<Record<Exclude<Command, BuiltIn | "navod">, () => void>>;
};
type BuiltInChain = ReturnType<Editor["chain"]>;
/** Commands whose content the current text schema cannot hold (NF2-P25: shema v4). */
const NEW_SCHEMA: ReadonlySet<Command> = new Set(["tablica", "slika"]);
/** NAR-7: inserts the toolbar answers for: some with their add-on on, the rest where the work allows them. */
const ADD_ON: ReadonlySet<Command> = new Set(["kemija", "kôd"]);
const TOOLBAR: ReadonlySet<Command> = new Set(["poveznica", "znak", "prijelom", "sadržaj", "dijelovi", "naslovnica", "formula", "uretku"]);
export const builtIn: Record<BuiltIn, (chain: BuiltInChain) => BuiltInChain> = {
  // Placeholders the application writes: no kind of origin (ORIG-VRSTA-WEB).
  provjera: (chain) => chain.command(appChange()).insertContent("[?] "),
  izvor: (chain) => chain.command(appChange()).insertContent("[izvor] "),
  naslov: (chain) => chain.setNode("heading", { level: 1 }),
  poglavlje: (chain) => chain.setNode("heading", { level: 2 }),
  potpoglavlje: (chain) => chain.setNode("heading", { level: 3 }),
  citat: (chain) => chain.toggleNode("quote", "paragraph"),
  tekst: (chain) => chain.setNode("paragraph"),
  numerirano: (chain) => chain.toggleNode("orderedItem", "paragraph"),
  popis: (chain) => chain.toggleNode("bulletItem", "paragraph"),
};

const HEADINGS: ReadonlySet<Command> = new Set(["naslov", "poglavlje", "potpoglavlje"]);
const BLOCKS: ReadonlySet<Command> = new Set([...HEADINGS, "citat", "numerirano", "popis"]);

/** Why the block at the caret cannot become what the command asks for, or null: without it the command would do nothing. */
export function blockedHere(id: Command, at: ResolvedPos): string | null {
  // A box holds paragraphs only.
  if (BLOCKS.has(id) && at.depth > 1) return t.inBox;
  return HEADINGS.has(id) && !canBeHeading(at.parent) ? t.textOnly : null;
}

export type Trigger = { mode: "at" | "slash" | "cite"; query: string; from: number; to: number };
export type Item = { id: string; label: string; tex?: string; hint: string; disabled?: boolean; run?: () => void; transform?: (chain: BuiltInChain) => BuiltInChain };

/** NAR-3: what is typed and what is searched, without case and signs: "biljeska" finds "bilješka", "dj" finds "đ". */
const folded = (text: string): string => text.toLocaleLowerCase("hr").replace(/đ/gu, "dj").normalize("NFD").replace(/\p{M}/gu, "");

/** ED-POB-126: only a kind of place may be followed by more words, "@slika kompost" or "@poglavlje 1.2". */
const PLACE_KINDS = new Set("slika tablica formula jednadžba ispis kod poglavlje naslov definicija teorem lema korolar primjer napomena".split(" ").map(folded));
const PLACE_QUERY = /(?:^|[\s(\uFFFC])@(([\p{L}]{1,14})(?: [\p{L}\d.]{0,14}){1,3})$/u;

export function triggerAt(before: string, to: number): Trigger | null {
  const place = before.match(PLACE_QUERY);
  if (place?.[1] && place[2] && PLACE_KINDS.has(folded(place[2]))) return { mode: "at", query: place[1], from: to - place[1].length - 1, to };
  const match = before.match(/(?:^|[\s(\uFFFC])([@/])([\p{L}\d]{0,14})$/u);
  if (!match || match[2] === undefined) return null;
  return { mode: match[1] === "@" ? "at" : "slash", query: match[2], from: to - match[2].length - 1, to };
}

/** The tools of "Svi alati" each command answers for, so both find it by the same other names (tool-names.ts). */
const TOOLS_OF: Partial<Record<Command, readonly string[]>> = {
  navod: ["cite", "sample:bibliography"], fraza: ["phrase"], naslov: ["heading1"], poglavlje: ["heading2"], potpoglavlje: ["heading3"],
  citat: ["quote"], tekst: ["paragraph"], numerirano: ["numberedList"], popis: ["bulletItem"], tablica: ["table"], slika: ["image"],
  fusnota: ["footnote"], ref: ["xref"], poveznica: ["sample:link"], formula: ["sample:math"], uretku: ["sample:inline"],
  kemija: ["sample:chem"], kôd: ["sample:code"], znak: ["specialChar"], prijelom: ["sample:pageBreak"], sadržaj: ["sheetToc"],
  dijelovi: ["sample:part"], naslovnica: ["sample:cover"], predaje: ["compare"],
};
/** Words of a tool's other names that say what to do, not which tool: "/umetni" must not list every insert. */
const VERBS: ReadonlySet<string> = new Set(["umetni", "umetanje", "dodaj", "insert", "add"]);
const otherWords = (id: Command): string[] => [
  ...(id in t.aliases ? t.aliases[id as keyof typeof t.aliases] : []).map(folded),
  ...(TOOLS_OF[id] ?? []).flatMap((tool) => folded(TOOL_NAMES[tool] ?? "").split(/[\s,-]+/u)).filter((word) => word.length > 1 && !VERBS.has(word)),
];

/** How well a command answers the query: 0 by its own name, 1 by another word of its label or an alias; null not at all. */
function commandRank(id: Command, query: string): 0 | 1 | null {
  const label = folded(t.command[id][0]);
  if (folded(id).startsWith(query) || label.startsWith(query)) return 0;
  return [...label.split(" "), ...otherWords(id)].some((word) => word.startsWith(query)) ? 1 : null;
}

const PLACE_WORDS: Partial<Record<CrossReferenceGroup, string>> = { chapters: "poglavlje naslov", equations: "formula jednadžba", listings: "ispis kod" };

/** ED-POB-126: the places "@slika kompost" finds by kind, number and caption; `byKind` when the query names the whole kind. */
function placeItems(query: string, refer: Actions["refer"], at: ResolvedPos | undefined): { places: Item[]; byKind: boolean } {
  const type = at?.doc.type.schema.nodes.crossReference;
  const words = folded(query).split(" ").map((word) => word.replace(/\.+$/u, "")).filter(Boolean);
  const kind = words[0] ?? "";
  // Shorter queries are the start of an author's name.
  if (!refer || !at || !type || kind.length < 3 || at.parent.type.name === "heading"
    || !at.parent.canReplaceWith(at.index(), at.index(), type)) return { places: [], byKind: false };
  const byKind = PLACE_KINDS.has(kind);
  const places = crossReferenceTargets(at.doc).flatMap(({ id, group, label, tex }): Item[] => {
    const caption = folded(`${label} ${tex ?? ""}`).split(/[\s,()]+/u).map((word) => word.replace(/\.+$/u, "")).filter(Boolean);
    const kinds = PLACE_WORDS[group] ? folded(PLACE_WORDS[group]).split(" ") : caption.slice(0, 1);
    if (byKind && !kinds.includes(kind)) return [];
    if (!words.every((word) => [...kinds, ...caption].some((name) => name.startsWith(word)))) return [];
    return [{ id: `target:${id}`, label, tex, hint: t.placeGroups[group], run: () => refer(id) }];
  });
  return { places, byKind };
}

export function triggerItems(trigger: Trigger, sources: readonly Source[], actions: Actions, openCite: () => void, at?: ResolvedPos): Item[] {
  if (trigger.mode === "slash") {
    const typed = folded(trigger.query);
    const ranked = (Object.keys(t.command) as Command[]).map((id) => ({ id, rank: commandRank(id, typed) }));
    // The commands named by the query come first, each group in the order of the list.
    return [...ranked.filter(({ rank }) => rank === 0), ...ranked.filter(({ rank }) => rank === 1)].map(({ id }) => {
      const hint = t.command[id][1];
      const transform = id in builtIn ? builtIn[id as BuiltIn] : undefined;
      const run = id === "navod" && (actions.cite || actions.addSource) ? openCite : actions.commands?.[id as keyof NonNullable<Actions["commands"]>];
      const blocked = at ? blockedHere(id, at) : null;
      const disabled = blocked !== null || (!transform && !run);
      // ED-03 (NF2-P5): a command the pilot does not offer says why, beside its name.
      // ED-24 (NF2-P25): a table or figure also says what it waits for.
      const why = blocked ?? (ADD_ON.has(id) ? t.addOn : TOOLBAR.has(id) ? t.notHere : NEW_SCHEMA.has(id) ? `${t.notInPilot}, ${t.newSchema}` : t.notInPilot);
      return { id, label: `/${id}`, hint: disabled ? `${hint} (${why})` : hint, transform, run, disabled };
    });
  }

  const query = trigger.query.toLocaleLowerCase("hr");
  const matching = sources.filter((source) => !query || `${source.search} ${source.label} ${source.title}`.toLocaleLowerCase("hr")
    .split(/[\s,()]+/).some((word) => word.startsWith(query)));
  const items = (trigger.mode === "at" ? matching.slice(0, 8) : matching).flatMap((s): Item[] => {
    const row = (id: string, label: string, hint: string, page: string): Item => ({ id, label, hint,
      disabled: !actions.cite, run: () => actions.cite?.(s.id, page) });
    return [row(`source:${s.id}`, s.label, s.title.slice(0, 30), ""), ...(s.notes ?? []).map((note) =>
      row(`note:${s.id}:${note.id}`, `${s.label}, ${t.page.replace("{page}", note.page)}`, `${note.text.slice(0, 26)}…`, note.page))];
  });
  if (trigger.mode === "cite") return items;
  const { places, byKind } = placeItems(trigger.query, actions.refer, at);
  if (query.includes(" ")) return places.slice(0, 9);
  const rows = byKind ? [...places.slice(0, Math.max(5, 9 - items.length)), ...items]
    : [...items.slice(0, 9 - Math.min(4, places.length)), ...places];
  return [...rows.slice(0, 9), { id: "add", label: t.addSource, hint: trigger.query ? t.author.replace("{query}", trigger.query) : t.sourceHint,
    disabled: !actions.addSource, run: () => actions.addSource?.(trigger.query.charAt(0).toLocaleUpperCase("hr") + trigger.query.slice(1)) }];
}

export function moveItem(items: readonly Item[], active: number, direction: 1 | -1): number {
  const start = active === -1 && direction === -1 ? 0 : active;
  for (let step = 1; step <= items.length; step++) {
    const index = (start + direction * step + items.length) % items.length;
    if (!items[index]?.disabled) return index;
  }
  return -1;
}
