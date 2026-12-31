// Round trip of one invented work: server export to DOCX, server import of that
// file, then a list of what did not come back. Exits 1 when text is lost.
// Run from a checkout of Institution_server, which holds both readers:
//   cd institution_server && pnpm exec tsx <this file>
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const load = (file) => import(pathToFileURL(resolve("server", file)).href);
const { buildExportModel } = await load("downloads/export/model.ts");
const { renderDocx } = await load("downloads/export/docx.ts");
const { readDocxV4 } = await load("import/docx/read-docx-v4.ts");
const { IMPORT_READ_LIMITS } = await load("contracts/import/limits.ts");

let n = 0;
const id = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
const text = (value, marks = []) => ({ type: "text", text: value, marks });
const node = (type, value, more = {}) => ({ type, id: id(), ...more, children: [text(value)] });
const letters = "Ččću žabe đak šuma: ČĆĐŠŽ čćđšž, „navodnici” – crtica…";
const doc = {
  schemaVersion: 5,
  sources: [],
  nodes: [
    node("heading", "1. Uvod – čćđšž", { level: 1 }),
    node("paragraph", letters, { align: "justify" }),
    node("heading", "1.1. Određenje pojma", { level: 2 }),
    node("heading", "1.1.1. Šire značenje", { level: 3 }),
    node("paragraph", "Središnji odlomak.", { align: "center" }),
    node("paragraph", "Desno poravnat odlomak.", { align: "right" }),
    node("paragraph", "Uvučen jednom.", { indent: 1 }),
    node("paragraph", "Uvučen tri puta.", { indent: 3 }),
    {
      type: "paragraph",
      id: id(),
      children: [
        text("Podebljano", ["bold"]),
        text(" ukošeno", ["italic"]),
        text(" podcrtano", ["underline"]),
        text(" precrtano", ["strike"]),
        text(" x"),
        text("2", ["sup"]),
        { type: "footnote", text: "Bilješka s kvačicama: čćđšž." },
      ],
    },
    node("bulletItem", "Prva natuknica"),
    node("bulletItem", "Ugniježđena natuknica", { level: 1 }),
    node("orderedItem", "Prva stavka"),
    node("orderedItem", "Druga stavka"),
    node("quote", "Dulji navod u zasebnom odlomku."),
    {
      type: "table",
      id: id(),
      header: true,
      stripes: false,
      landscape: false,
      title: "Izmišljeni podaci",
      source: "izrada autora",
      rows: [
        ["Grad", "Udio"],
        ["Šibenik", "12 %"],
      ],
    },
  ],
};
const none = () => "";
const labels = {
  listing: "Ispis",
  table: "Tablica",
  image: "Slika",
  source: "Izvor:",
  imageUnavailable: "Slika nije dostupna.",
  citations: new Proxy({}, { get: () => none }),
  literature: "Literatura",
  boxes: {},
};
const cover = {
  institution: "Izmišljeno sveučilište",
  unit: "Izmišljeni fakultet",
  workType: "Seminarski rad",
  student: "Demo Student",
  mentor: "Demo Mentor",
};

const bytes = renderDocx(buildExportModel(doc, labels, { kind: "legacy" }), cover);
const read = await readDocxV4(bytes, IMPORT_READ_LIMITS, undefined, undefined, false, true, false);
if (!read.ok) throw new Error(`Uvoz odbijen: ${read.code}`);

const plain = (block) =>
  block.type === "table"
    ? block.rows.flat().join("|")
    : (block.children ?? []).map((child) => child.text ?? "").join("");
const back = read.content.nodes;
const lost = [];
const changed = [];
// The cover repeats the title, so the body starts at the first heading; blocks are matched in order.
let from = Math.max(back.findIndex((block) => block.type === "heading"), 0);
const matched = new Set();
for (const before of doc.nodes) {
  const value = plain(before);
  const at = back.findIndex((block, i) => i >= from && plain(block).trim().endsWith(value.trim()));
  const after = back[at];
  if (!after) {
    lost.push(`${before.type}: „${value.slice(0, 40)}”`);
    continue;
  }
  matched.add(after);
  from = at + 1;
  if (plain(after).trim() !== value.trim())
    changed.push(`„${value.slice(0, 30)}” tekst: „${plain(after).slice(0, 40)}”`);
  const say = (what, from, to) =>
    from !== to && changed.push(`„${value.slice(0, 30)}” ${what}: ${from} → ${to}`);
  say("vrsta", before.type, after.type);
  say("razina", before.level ?? 0, after.level ?? 0);
  say("poravnanje", before.align ?? "left", after.align ?? "left");
  say("uvlaka", before.indent ?? 0, after.indent ?? 0);
  const marks = (block) =>
    [...new Set((block.children ?? []).flatMap((child) => child.marks ?? []))]
      .map((mark) => (typeof mark === "string" ? mark : mark.type))
      .filter((mark) => mark !== "imported" && mark !== "paste")
      .sort()
      .join("+");
  say("oznake", marks(before) || "-", marks(after) || "-");
}
const footnotes = back.flatMap((b) => (b.children ?? []).filter((c) => c.type === "footnote"));
if (footnotes.length === 0) lost.push("fusnota");

console.log(`Blokova: izvorno ${doc.nodes.length}, nakon uvoza ${back.length}`);
console.log(`Izgubljen tekst (${lost.length}):`, lost);
console.log(`Promijenjeno (${changed.length}):`, changed);
console.log("Čitač je izostavio:", read.omitted, read.formattingOmitted);
console.log("Dodani blokovi:", back.filter((b) => !matched.has(b)).map((b) => `${b.type}: ${plain(b).slice(0, 40)}`));
process.exitCode = lost.length > 0 ? 1 : 0;
