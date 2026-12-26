import type { Node as PmNode } from "@tiptap/pm/model";
import { Transform } from "@tiptap/pm/transform";

import { FIXTURE_V4 } from "../../document/fixture-v4";
import goldenV3 from "../../document/golden-vectors-v3.json";
import goldenV5 from "../../document/golden-vectors-v5.json";
import type { AsyncEvidenceStepReplayerV2 } from "../evidence-replay-v2";
import type { EvidenceEvent } from "../evidence-segment-v2";
import { canonicalizeJcs, type JcsJsonValue } from "../jcs";
import { createBrowserEditStepsV1Replayer } from "./edit-steps-v1-browser-replayer";
import { EditStepReplayRefusal, removedRangeCanonical } from "./edit-steps-v1-rules";
import { createBrowserAcademicReplayer, mapStepAtoms } from "./edit-steps-versioned-browser-replayer";

/**
 * Random edits of a document of every record version, written as the steps an editor would record; some are meant to be
 * refused. The web's copy of the generator of Institution_server#2025. Synthetic only: invented ids and filler text.
 */

export const REPLAYERS: Readonly<Record<number, AsyncEvidenceStepReplayerV2<PmNode>>> = {
  1: createBrowserEditStepsV1Replayer(),
  2: createBrowserAcademicReplayer(2),
  3: createBrowserAcademicReplayer(3),
  4: createBrowserAcademicReplayer(4),
  5: createBrowserAcademicReplayer(5),
};
export const VERSIONS = [1, 2, 3, 4, 5] as const;

/** The tests give the hash: this file is scanned as product code, so it takes nothing from Node. */
type Hash = (text: string) => string;
export const eventOf = (steps: readonly unknown[]) => ({ sequence: 1, source: "editor", steps }) as unknown as EvidenceEvent;

/** How a refusal is told apart from another one. */
export const errorOf = (error: unknown): string => {
  const { name, message } = error as Error;
  return `${name}:${error instanceof EditStepReplayRefusal ? error.code : ""}:${message}`;
};

export const EDIT_KINDS = [
  "insert", "insert", "delete", "split", "join", "mark", "unmark", "retype", "attribute", "dropBlock", "copyBlock",
  "copyBlockUpperCase", "addBlock", "sourceSet", "sourceRemove", "coverSet", "outside", "forged",
] as const;
export type Edit = { readonly kind: (typeof EDIT_KINDS)[number]; readonly a: number; readonly b: number; readonly text: string };

const OTHER_HASH = "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08";
export const newId = (n: number) => `dddddddd-0000-4000-8000-${String(n % 1e6).padStart(12, "0")}`;
const MARKS: readonly (readonly [string, Record<string, unknown>?])[] = [
  ["bold"], ["italic"], ["underline"], ["strike"], ["sup"], ["imported"], ["link", { href: "https://example.org/a" }],
];

function change(tr: Transform, edit: Edit): void {
  const { doc } = tr;
  const { nodes, marks } = doc.type.schema;
  const at = edit.a % (doc.content.size + 1);
  const [from, to] = [at, edit.b % (doc.content.size + 1)].sort((x, y) => x - y) as [number, number];
  const index = edit.a % doc.childCount;
  let start = 0;
  for (let i = 0; i < index; i++) start += doc.child(i).nodeSize;
  const block = doc.child(index);
  const known = MARKS.filter(([name]) => marks[name]);
  const [markName, markAttrs] = known[edit.b % known.length]!;
  const mark = marks[markName]!.create(markAttrs);
  switch (edit.kind) {
    case "insert":
      tr.insert(at, doc.type.schema.text(edit.text, doc.resolve(at).marks()));
      return;
    case "forged":
      tr.delete(at, Math.min(at + 2, doc.content.size));
      return;
    case "delete":
      tr.delete(from, Math.min(to, from + 12));
      return;
    case "split":
      tr.split(at, 1, [{ type: nodes.paragraph!, attrs: { nodeId: null } }]);
      // One in four stays without an id, as a client in error would leave it.
      if (edit.b % 4 === 0) return;
      tr.doc.forEach((child, pos) => {
        if (child.attrs.nodeId === null) tr.setNodeAttribute(pos, "nodeId", newId(edit.b));
      });
      return;
    case "join":
      tr.join(start);
      return;
    case "mark":
      tr.addMark(from, to, mark);
      return;
    case "unmark":
      tr.removeMark(from, to, mark);
      return;
    case "retype": {
      const type = [nodes.heading, nodes.quote, nodes.bulletItem, nodes.paragraph][edit.b % 4]!;
      const level = type.spec.attrs?.level ? { level: 1 + (edit.b % 2) } : {};
      tr.setBlockType(start + 1, start + 1, type, { nodeId: block.attrs.nodeId, ...level });
      return;
    }
    case "attribute": {
      const values = { align: ["center", "right", null], indent: [0, 1, 2, null], level: [1, 2], title: ["Naslov", null] };
      const attrs = Object.entries(values).filter(([name]) => name in block.attrs).map(([name, list]) => [name, list[edit.b % list.length]]);
      tr.setNodeMarkup(start, null, { ...block.attrs, ...Object.fromEntries(attrs) });
      return;
    }
    case "dropBlock":
      tr.delete(start, start + block.nodeSize);
      return;
    case "copyBlock":
    case "copyBlockUpperCase": {
      // The new block and then its id, as the format writes them; the id repeats one that is there.
      const id = String(block.attrs.nodeId);
      tr.insert(doc.content.size, nodes.paragraph!.create({ nodeId: null }));
      tr.setNodeAttribute(doc.content.size, "nodeId", edit.kind === "copyBlock" ? id : id.toUpperCase());
      return;
    }
    case "addBlock":
      tr.insert(start, nodes.paragraph!.create({ nodeId: null }, edit.text ? doc.type.schema.text(edit.text) : null));
      tr.setNodeAttribute(start, "nodeId", newId(edit.b));
      return;
  }
}

type Source = { id: string };

function sourceStep(doc: PmNode, edit: Edit, sha256: Hash): unknown {
  const sources = (doc.attrs.sources ?? []) as readonly Source[];
  const old = sources[edit.a % (sources.length + 1)];
  const removedSha256 = old && sha256(canonicalizeJcs(old));
  if (edit.kind === "sourceRemove") return { stepType: "sourceRemove", sourceId: old?.id ?? newId(1), removedSha256 };
  const author = { kind: "person", family: "Prezime", given: "Ime" };
  const source = old
    ? { ...old, year: 1990 + (edit.b % 30) }
    : { id: newId(edit.b), authors: [author], year: 2020, title: "Izvor", type: "book", place: "Zagreb", publisher: "Nakladnik" };
  return { stepType: "sourceSet", source, ...(old && { removedSha256 }) };
}

function coverStep(doc: PmNode, edit: Edit, sha256: Hash): unknown {
  const old = doc.attrs.cover as JcsJsonValue | undefined;
  const removed = old ? { removedSha256: sha256(canonicalizeJcs(old)) } : {};
  const cover = FIXTURE_V4.cover as object;
  return { stepType: "coverSet", ...(edit.b % 3 > 0 && { cover: { ...cover, place: `Mjesto ${edit.b % 7}` } }), ...removed };
}

/** A step as a client sends it: JSON, without undefined fields. */
const asRecorded = (step: unknown) => JSON.parse(JSON.stringify(step)) as unknown;

/** The steps of `edit` on `doc`, or `null` where the edit has no meaning there. */
export function stepsOf(version: number, doc: PmNode, edit: Edit, sha256: Hash): unknown[] | null {
  if (edit.kind === "outside") return [{ stepType: "replace", from: 9_000_000, to: 9_000_000 }];
  if (edit.kind === "sourceSet" || edit.kind === "sourceRemove") return [asRecorded(sourceStep(doc, edit, sha256))];
  if (edit.kind === "coverSet") return [asRecorded(coverStep(doc, edit, sha256))];
  const tr = new Transform(doc);
  try {
    change(tr, edit);
    if (tr.steps.length === 0) return null;
    return tr.steps.map((step, i) => {
      const json = step.toJSON() as Record<string, unknown>;
      if (version > 1 && json.slice) json.slice = mapStepAtoms(doc.type.schema, json.slice, false);
      const [from, to] = [json.from as number, json.to as number];
      if (json.stepType === "replace" && to > from && json.structure !== true) {
        json.removedSha256 = edit.kind === "forged" ? OTHER_HASH : sha256(removedRangeCanonical(tr.docs[i]!, from, to));
      }
      return asRecorded(json);
    });
  } catch (error) {
    // ProseMirror refuses an edit with a range or transform error; a type error is a mistake in this file.
    if (error instanceof TypeError) throw error;
    return null;
  }
}

const P = [1, 2, 3].map((n) => `cccccccc-0000-4000-8000-00000000000${n}`);
const SOURCE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const text = (value: string) => ({ type: "text", text: value, marks: [] });
const START_V1 = {
  schemaVersion: 1,
  nodes: [
    { type: "paragraph", id: P[0], children: [text("Prvi 😀 odlomak.")] },
    { type: "heading", id: P[1], level: 2, children: [text("Naslov 😀")] },
    { type: "bulletItem", id: P[2], children: [text("Stavka")] },
  ],
};
const START_V2 = {
  schemaVersion: 2,
  nodes: [
    { type: "paragraph", id: P[0], children: [text("Prvi "), { type: "citation", sourceId: SOURCE, locator: "str. 12" }] },
    { type: "heading", id: P[1], level: 2, children: [text("Naslov 😀")] },
    { type: "quote", id: P[2], children: [text("Navod.")] },
  ],
  sources: [{ id: SOURCE, authors: [{ kind: "person", family: "Prezime", given: "Ime" }], year: 2020, title: "Izvor 1", type: "book", place: "Zagreb", publisher: "Nakladnik" }],
};
const values = (golden: readonly { value: unknown }[]) => golden.map(({ value }) => value);

/** Documents a work starts from, by version; from v3 on the golden ones. */
export const STARTS = {
  1: [START_V1], 2: [START_V2], 3: values(goldenV3.documentsV3), 4: [FIXTURE_V4], 5: values(goldenV5.documentsV5),
} as unknown as Readonly<Record<number, readonly JcsJsonValue[]>>;
