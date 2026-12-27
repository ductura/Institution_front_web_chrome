import { besidePointer, Button, ToolRing, type RingItem, type RingOpen, type RingPlace } from "@ductura/ui";
import { useRef, useState, type CSSProperties } from "react";

import styles from "./Catalog.module.css";
import type { CatalogState } from "./coverage";

// ED-KRUG-01: the tools of the approved prototype (ductura/.github, prototipovi/editor-krug) on a made-up sheet.
type Look = { bold?: boolean; italic?: boolean; underline?: boolean; mark?: string; block?: string };
const aa = (style?: CSSProperties) => ({ text: "Aa", style });
const marker = (id: string, label: string, mark: string): RingItem => ({ id, label, mark, sample: aa() });
const tools = (look: Look): RingItem[] => [
  { id: "bold", label: "Podebljano", style: { fontWeight: 700, fontSize: 19.5 }, sample: aa({ fontWeight: 700 }), checked: !!look.bold },
  { id: "italic", label: "Kurziv", style: { fontStyle: "italic" }, sample: aa({ fontStyle: "italic" }), checked: !!look.italic },
  { id: "underline", label: "Podcrtano", style: { textDecoration: "underline 1.2px", textUnderlineOffset: 4 }, sample: aa({ textDecoration: "underline", textUnderlineOffset: 5 }), checked: !!look.underline },
  { id: "mark", label: "Istakni", mark: "#f7dd6b", sample: aa(), items: [
    marker("#f7dd6b", "Žuto", "#f7dd6b"), marker("#b9e2b0", "Zeleno", "#b9e2b0"), marker("#b5d5f2", "Plavo", "#b5d5f2"), marker("#f3bfd2", "Ružičasto", "#f3bfd2"),
    { id: "no-mark", label: "Bez boje", sample: aa() },
  ] },
  { id: "list", label: "•  Popis", name: "Popis", sample: { text: "• Aa", style: { fontSize: 26 } }, items: [
    { id: "bullets", label: "•  Točke", name: "Točke", sample: { text: "• Aa", style: { fontSize: 26 } } },
    { id: "numbers", label: "1.  Brojevi", name: "Brojevi", sample: { text: "1. Aa", style: { fontSize: 26 } } },
    { id: "text", label: "Bez popisa", sample: aa({ fontSize: 26 }) },
  ] },
  { id: "heading", label: "Naslov", style: { fontSize: 25, fontWeight: 600 }, sample: aa({ fontSize: 42, fontWeight: 700 }), items: [
    { id: "h1", label: "Naslov 1", style: { fontSize: 25, fontWeight: 600 }, sample: aa({ fontSize: 44, fontWeight: 700 }) },
    { id: "h2", label: "Naslov 2", style: { fontSize: 22, fontWeight: 600 }, sample: aa({ fontSize: 35, fontWeight: 700 }) },
    { id: "h3", label: "Naslov 3", style: { fontSize: 20, fontWeight: 600, fontStyle: "italic" }, sample: aa({ fontSize: 28, fontWeight: 700, fontStyle: "italic" }) },
    { id: "text", label: "Obični tekst", sample: aa({ fontSize: 26 }) },
  ] },
];
const BLOCKS = new Set(["bullets", "numbers", "h1", "h2", "h3", "text"]);

function apply(look: Look, { id, mark }: RingItem): Look {
  if (BLOCKS.has(id)) return { ...look, block: id };
  if (mark || id === "no-mark") return { ...look, mark };
  const key = id as "bold" | "italic" | "underline";
  return { ...look, [key]: !look[key] };
}

const SENTENCES = ["Kućno kompostiranje smanjuje količinu biootpada koji kućanstvo predaje komunalnoj službi.", "U ovom poglavlju prikazuje se koliko kućanstava kompostira i što ih na to potiče.", "Podaci su ogledni i služe samo za isprobavanje kruga."];

function Sheet() {
  const sheet = useRef<HTMLDivElement>(null);
  const [looks, setLooks] = useState<Look[]>(SENTENCES.map(() => ({})));
  const [preview, setPreview] = useState<RingItem | null>(null);
  const [open, setOpen] = useState<RingOpen>(false);
  // The place is kept on the sheet, so it stays by its text when the page scrolls.
  const [at, setAt] = useState<{ sentence: number; x: number; y: number; id: number } | null>(null);
  const sentence = (i: number) => sheet.current?.querySelector(`[data-sentence="${i}"]`) ?? null;
  const put = (i: number, x: number, y: number) => {
    const box = sheet.current!.getBoundingClientRect();
    setAt({ sentence: i, x: x - box.left, y: y - box.y, id: (at?.id ?? 0) + 1 });
  };
  const place = (): RingPlace | null => {
    const box = sheet.current?.getBoundingClientRect();
    const text = at && sentence(at.sentence)?.getBoundingClientRect();
    if (!box || !text) return null;
    return { x: box.left + at.x, y: box.y + at.y, textStart: text.y, textEnd: text.bottom, left: box.left, right: box.right, ceiling: 0 };
  };
  const shown = looks.map((look, i) => (preview && i === at?.sentence ? apply(look, preview) : look));
  return (
    <div className={styles.ringSheet}>
      <Button onClick={() => { const last = [...sentence(0)!.getClientRects()].at(-1)!; put(0, last.right + 16, last.bottom + 16); }}>Označi prvu rečenicu</Button>
      <div ref={sheet} className={styles.ringPaper} data-open={open || undefined} data-block={shown[at?.sentence ?? 0]?.block}
        onPointerUp={(e) => {
          const hit = (e.target as Element).closest("[data-sentence]");
          const { x, y } = besidePointer(e);
          if (hit) put(Number(hit.getAttribute("data-sentence")), x, y);
          else setAt(null);
        }}>
        {SENTENCES.map((text, i) => {
          const look = shown[i] ?? {};
          return (
            <span key={text} data-sentence={i} data-chosen={i === at?.sentence || undefined} style={{
              fontWeight: look.bold ? 700 : undefined, fontStyle: look.italic ? "italic" : undefined, textDecoration: look.underline ? "underline" : undefined, background: look.mark,
            }}>{text} </span>
          );
        })}
      </div>
      <ToolRing key={at?.id} label="Alati za pisanje" items={tools(looks[at?.sentence ?? 0] ?? {})} place={place} makeRoom={(px) => window.scrollBy({ top: px, behavior: "instant" })}
        open={open} onOpenChange={setOpen} onPreview={setPreview}
        onPick={(item) => { setPreview(null); setLooks(looks.map((look, i) => (i === at?.sentence ? apply(look, item) : look))); }} />
    </div>
  );
}

const none = (text: string, items: readonly RingItem[]) => (
  <>
    <p>{text}</p>
    <ToolRing label="Alati za pisanje" items={items} place={() => null} open={false} onOpenChange={() => undefined} onPreview={() => undefined} onPick={() => undefined} />
  </>
);

export const toolRingEntries: Record<"ToolRing", Record<CatalogState, () => React.JSX.Element>> = {
  ToolRing: {
    prazno: () => none("Bez alata nema ni točke.", []),
    učitavanje: () => none("Dok se rad otvara, točke nema.", tools({})),
    greška: () => none("Kad mjesta u tekstu više nema, točke nema.", tools({})),
    puno: () => <Sheet />,
    onemogućeno: () => none("Kad se rad samo čita, točke nema.", tools({})),
  },
};
