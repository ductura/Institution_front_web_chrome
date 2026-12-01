import { getSchema } from "@tiptap/core";
import { expect, it } from "vitest";

import { FIXTURE_V4, nid } from "../document/document/fixture-v4";
import type { CanonicalDocumentV4 } from "../document/document/schema";
import { crossReferenceTargets } from "./cross-references";
import { canonicalToTiptapV4 } from "./interop-v4";
import { createEditorExtensionsV4 } from "./schema";

const schema = getSchema(createEditorExtensionsV4());
const targetsOf = (document: CanonicalDocumentV4) =>
  crossReferenceTargets(schema.nodeFromJSON(canonicalToTiptapV4(document)));

it("labels every supported target from the v4 document and keeps the title readable", () => {
  const targets = targetsOf(FIXTURE_V4);
  expect(targets.map(({ group, text }) => [group, text])).toEqual([
    ["chapters", "poglavlje 1"], ["equations", "(1)"], ["listings", "Ispis 1"], ["boxes", "Teorem 1"],
    ["figures", "Tablica 1"], ["figures", "Slika 1"],
  ]);
  expect(targets[0]?.inPicker).toBe(false);
  expect(targets.find(({ text }) => text === "Tablica 1")?.label).toBe("Tablica 1. Kućno kompostiranje po gradovima");
});

it("renumbers independent targets after a move and omits the removed target by id", () => {
  const table = FIXTURE_V4.nodes.find((node) => node.type === "table")!;
  const image = FIXTURE_V4.nodes.find((node) => node.type === "image")!;
  const earlier = { ...table, id: nid("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb") };
  const doc = { ...FIXTURE_V4, nodes: [earlier, image, table] };
  const label = (document: CanonicalDocumentV4, id: string) => targetsOf(document).find((target) => target.id === id)?.text;
  expect(label(doc, table.id)).toBe("Tablica 2");
  expect(label(doc, image.id)).toBe("Slika 1");
  const moved = { ...doc, nodes: [table, image, earlier] };
  expect(label(moved, table.id)).toBe("Tablica 1");
  expect(label({ ...moved, nodes: [earlier, image] }, table.id)).toBeUndefined();
});

it("numbers boxes by kind and leaves proofs out of the list", () => {
  const theorem = FIXTURE_V4.nodes.find((node) => node.type === "box")!;
  const withKind = (kind: "definition" | "proof" | "theorem", serial: number) => ({
    ...theorem, id: nid(`cccccccc-cccc-4ccc-8ccc-${String(serial).padStart(12, "0")}`), kind,
  });
  const doc = { ...FIXTURE_V4, nodes: [theorem, withKind("definition", 1), withKind("proof", 2), withKind("theorem", 3)] };
  expect(targetsOf(doc).map(({ text }) => text)).toEqual(["Teorem 1", "Definicija 1", "Teorem 2"]);
});
