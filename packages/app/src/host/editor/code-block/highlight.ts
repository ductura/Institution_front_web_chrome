// WEB-V21-STEM-KOD-BLOK: bojenje koda lokalnom bibliotekom (highlight.js jezgra, BSD-3), bez mreže.
// KOD-JEZICI-WEB: uz prvih sedam i C++, MATLAB, Verilog i VHDL (gramatike iz iste biblioteke).
// Čista funkcija: vraća raspone (od, do, razred) nad tekstom koda; tekst dokumenta se nikad ne mijenja.
// Kad biblioteka ne radi (ili jezik nije na popisu), rezultat je null i blok se prikazuje bez bojenja.
/** Isti popis kao `CODE_LANGUAGES` u shemi v4 (editor-core); zasebna kopija da paket ne ovisi o internoj datoteci. */
export const CODE_LANGUAGES = [
  "assembly", "bash", "c", "cpp", "csharp", "go", "html", "java", "javascript", "julia", "kotlin", "matlab", "php", "python", "r", "rust", "sql",
  "swift", "typescript", "verilog", "vhdl",
] as const;
export type CodeLanguage = (typeof CODE_LANGUAGES)[number];

export const isCodeLanguage = (value: unknown): value is CodeLanguage =>
  typeof value === "string" && (CODE_LANGUAGES as readonly string[]).includes(value);

/** Isto kao `OFFERED_CODE_LANGUAGES` u shemi: jezici koje izbornici nude i koje web sam upisuje (ED-POB-147). */
export const OFFERED_CODE_LANGUAGES: readonly CodeLanguage[] = ["c", "cpp", "html", "java", "javascript", "matlab", "python", "r", "sql", "verilog", "vhdl"];
export const isOfferedCodeLanguage = (value: unknown): value is CodeLanguage => (OFFERED_CODE_LANGUAGES as readonly unknown[]).includes(value);
/** Izbor u izborniku: ponuđeni jezici i jezik koji blok već ima, da ga spremanje ne izgubi. */
export const languageChoices = (current: CodeLanguage | null): readonly CodeLanguage[] =>
  current === null || isOfferedCodeLanguage(current) ? OFFERED_CODE_LANGUAGES : [...OFFERED_CODE_LANGUAGES, current];

/** Naslov ispisa: najviše 300 točaka koda (`MAX_CODE_CAPTION_CODE_POINTS`). */
export const MAX_CODE_CAPTION_CODE_POINTS = 300;

export type HighlightRange = { readonly from: number; readonly to: number; readonly className: string };

/** Ulaz iznad ovoga se ne boji (veliki ispis ne smije usporiti uređivanje). */
export const MAX_HIGHLIGHT_CODE_UNITS = 20000;

type Engine = (code: string, language: CodeLanguage) => string;
let engine: Engine | null = null;
let override: Engine | null = null;
let loading: Promise<void> | undefined;

export const canHighlight = (code: string, language: unknown): language is CodeLanguage =>
  isCodeLanguage(language) && code.length > 0 && code.length <= MAX_HIGHLIGHT_CODE_UNITS;

export const highlightReady = () => (override ?? engine) !== null;

export function loadHighlightEngine(): Promise<void> {
  return loading ??= import("./highlight-engine").then(({ defaultEngine }) => { engine = defaultEngine; });
}

/** Samo za testove: zamjena biblioteke (npr. onom koja baca); `null` vraća pravu. */
export function setHighlightEngine(next: Engine | null): void { override = next; }

const ENTITIES: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#x27;": "'", "&#39;": "'" };
const decode = (text: string) => text.replace(/&(?:amp|lt|gt|quot|#x27|#39);/g, (m) => ENTITIES[m] ?? m);

/**
 * Pretvara HTML koji biblioteka vraća u raspone nad izvornim tekstom. Vraća null ako se dekodirani tekst
 * ne poklapa s ulazom (tada se ne boji ništa, da raspon nikad ne pogodi krivo mjesto).
 */
export function rangesFromHtml(html: string, code: string): HighlightRange[] | null {
  const ranges: HighlightRange[] = [];
  const open: { from: number; className: string }[] = [];
  let at = 0;
  let text = "";
  for (const part of html.split(/(<span class="[^"]*">|<\/span>)/)) {
    const start = /^<span class="([^"]*)">$/.exec(part);
    if (start) { open.push({ from: at, className: start[1]! }); continue; }
    if (part === "</span>") {
      const top = open.pop();
      if (!top) return null;
      if (at > top.from) ranges.push({ from: top.from, to: at, className: top.className });
      continue;
    }
    const plain = decode(part);
    text += plain;
    at += plain.length;
  }
  if (open.length > 0 || text !== code) return null;
  return ranges;
}

/** Raspon bojenja za kod; null kad jezika nema, kod je predug ili biblioteka nije dostupna. */
export function highlightRanges(code: string, language: string | null | undefined): HighlightRange[] | null {
  const render = override ?? engine;
  if (!render || !canHighlight(code, language)) return null;
  try {
    return rangesFromHtml(render(code, language), code);
  } catch {
    return null;
  }
}

/** Broj redaka koda za stupac brojeva (prazan kod ima jedan redak). */
export function lineCount(code: string): number {
  return code.split("\n").length;
}
