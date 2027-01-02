// PRAZ-36: Latin names of species are set in italics, the genus with a capital and the species in lower case. Advice
// only. The names are a short closed list, so that ordinary pairs of words are never taken for one; a name that is
// not on the list is not looked at.
import type { Node } from "@tiptap/pm/model";

const SPECIES = `Homo sapiens|Homo erectus|Homo neanderthalensis|Pan troglodytes|Pan paniscus|Gorilla gorilla|Mus musculus
|Rattus norvegicus|Canis lupus|Canis familiaris|Felis catus|Ursus arctos|Lynx lynx|Vulpes vulpes|Sus scrofa|Bos taurus
|Ovis aries|Capra hircus|Equus caballus|Gallus gallus|Danio rerio|Xenopus laevis|Salmo trutta|Thunnus thynnus
|Tursiops truncatus|Caretta caretta|Proteus anguinus|Gyps fulvus|Apis mellifera|Drosophila melanogaster
|Caenorhabditis elegans|Aedes albopictus|Escherichia coli|Staphylococcus aureus|Streptococcus pneumoniae
|Salmonella enterica|Listeria monocytogenes|Pseudomonas aeruginosa|Helicobacter pylori|Mycobacterium tuberculosis
|Bacillus subtilis|Clostridium difficile|Lactobacillus acidophilus|Saccharomyces cerevisiae|Candida albicans
|Aspergillus niger|Penicillium chrysogenum|Arabidopsis thaliana|Zea mays|Triticum aestivum|Hordeum vulgare
|Oryza sativa|Solanum tuberosum|Solanum lycopersicum|Vitis vinifera|Olea europaea|Quercus robur|Quercus petraea
|Fagus sylvatica|Pinus nigra|Pinus halepensis|Abies alba|Picea abies|Posidonia oceanica`.split("|").map((name) => name.trim());

const literal = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+");
// The full name and its short form ("E. coli").
const NAMES = SPECIES.flatMap((name) => [name, `${name[0]}. ${name.slice(name.indexOf(" ") + 1)}`]);
const FIND = new RegExp(`(?<![\\p{L}\\p{N}])(?:${[...new Set(NAMES)].map(literal).join("|")})(?![\\p{L}\\p{N}])`, "giu");
const PROPER = new Map(NAMES.map((name) => [name.toLowerCase(), name]));

/** A name as the text has it: the accepted writing, whether every letter is italic and whether the capitals are right. */
export type Taxon = { readonly name: string; readonly italic: boolean; readonly cased: boolean };

/** The names in one top-level block. Code is left alone. */
export function taxaOf(block: Node): Taxon[] {
  const out: Taxon[] = [];
  const read = (node: Node) => {
    let text = "";
    const upright: boolean[] = [];
    node.forEach((child) => {
      const part = child.isText ? child.text! : " ";
      const italic = child.marks.some((m) => m.type.name === "italic");
      const code = child.marks.some((m) => m.type.name === "code");
      for (let i = 0; i < part.length; i++) upright.push(!italic);
      text += code ? " ".repeat(part.length) : part;
    });
    for (const hit of text.matchAll(FIND)) {
      const written = hit[0].replace(/\s+/g, " ");
      const name = PROPER.get(written.toLowerCase())!;
      const italic = [...hit[0]].every((c, i) => /\s|\./.test(c) || !upright[hit.index + i]);
      // A heading or a caption set in capitals is a style, not a wrong writing of the name.
      out.push({ name, italic, cased: written === name || written === name.toUpperCase() });
    }
  };
  const visit = (node: Node) => {
    if (node.type.spec.code === true) return;
    if (node.isTextblock) read(node);
    else node.forEach(visit);
  };
  visit(block);
  return out;
}
