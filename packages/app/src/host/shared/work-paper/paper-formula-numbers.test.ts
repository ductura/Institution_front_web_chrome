// The numbers of block formulas on the sheet the replay and the comparison draw.
import { createElement } from "react";
import { prerender } from "react-dom/static";
import { expect, it } from "vitest";

import type { DocumentNodeV3 } from "@/domain/document";
import { FIXTURE_V4 } from "../../../../../editor-core/src/document/document/fixture-v4";
import { PaperSheet } from "./PaperSheet";
import { savedWork } from "./saved-work";

const id = (n: number) => `dddddddd-dddd-4ddd-8ddd-00000000000${n}`;
const nodes = savedWork(JSON.stringify({
  ...FIXTURE_V4, nodes: [
    { type: "paragraph", id: id(4), children: [{ type: "text", text: "Model.", marks: [] }] },
    ...[1, 2, 3].map((n) => ({ type: "formula", id: id(n), tex: `x_${n}` })),
  ],
}))!.nodes as DocumentNodeV3[];

async function numbers(gone?: ReadonlySet<string>) {
  const { prelude } = await prerender(createElement(PaperSheet, { label: "Rad", nodes, gone }));
  const out = await new Response(prelude).text();
  return [...out.matchAll(/data-number="([^"]*)"/g)].map((m) => m[1]);
}

it("numbers block formulas in order", async () => {
  expect(await numbers()).toEqual(["(1)", "(2)", "(3)"]);
});

it("gives a formula the work no longer has no number", async () => {
  expect(await numbers(new Set([id(2)]))).toEqual(["(1)", "(2)"]);
});
