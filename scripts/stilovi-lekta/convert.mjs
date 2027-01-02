// ED-FAK-02: the citation styles of Croatian faculties, taken from the pinned Lekta (packages/lekta/data/tools/citation-specs)
// into one data file for the editor and the server. Nothing is typed by hand: a template, the source it comes from and the
// date of the check are copied, the quoted text of the instructions is not.
//   node scripts/stilovi-lekta/convert.mjs              writes config/citation-styles/hr-faculties.json
//   node scripts/stilovi-lekta/convert.mjs --provjeri   fails when the file is not what the pin gives
import { readFileSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";

// Lekta imports without an extension; Node strips the types but wants the file named.
registerHooks({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context);
    } catch (error) {
      if (specifier.startsWith(".")) return next(`${specifier}.ts`, context);
      throw error;
    }
  },
});

const root = new URL("../../", import.meta.url);
const specs = new URL("packages/lekta/data/tools/citation-specs/", root);
const target = new URL("config/citation-styles/hr-faculties.json", root);
const read = (url) => JSON.parse(readFileSync(url, "utf8"));
const { engineStyleFor } = await import(new URL("packages/lekta/src/citations/citation-web.ts", root).href);

/** What stays behind: the proof of a rule (quotes of the instructions, worked examples). */
const PROOF = new Set(["provenance", "example", "evidence", "contradictions"]);
const bare = (value) =>
  Array.isArray(value)
    ? value.map(bare)
    : value !== null && typeof value === "object"
      ? Object.fromEntries(Object.entries(value).filter(([key]) => !PROOF.has(key)).map(([key, v]) => [key, bare(v)]))
      : value;

export function convert() {
  const index = read(new URL("verified-index.json", specs));
  const styles = index.map((entry) => {
    const spec = read(new URL(`verified/${entry.file}`, specs));
    const head = {
      id: entry.file.replace(/\.json$/, ""),
      facultyId: spec.facultyId,
      styleToken: spec.styleToken,
      outcome: spec.outcome,
      label: spec.label,
      sourceLabel: spec.sourceLabel,
      verifiedAt: spec.verifiedAt,
      ...(spec.scopeProgramContains ? { scopeProgramContains: spec.scopeProgramContains } : {}),
    };
    // A pin has no templates of its own: it only says which general style holds.
    if (spec.outcome === "style-pin") {
      const family = engineStyleFor(spec.styleToken);
      if (family === null) throw new Error(`${entry.file}: no general style for "${spec.styleToken}"`);
      return { ...head, family };
    }
    const { authorFormat, inText, numbering, bibliography, noAuthor, sourceTypes } = spec;
    return { ...head, ...bare({ authorFormat, inText, numbering, bibliography, noAuthor, sourceTypes }) };
  });
  const { sha } = read(new URL("packages/lekta/LEKTA-PIN.json", root));
  return { format: "ductura-faculty-citation-styles-v1", lektaSha: sha, styles };
}

/** One style to a line, so a change of one faculty is a change of one line. */
export const serialise = ({ styles, ...head }) =>
  `${JSON.stringify(head).slice(0, -1)},"styles":[\n${styles.map((style) => JSON.stringify(style)).join(",\n")}\n]}\n`;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const data = convert();
  const text = serialise(data);
  if (process.argv.includes("--provjeri")) {
    if (readFileSync(target, "utf8") !== text) {
      console.error("hr-faculties.json differs from the pinned Lekta; run node scripts/stilovi-lekta/convert.mjs");
      process.exit(1);
    }
  } else writeFileSync(target, text);
  const pins = data.styles.filter((style) => style.family);
  console.log(`${data.styles.length} styles of ${new Set(data.styles.map((s) => s.facultyId)).size} institutions`);
  console.log(`own templates: ${data.styles.length - pins.length}; general style only: ${pins.length}`);
  console.log(`not carried over: ${[...PROOF].join(", ")}`);
  console.log(`general styles: ${pins.map((s) => `${s.id}=${s.family}`).join(" ")}`);
}
