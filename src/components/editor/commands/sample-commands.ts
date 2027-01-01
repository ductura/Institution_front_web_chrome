/**
 * ED-OGL-3: the sample's commands (tools.js `cmds`, workspace.js `toolsMap`), each with the sample's own name and
 * Lucide glyph, and what answers it in our editor. `ours` is the id of our palette command; null means no command
 * of ours is the same function, and `reason` says why (a later step owns it, it lives outside the editor, or there
 * is no door to open it). The palette still lists every one in the sample's place: through a door where the page
 * has one (palette.ts), otherwise disabled with the reason a student reads (`sampleHint`). Nothing is faked.
 */
import { commandNamesHr as names } from "./command-names.hr";
import type { PaletteGroup } from "./palette-groups";

export type SampleCommand = { group: PaletteGroup; id: string; name: string; icon: string; ours: string | null; reason?: string };

export const SAMPLE_COMMANDS: readonly SampleCommand[] = [
  { group: "Rad", id: "newWork", name: "Novi rad", icon: "FilePlus2", ours: null, reason: "izvan editora" },
  { group: "Rad", id: "works", name: "Moji radovi", icon: "Folders", ours: null, reason: "izvan editora" },
  { group: "Rad", id: "lekta", name: "Lekta", icon: "GraduationCap", ours: null, reason: "ED-OGL-PREDAJA" },
  { group: "Rad", id: "facts", name: "Podaci o radu", icon: "FileText", ours: null, reason: "ED-OGL-PANELI" },
  { group: "Rad", id: "rules", name: "Zahtjevi fakulteta i nastavnika", icon: "GraduationCap", ours: "rules" },
  { group: "Rad", id: "history", name: "Povijest rada", icon: "History", ours: "history" },
  { group: "Rad", id: "compare", name: "Usporedi predaje", icon: "Columns2", ours: "compare" },
  { group: "Rad", id: "export", name: "Izvoz rada", icon: "FileDown", ours: null, reason: "ED-OGL-PREDAJA" },
  { group: "Rad", id: "submit", name: "Predaja rada", icon: "Send", ours: null, reason: "ED-OGL-PREDAJA" },
  { group: "Rad", id: "rehearsal", name: "Proba predaje", icon: "ClipboardCheck", ours: null, reason: "ED-OGL-PREDAJA" },
  { group: "Rad", id: "visibility", name: "Što vidi mentor?", icon: "Eye", ours: null, reason: "ED-OGL-PREDAJA" },
  { group: "Pogled", id: "mode:write", name: "Pisanje", icon: "PenLine", ours: null, reason: "ED-OGL-1 ljuska" },
  { group: "Pogled", id: "mode:read", name: "Čitanje", icon: "BookOpen", ours: null, reason: "ED-OGL-1 ljuska" },
  { group: "Pogled", id: "right:check", name: "Provjera rada", icon: "ListChecks", ours: "tab:review" },
  { group: "Pogled", id: "focus", name: "Fokus", icon: "Maximize", ours: "focus" },
  { group: "Pogled", id: "settings", name: "Prikaz i čitanje", icon: "SlidersHorizontal", ours: "reading" },
  { group: "Pogled", id: "panels", name: "Prilagodi panele", icon: "LayoutGrid", ours: null, reason: "ED-OGL-PANELI" },
  { group: "Pogled", id: "custom", name: "Prilagodi alate", icon: "LayoutGrid", ours: "customise" },
  { group: "Pogled", id: "stats", name: "Statistika rada", icon: "ChartNoAxesColumn", ours: "stats" },
  { group: "Pogled", id: "shortcuts", name: "Prečaci", icon: "Keyboard", ours: "shortcuts" },
  { group: "Pogled", id: "about", name: "Vodič kroz editor", icon: "CircleHelp", ours: "firstSteps" },
  { group: "Pogled", id: "role", name: "Promijeni ulogu", icon: "Eye", ours: null, reason: "ED-OGL-NASTAVNIK" },
  { group: "Uz tekst", id: "find", name: "Pronađi", icon: "Search", ours: "find" },
  { group: "Uz tekst", id: "right:mentor", name: "Razgovori", icon: "MessagesSquare", ours: "tab:comments" },
  { group: "Uz tekst", id: "newComment", name: "Komentiraj", icon: "MessageSquareText", ours: "comment" },
  { group: "Uz tekst", id: "plan", name: "Plan dorade", icon: "ClipboardCheck", ours: null, reason: "ED-OGL-PREDAJA" },
  { group: "Uz tekst", id: "minutes", name: "Zapisnici konzultacija", icon: "NotebookPen", ours: null, reason: "ED-OGL-NASTAVNIK" },
  { group: "Uz tekst", id: "right:sources", name: "Izvori", icon: "BookOpen", ours: "tab:sources" },
  { group: "Uz tekst", id: "right:assist", name: "Pomoćnik", icon: "Lightbulb", ours: "tab:assistant" },
  { group: "Uz tekst", id: "notes", name: "Moje bilješke", icon: "NotebookPen", ours: "notes" },
  { group: "Uz tekst", id: "library", name: "Prilozi i isječci", icon: "FolderOpen", ours: null, reason: "ED-OGL-PANELI" },
  { group: "Uz tekst", id: "planner", name: "Cilj, rokovi i zadaci", icon: "Target", ours: null, reason: "ED-OGL-PANELI" },
  { group: "Uz tekst", id: "timer", name: "Vrijeme za pisanje", icon: "Timer", ours: "timer" },
  // Answered through readingOf (palette.ts), the reading the toolbar's Uredi menu starts.
  { group: "Uz tekst", id: "readAloud", name: "Čitaj naglas", icon: "Volume2", ours: null, reason: "kroz čitanje naglas" },
  { group: "Pregled", id: "changes", name: "Izmjene od zadnje predaje", icon: "GitCompare", ours: null, reason: "ED-OGL-PREDAJA" },
  { group: "Pregled", id: "prevChange", name: "Prethodna izmjena", icon: "ArrowLeft", ours: "prevChange" },
  { group: "Pregled", id: "nextChange", name: "Sljedeća izmjena", icon: "ArrowRight", ours: "nextChange" },
  { group: "Pregled", id: "outline", name: "Prve rečenice", icon: "ScanText", ours: null, reason: "ED-OGL-PANELI" },
  { group: "Pregled", id: "seams", name: "Prijelazi u tekstu", icon: "Waypoints", ours: null, reason: "ED-OGL-PANELI" },
  { group: "Pregled", id: "terms", name: "Česti pojmovi", icon: "WholeWord", ours: null, reason: "ED-OGL-PANELI" },
  { group: "Pregled", id: "holes", name: "Mjesta za dopunu", icon: "SquarePen", ours: null, reason: "ED-OGL-PANELI" },
  { group: "Pregled", id: "defense", name: "Priprema za obranu", icon: "Speech", ours: "defenceSkeleton" },
  { group: "Pregled", id: "helpWriting", name: "Smjernice za pisanje", icon: "Lightbulb", ours: "textHelp" },
  { group: "Pregled", id: "origin", name: "Izmjene i podrijetlo", icon: "FileClock", ours: null, reason: "ED-OGL-PREDAJA" },
  { group: "Pregled", id: "shape", name: "Duljina rečenica", icon: "ChartNoAxesColumn", ours: null, reason: "ED-OGL-PANELI" },
  { group: "Pregled", id: "rowParts", name: "Sadržaj i komentari", icon: "ListTree", ours: null, reason: "ED-OGL-PANELI" },
  // Answered through the pageFormat dialog door (palette.ts) where the toolbar offers it.
  { group: "Dokument", id: "page", name: "Oblik stranice", icon: "FileText", ours: null, reason: "kroz dijalog oblika stranice" },
  { group: "Dokument", id: "citationStyle", name: "Stil citiranja", icon: "Quote", ours: null, reason: "nema vrata u paleti" },
  { group: "Dokument", id: "docx", name: "Preuzmi DOCX", icon: "FileDown", ours: "docx" },
  { group: "Dokument", id: "print", name: "Ispis i PDF", icon: "Printer", ours: "print" },
  { group: "Dokument", id: "copy", name: "Stavi tekst rada u međuspremnik", icon: "Copy", ours: "copy" },
  { group: "Dokument", id: "duplicate", name: "Napravi radnu kopiju", icon: "CopyPlus", ours: null, reason: "izvan editora" },
  // The sample's "Stil i poravnanje" opens a style and alignment menu; our "Tekst" only sets body text, so it is not the same function.
  { group: "Pisanje", id: "style", name: "Stil i poravnanje", icon: "Type", ours: null, reason: "nema vrata u paleti" },
  { group: "Pisanje", id: "structure", name: "Struktura", icon: "ListTree", ours: null, reason: "kroz prozor Struktura rada" },
  { group: "Pisanje", id: "chapter", name: "Novo poglavlje", icon: "Plus", ours: "chapter" },
  { group: "Pisanje", id: "editWork", name: "Naslov i profil", icon: "PencilLine", ours: null, reason: "izvan editora" },
  { group: "Pisanje", id: "order", name: "Redoslijed poglavlja", icon: "ListOrdered", ours: null, reason: "ED-OGL-PANELI" },
  { group: "Pisanje", id: "bookmark", name: "Označi mjesto", icon: "Bookmark", ours: null, reason: "nema vrata u paleti" },
  { group: "Pisanje", id: "stash", name: "Spremi isječak", icon: "BookmarkPlus", ours: null, reason: "kroz prozor Osobni isječak" },
  // The sample's window (dialog-request "variant"); the toolbar's Umetni item keeps both wordings in the text.
  { group: "Pisanje", id: "variant", name: "Varijante odlomka", icon: "CopyPlus", ours: null, reason: "kroz prozor Druga varijanta odlomka" },
  { group: "Umetanje", id: "chapter", name: "Novo poglavlje", icon: "Plus", ours: "chapter" },
  { group: "Umetanje", id: "cite", name: "Navod", icon: "AtSign", ours: "cite" },
  { group: "Umetanje", id: "source", name: "Novi izvor", icon: "BookOpen", ours: "newSource" },
  { group: "Umetanje", id: "table", name: "Tablica", icon: "Table2", ours: "table" },
  { group: "Umetanje", id: "image", name: "Slika", icon: "Image", ours: "image" },
  { group: "Umetanje", id: "footnote", name: "Fusnota", icon: "Asterisk", ours: "footnote" },
  { group: "Umetanje", id: "xref", name: "Unakrsna uputnica", icon: "Hash", ours: "xref" },
  { group: "Umetanje", id: "link", name: "Poveznica", icon: "Link", ours: null, reason: "kroz palette-sample-c" },
  { group: "Umetanje", id: "math", name: "Formula", icon: "Sigma", ours: null, reason: "kroz palette-sample-c" },
  { group: "Umetanje", id: "inline", name: "Formula unutar retka", icon: "Sigma", ours: null, reason: "kroz palette-sample-c" },
  { group: "Umetanje", id: "chem", name: "Kemijska formula", icon: "FlaskConical", ours: null, reason: "kroz palette-sample-c" },
  { group: "Umetanje", id: "code", name: "Kôd", icon: "CodeXml", ours: null, reason: "kroz palette-sample-c" },
  { group: "Umetanje", id: "hole", name: "Mjesto za dopunu", icon: "SquarePen", ours: "hole" },
  { group: "Umetanje", id: "chars", name: "Znakovi", icon: "Omega", ours: "specialChar" },
  { group: "Umetanje", id: "pageBreak", name: "Prijelom stranice", icon: "SeparatorHorizontal", ours: null, reason: "kroz palette-sample-c" },
  { group: "Umetanje", id: "part", name: "Dijelovi rada", icon: "Blocks", ours: null, reason: "kroz palette-sample-c" },
  { group: "Umetanje", id: "toc", name: "Sadržaj", icon: "ListTree", ours: "sheetToc" },
  { group: "Umetanje", id: "cover", name: "Naslovnica", icon: "BookText", ours: null, reason: "kroz palette-sample-c" },
  { group: "Umetanje", id: "importDoc", name: "Uvezi Word ili tekst", icon: "FileUp", ours: "importFile" },
  { group: "Umetanje", id: "bank", name: "Vlastite fraze", icon: "BookMarked", ours: "phrase" },
  { group: "Oblikovanje", id: "undo", name: "Poništi", icon: "Undo2", ours: "undo" },
  { group: "Oblikovanje", id: "redo", name: "Ponovi", icon: "Redo2", ours: "redo" },
  { group: "Oblikovanje", id: "bold", name: "Podebljano", icon: "Bold", ours: "bold" },
  { group: "Oblikovanje", id: "italic", name: "Kurziv", icon: "Italic", ours: "italic" },
  { group: "Oblikovanje", id: "underline", name: "Podcrtano", icon: "Underline", ours: "underline" },
  { group: "Oblikovanje", id: "strike", name: "Precrtano", icon: "Strikethrough", ours: null, reason: "kroz palette-sample-c" },
  { group: "Oblikovanje", id: "sub", name: "Indeks", icon: "Subscript", ours: null, reason: "kroz palette-sample-c" },
  { group: "Oblikovanje", id: "sup", name: "Eksponent", icon: "Superscript", ours: null, reason: "kroz palette-sample-c" },
  { group: "Oblikovanje", id: "list", name: names.bulletItem, icon: "List", ours: "bulletItem" },
  { group: "Oblikovanje", id: "number", name: names.numberedList, icon: "ListOrdered", ours: "numberedList" },
  { group: "Oblikovanje", id: "quote", name: names.quote, icon: "Quote", ours: "quote" },
  { group: "Oblikovanje", id: "highlight", name: "Marker", icon: "Highlighter", ours: null, reason: "kroz palette-sample-c" },
  { group: "Oblikovanje", id: "clean", name: "Ukloni oblikovanje", icon: "RemoveFormatting", ours: null, reason: "kroz palette-sample-c" },
  // Answered through removeLink (palette.ts) when the cursor is in a link.
  { group: "Oblikovanje", id: "unlink", name: "Ukloni poveznicu", icon: "Unlink2", ours: null, reason: "kroz uklanjanje poveznice" },
  { group: "Oblikovanje", id: "tables", name: "Uredi tablicu", icon: "Table2", ours: null, reason: "kroz palette-sample-c" },
  { group: "Oblikovanje", id: "moveUp", name: "Pomakni odlomak gore", icon: "MoveUp", ours: "moveParagraphUp" },
  { group: "Oblikovanje", id: "moveDown", name: "Pomakni odlomak dolje", icon: "MoveDown", ours: "moveParagraphDown" },
  // Answered through moveSentenceFromMenu (palette.ts), the toolbar's Uredi items and Alt+Up/Down.
  { group: "Oblikovanje", id: "sentenceUp", name: "Pomakni rečenicu gore", icon: "ArrowUp", ours: null, reason: "kroz pomak rečenice" },
  { group: "Oblikovanje", id: "sentenceDown", name: "Pomakni rečenicu dolje", icon: "ArrowDown", ours: null, reason: "kroz pomak rečenice" },
  { group: "Oblikovanje", id: "transform", name: "Velika i mala slova", icon: "CaseSensitive", ours: null, reason: "kroz palette-sample-c" },
  { group: "Oblikovanje", id: "toFoot", name: "Odabir u fusnotu", icon: "Asterisk", ours: "toFootnote" },
  { group: "Literatura", id: "importBib", name: "Uvoz izvora", icon: "FileUp", ours: null, reason: "nema vrata u paleti" },
  { group: "Literatura", id: "bibliography", name: "Uskladi literaturu", icon: "Library", ours: null, reason: "nema vrata u paleti" },
];

/** The palette id of a sample entry no command of ours answers in that group. */
export const sampleEntryId = (entry: Pick<SampleCommand, "id">): string => `sample:${entry.id}`;

/** The sample entry behind a `sample:` palette id. */
export const sampleEntryOf = (id: string, group: string): SampleCommand | undefined =>
  id.startsWith("sample:") ? SAMPLE_COMMANDS.find((entry) => entry.group === group && sampleEntryId(entry) === id) : undefined;
