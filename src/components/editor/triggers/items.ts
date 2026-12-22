import type { Editor } from "@tiptap/core";
import type { ResolvedPos } from "@tiptap/pm/model";

import { canBeHeading } from "../../../../packages/editor-core/src/editor/citation";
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
  commands?: Partial<Record<Exclude<Command, BuiltIn | "navod">, () => void>>;
};
type BuiltInChain = ReturnType<Editor["chain"]>;
/** Commands whose content the current text schema cannot hold (NF2-P25: shema v4). */
const NEW_SCHEMA: ReadonlySet<Command> = new Set(["tablica", "slika"]);
/** NAR-7: inserts the toolbar answers for: some with their add-on on, the rest where the work allows them. */
const ADD_ON: ReadonlySet<Command> = new Set(["formula", "uretku", "kemija", "kôd"]);
const TOOLBAR: ReadonlySet<Command> = new Set(["poveznica", "znak", "prijelom", "sadržaj", "dijelovi", "naslovnica"]);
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
export type Item = { id: string; label: string; hint: string; disabled?: boolean; run?: () => void; transform?: (chain: BuiltInChain) => BuiltInChain };

export function triggerAt(before: string, to: number): Trigger | null {
  const match = before.match(/(?:^|[\s(\uFFFC])([@/])([\p{L}\d]{0,14})$/u);
  if (!match || match[2] === undefined) return null;
  return { mode: match[1] === "@" ? "at" : "slash", query: match[2], from: to - match[2].length - 1, to };
}

/** NAR-3: what is typed and what is searched, without case and signs: "biljeska" finds "bilješka", "dj" finds "đ". */
const folded = (text: string): string => text.toLocaleLowerCase("hr").replace(/đ/gu, "dj").normalize("NFD").replace(/\p{M}/gu, "");

/** How well a command answers the query: 0 by its own name, 1 by another word of its label or an alias; null not at all. */
function commandRank(id: Command, query: string): 0 | 1 | null {
  const label = folded(t.command[id][0]);
  if (folded(id).startsWith(query) || label.startsWith(query)) return 0;
  const aliases: readonly string[] = id in t.aliases ? t.aliases[id as keyof typeof t.aliases] : [];
  return [...label.split(" "), ...aliases.map(folded)].some((word) => word.startsWith(query)) ? 1 : null;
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
  return [...items.slice(0, 9), { id: "add", label: t.addSource, hint: trigger.query ? t.author.replace("{query}", trigger.query) : t.sourceHint,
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
