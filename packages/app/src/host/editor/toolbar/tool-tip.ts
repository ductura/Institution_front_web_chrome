// WEB-2131: the tool tip of a toolbar button (#tbTip in the prototype): name, shortcut and one sentence.
// Timing as in the prototype: a mouse shows it after 380 ms (60 ms when one is already open) and hides it after
// 80 ms; the keyboard shows it on focus; a held touch shows it after 450 ms and hides it 1.8 s after release.
import { editorShortcutLabel, type ShortcutPlatform } from "../../shared/platform/shortcut-platform";
import { ariaKeyShortcuts } from "../shortcuts/shortcut-definitions";
import { toolbarBehaviourHr as t } from "./messages.hr";

export const TIP_DELAY_MS = 380;
export const TIP_DELAY_WARM_MS = 60;
export const TIP_HIDE_MS = 80;
export const TIP_HOLD_MS = 450;
export const TIP_TOUCH_HIDE_MS = 1800;
/** The gap to the button and to the edge of the screen. */
export const TIP_GAP_PX = 8;

/** One sentence for each tool of the toolbar, by its id. */
export const TOOL_DESCRIPTIONS: Readonly<Record<string, string>> = {
  undo: "Vraća zadnju promjenu u tekstu.",
  redo: "Ponovno primjenjuje poništenu promjenu.",
  paragraph: "Obični odlomak teksta.",
  heading1: "Naslov rada.",
  heading2: "Naslov poglavlja.",
  heading3: "Podnaslov u poglavlju.",
  bold: "Podebljava označeni tekst.",
  italic: "Ukošuje označeni tekst.",
  underline: "Podcrtava označeni tekst.",
  strike: "Precrtava označeni tekst.",
  underlineStyle: "Dvostruko, točkasto, crtkano ili valovito podcrtavanje u odabranoj boji.",
  textColor: "Boja slova označenog teksta.",
  textColorLast: "Boji označeni tekst zadnjom odabranom bojom.",
  sub: "Spušta označeni tekst u indeks, kao 2 u H₂O.",
  sup: "Podiže označeni tekst u eksponent, kao 2 u m².",
  clean: "Uklanja podebljano, kurziv, podcrtano, precrtano, indeks, eksponent i isticanje s označenog teksta.",
  look: "Preuzima izgled teksta uz pokazivač i daje ga riječi, označenom tekstu ili odlomku koji zatim kliknete.",
  bulletList: "Pretvara odlomak u popis s točkama.",
  numberedList: "Pretvara odlomak u numerirani popis.",
  quote: "Označeni odlomak postaje blok-citat.",
  marker: "Boja pozadinu označenog teksta da ga lakše pronađeš.",
  cite: "Označi tekst koji preuzimaš iz izvora i poveži ga s izvorom.",
  quick: "Dodaj izvor i odmah ga citiraj.",
  phrases: "Akademske fraze (ili upiši /fraza).",
  align: "Poravnaj odlomak lijevo, po sredini, desno ili obostrano.",
  footnote: "Dodaj bilješku na dnu stranice.",
  table: "Umetni tablicu na mjesto kursora.",
  char: "Umetni znak kojeg nema na tipkovnici.",
  comment: "Dodaj komentar ili pitanje uz označeni tekst.",
  hole: "Označi mjesto koje ćeš provjeriti poslije, pa nastavi pisati.",
  marks: "Zabilježi odlomak kojem se želiš vratiti.",
  insert: "Umetni tablicu, sliku, fusnotu, formulu ili unakrsnu referencu.",
  convert: "Pretvori odlomak u citat ili fusnotu, pomakni rečenicu ili slušaj tekst.",
  cntHole: "Broj mjesta koja si označio za provjeru. Klikni za skok na sljedeće.",
  cntCmt: "Broj otvorenih komentara u radu. Klikni za skok na sljedeći.",
  cntSrc: "Broj navoda koji još nisu povezani s izvorom. Klikni za skok na sljedeći.",
  send: "Pokazuje što još čeka prije nego mentoru pošalješ rad.",
  find: "Traži i zamijeni tekst u radu.",
  view: "Promijeni izgled lista, pomoć u pisanju i stil citiranja.",
  export: "Preuzmi rad kao Word, pogledaj ispis ili kopiraj tekst.",
  focus: "Sakrij sve osim lista da se lakše skoncentriraš.",
  commands: "Sve naredbe editora na jednom mjestu.",
  help: "Kratke upute za pisanje u editoru.",
  history: "Ranije spremljene verzije ovog rada.",
  read: "Čita rad naglas, uz izbor glasa.",
  more: t.moreDescription,
  blockStyle: t.blockStyleDescription,
};

/** ED-DIZ (alatna traka, Daniel 9. 12.): the small label above the name, by the tool's id. */
export const TOOL_GROUPS: Readonly<Record<string, string>> = {
  undo: "Pisanje", redo: "Pisanje", blockStyle: "Pisanje", paragraph: "Pisanje", heading1: "Pisanje", heading2: "Pisanje",
  heading3: "Pisanje", bold: "Pisanje", italic: "Pisanje", underline: "Pisanje", strike: "Pisanje",
  underlineStyle: "Pisanje", textColor: "Pisanje", textColorLast: "Pisanje",
  sub: "Pisanje", sup: "Pisanje", clean: "Pisanje", look: "Pisanje", marker: "Pisanje", bulletList: "Pisanje", numberedList: "Pisanje",
  quote: "Pisanje", align: "Pisanje",
  footnote: "Izvori i bilješke", table: "Umetanje", char: "Umetanje",
  cite: "Izvori i bilješke", quick: "Izvori i bilješke", comment: "Izvori i bilješke", hole: "Izvori i bilješke", marks: "Izvori i bilješke",
  insert: "Umetanje", convert: "Umetanje", phrases: "Umetanje",
  cntHole: "Provjera i slanje", cntCmt: "Provjera i slanje", cntSrc: "Provjera i slanje", send: "Provjera i slanje",
  history: "Dokument", read: "Dokument",
  find: "Dokument", view: "Dokument", export: "Dokument", focus: "Dokument", commands: "Dokument", help: "Dokument", more: "Dokument",
};

/** The group label of a tool; null when it has none. */
export function toolGroup(id: string): string | null {
  return TOOL_GROUPS[id] ?? null;
}

/**
 * ED-DIZ (alatna traka, Daniel 9. 12.): a button of the student's row (outside the toolbar widget) as a tool: its id is
 * `data-tool` or `data-counter`; its name is the aria-label (without the menu's "▾" and a counter's ": 3") or its text.
 */
export function rowToolInfo(button: {
  getAttribute(name: string): string | null; textContent: string | null;
  closest?(selector: string): { getAttribute(name: string): string | null } | null;
}): { id: string; name: string; shortcut: string | undefined } | null {
  // Pomoć's menu button sits in a wrapper that carries its data-tool.
  const id = button.getAttribute("data-tool") ?? button.getAttribute("data-counter") ?? button.closest?.("[data-tool]")?.getAttribute("data-tool") ?? null;
  if (!id) return null;
  const raw = button.getAttribute("aria-label") ?? button.textContent ?? "";
  const name = raw.replace(/\s*▾\s*$/, "").replace(/:\s*\d+\s*$/, "").replace(/\s+/g, " ").trim();
  const shortcut = button.getAttribute("aria-keyshortcuts")?.split(" ")[0] || undefined;
  return name === "" ? null : { id, name, shortcut };
}

export type ToolTip = { name: string; shortcut: string | null; description: string | null };

/** What the tip of a button says; null for a button with no name. `shortcut` is the display form ("Ctrl+B"). */
export function toolTip(id: string, name: string, shortcut?: string | null): ToolTip | null {
  const label = name.trim();
  if (label === "") return null;
  return { name: label, shortcut: shortcut?.trim() || null, description: TOOL_DESCRIPTIONS[id] ?? null };
}

/** The "Control+B" of aria-keyshortcuts in the form people read: "Ctrl+B". */
export function displayShortcut(aria: string | undefined): string | null {
  if (!aria) return null;
  return aria.replace("Control", "Ctrl").replace("Meta", "⌘");
}

/** Underline is a toolbar-specific binding; other entries use the editor definitions. */
export function toolbarAriaShortcut(id: string, mac: boolean): string | undefined {
  return id === "underline" ? (mac ? "Meta+U" : "Control+U") : ariaKeyShortcuts(id, mac);
}

/** Translate the displayed hint only. The button keeps its actual ARIA binding. */
export function displayToolbarShortcut(id: string, aria: string | undefined, platform: ShortcutPlatform | undefined): string | null {
  if (platform !== "apple-mobile" && platform !== "unknown") return displayShortcut(aria);
  const control = toolbarAriaShortcut(id, false);
  const command = toolbarAriaShortcut(id, true);
  if (!control || !command || (aria !== control && aria !== command)) return displayShortcut(aria);
  return editorShortcutLabel(platform, control.replace("Control", "Ctrl"), command.replace("Meta", "Cmd"));
}

export type TipPlace = { left: number; top: number };

/** Centred below the button, 8 px away, and kept 8 px inside the screen. */
export function tipPlace(button: { left: number; width: number; bottom: number }, tip: { width: number }, viewport: { width: number }): TipPlace {
  const centred = button.left + button.width / 2 - tip.width / 2;
  const left = Math.max(TIP_GAP_PX, Math.min(centred, viewport.width - tip.width - TIP_GAP_PX));
  return { top: button.bottom + TIP_GAP_PX, left };
}

/** How long to wait before showing for this kind of input. */
export function showDelay(input: "mouse" | "keyboard" | "touch", warm: boolean): number {
  if (input === "keyboard") return 0;
  if (input === "touch") return TIP_HOLD_MS;
  return warm ? TIP_DELAY_WARM_MS : TIP_DELAY_MS;
}
