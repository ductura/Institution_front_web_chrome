// E18: what the DOCX (server) and the LaTeX (web) export write, set against the
// verified rules of one faculty profile in the sample work (ogledni-rad, Lekta).
// PDF is the DOCX through LibreOffice on the server, so it follows the DOCX.
// Run from a checkout of Institution_server:
//   cd institution_server && TSX_TSCONFIG_PATH=<web>/packages/app/tsconfig.json pnpm exec tsx <this file> [profile id]
import { readFileSync } from "node:fs";
import { createRequire, registerHooks } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

// The web modules import style sheets, which Node cannot load.
registerHooks({
  load: (url, context, next) =>
    url.endsWith(".css") ? { format: "module", source: "export default {}", shortCircuit: true } : next(url, context),
});

const load = (file) => import(pathToFileURL(resolve("server", file)).href);
const web = new URL("../../../packages/app/", import.meta.url);
// Their JSX is compiled for a global React under this loader.
globalThis.React = createRequire(new URL("package.json", web))("react");
const { buildExportModel } = await load("downloads/export/model.ts");
const { renderDocx } = await load("downloads/export/docx.ts");
const { pageSetupOf } = await load("downloads/export/faculty-page.ts");
const { buildTex } = await import(new URL("src/host/editor/stem/latex.ts", web).href);

const source = readFileSync(new URL("public/ogledni-rad/profiles.js", web), "utf8");
const lekta = new Function(`${source}; return LEKTA;`)();
const wanted = process.argv[2] ?? "fpzg-politologija-zavrsni";
const profile = Object.values(lekta.profiles).find((p) => p.id === wanted);
if (!profile || profile.status !== "verified") throw new Error(`Nema provjerenog profila ${wanted}`);
const r = profile.r;

const rule = (name, value) => ({
  ruleId: `${profile.id}--${name}`,
  label: name,
  category: "format",
  value,
  status: "verified",
});
const format = {
  profileId: profile.id,
  packageVersion: "1",
  font: r.font[0],
  size: r.size[0],
  spacing: r.spacing,
  citationStyle: null,
  titlePageTemplateId: null,
  declarationId: null,
  tableLines: "grid",
  tableWhole: null,
  rules: [rule("margins", r.margins), rule("page-numbers", r.requirePageNumbers === true)],
};

const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const text = (value) => ({ type: "text", text: value, marks: [] });
const nodes = [
  { type: "heading", id: id(1), level: 1, children: [text("Uvod")] },
  { type: "paragraph", id: id(2), children: [text("Odlomak s kvačicama: čćđšž.")] },
];
const doc = { schemaVersion: 5, sources: [], nodes };
const labels = {
  listing: "Ispis", table: "Tablica", image: "Slika", source: "Izvor:",
  imageUnavailable: "Slika nije dostupna.", literature: "Literatura", boxes: {},
  citations: new Proxy({}, { get: () => () => "" }),
};
const cover = {
  institution: "Izmišljeno sveučilište", unit: "Izmišljeni fakultet",
  workType: "Završni rad", student: "Demo Student", mentor: "Demo Mentor",
};
const bytes = renderDocx(buildExportModel(doc, labels, { kind: "legacy" }), cover, pageSetupOf(format, "word"));

// The export writes stored (uncompressed) ZIP entries, so the XML is in the bytes as is.
const docx = new TextDecoder().decode(bytes);
const tex = buildTex(doc, {
  title: "Uvod",
  citations: { inText: () => "", entry: () => "", order: () => [] },
});
const twips = (cm) => Math.round((cm / 2.54) * 1440);
const has = (where, needle) => (typeof needle === "string" ? where.includes(needle) : needle.test(where));
const margins = ["top", "right", "bottom", "left"];
const sameMargins = new Set(margins.map((side) => r.margins[side])).size === 1;

const rows = [
  ["font", r.font[0], has(docx, `w:ascii="${r.font[0]}"`), /Times|newtx|mathptmx/.test(tex)],
  ["veličina", `${r.size[0]} pt`, has(docx, `<w:sz w:val="${r.size[0] * 2}"/>`), has(tex, `[${r.size[0]}pt`)],
  ["prored", r.spacing, has(docx, `w:line="${r.spacing * 240}"`), r.spacing === 1.5 && has(tex, "\\onehalfspacing")],
  ["margine", margins.map((s) => r.margins[s]).join("/") + " cm",
    margins.every((s) => new RegExp(`<w:pgMar[^>]*w:${s}="(${twips(r.margins[s])}|${twips(r.margins[s]) + 1})"`).test(docx)),
    sameMargins && has(tex, `margin=${r.margins.top}cm`)],
  ["A4", r.requireA4 === true, has(docx, 'w:w="11906" w:h="16838"'), has(tex, "a4paper")],
  ["obostrano poravnanje", r.justify === true, /<w:jc w:val="both"\/>/.test(docx), !has(tex, "\\raggedright")],
  ["sadržaj", r.requireToc === true, /TOC \\o|instrText[^<]*TOC/.test(docx), has(tex, "\\tableofcontents")],
  ["brojevi stranica", r.requirePageNumbers === true, /PAGE/.test(docx), !has(tex, "\\pagestyle{empty}")],
];
const mark = (ok) => (ok ? "da" : "NE");
console.log(`Profil: ${profile.label} (${profile.id}, provjereno ${profile.at})\n`);
console.log("| pravilo | traži | DOCX | LaTeX |\n| --- | --- | --- | --- |");
for (const [name, value, inDocx, inTex] of rows)
  console.log(`| ${name} | ${value === true ? "da" : value} | ${mark(inDocx)} | ${mark(inTex)} |`);
