import type { Node as PmNode } from "@tiptap/pm/model";

import { figurePictures } from "./image-groups";
import { isCrossReferenceTarget, type NodeId } from "../document/document/schema";
import { APPENDIX_LABEL, captionNumbers } from "./appendix-numbers";
import { numberedHeadings } from "./chapter-numbers";
import { NODE_ID_ATTRIBUTE } from "./interop";

const blockTargets = {
  table: { group: "figures", prefix: "Tablica", title: "title" },
  image: { group: "figures", prefix: "Slika", title: "title" },
  formula: { group: "equations", prefix: "", title: "tex" },
  codeBlock: { group: "listings", prefix: "Ispis", title: "caption" },
} as const;
const boxLabels = {
  definition: "Definicija",
  theorem: "Teorem",
  lemma: "Lema",
  corollary: "Korolar",
  example: "Primjer",
  remark: "Napomena",
} as const;

export type CrossReferenceGroup = "chapters" | "figures" | "equations" | "listings" | "boxes";
export type CrossReferenceTarget = {
  id: NodeId;
  pos: number;
  group: CrossReferenceGroup;
  /** Derived inline text. Only the id belongs to the saved reference. */
  text: string;
  label: string;
  inPicker: boolean;
  /** The source of a formula, for the drawing beside its number; a list never shows it as text. */
  tex?: string;
};

/** Targets under the v3/v4 document contracts, with current positions and numbers. */
export function crossReferenceTargets(doc: PmNode): CrossReferenceTarget[] {
  const targets: CrossReferenceTarget[] = [];
  for (const { id, pos, number, title, level } of numberedHeadings(doc)) {
    if (!isCrossReferenceTarget(id)) continue;
    targets.push({
      // "Prilog A" says what it is on its own, as in the exports.
      id, pos, group: "chapters", text: number.startsWith(APPENDIX_LABEL) ? number : `poglavlje ${number}`,
      label: `${number}. ${title}`.trimEnd(), inPicker: level > 1,
    });
  }

  const counts = new Map<string, number>();
  const numbered = (key: string) => {
    const number = (counts.get(key) ?? 0) + 1;
    counts.set(key, number);
    return number;
  };
  const captions = captionNumbers();
  // ED-POB-141: a group of pictures is one figure. Every picture stays a target; only the first is offered.
  const figures = new Map(figurePictures(doc).map((picture) => [picture.pos, picture]));
  doc.forEach((node, pos) => {
    const type = node.type.name;
    const id = node.attrs[NODE_ID_ATTRIBUTE];
    if (type === "heading") captions({ type, ...node.attrs });
    if (type === "box") {
      const kind = node.attrs.kind as keyof typeof boxLabels;
      if (!Object.hasOwn(boxLabels, kind)) return;
      const text = `${boxLabels[kind]} ${numbered(kind)}`;
      if (isCrossReferenceTarget(id)) targets.push({ id, pos, group: "boxes", text, label: text, inPicker: true });
      return;
    }

    if (!Object.hasOwn(blockTargets, type)) return;
    const picture = figures.get(pos);
    const { group, prefix, title } = blockTargets[type as keyof typeof blockTargets];
    const number = picture ? picture.number : captions({ type })!.value;
    const text = type === "formula" ? `(${number})` : `${prefix} ${number}`;
    if (!isCrossReferenceTarget(id)) return;
    const value = picture?.group ? picture.group.title : node.attrs[title];
    const detail = typeof value === "string" ? value : "";
    if (group === "equations") targets.push({ id, pos, group, text, label: `Formula ${text}`, tex: detail, inPicker: true });
    else targets.push({ id, pos, group, text, label: detail ? `${text}. ${detail}` : text, inPicker: !picture?.index });
  });
  return targets;
}

export type BrokenCrossReference = {
  pos: number;
  /** The words just before the reference, so the author knows which one it is; empty where it opens a block. */
  before: string;
};

const CONTEXT = 40;

/** ED-POB-40: the references whose place no longer exists, in the order of the text. */
export function brokenCrossReferences(doc: PmNode): BrokenCrossReference[] {
  const known = new Set<unknown>(crossReferenceTargets(doc).map(({ id }) => id));
  const broken: BrokenCrossReference[] = [];
  doc.descendants((node, pos, block, index) => {
    if (node.type.name !== "crossReference" || known.has(node.attrs.targetId) || !block) return;
    let text = "";
    for (let i = 0; i < index; i++) text += block.child(i).isText ? block.child(i).text : " ";
    const words = text.replace(/\s+/g, " ").trim();
    broken.push({ pos, before: words.length > CONTEXT ? `…${words.slice(-CONTEXT).trimStart()}` : words });
  });
  return broken;
}
