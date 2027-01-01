// A group of pictures is one figure, on the teacher's view and on the sheet as in the files (ED-POB-141).
import { createElement } from "react";
import { prerender } from "react-dom/static";
import { expect, it, vi } from "vitest";

import type { DocumentNodeV3 } from "@/domain/document";
import type { CanonicalDocumentV4, DocumentNodeV4 } from "../../../../../../editor-core/src/document/document/schema";
import { PaperSheet } from "../../../shared/work-paper/PaperSheet";
import V4Blocks from "./V4Blocks";

// The sheet reads a picture from the block the replay kept; here the block carries it.
vi.mock("@/components/replay/replay-view", async (original) => ({
  ...(await original<object>()),
  replayRichBlock: (node: { rich?: unknown }) => node.rich,
}));

const picture = (n: number, group?: object) => ({
  type: "image", id: `eeeeeeee-eeee-4eee-8eee-00000000000${n}`, widthPercent: 50, align: "center", landscape: false, title: `Ogled ${n}`, ...(group && { group }),
});
const group = { id: "eeeeeeee-eeee-4eee-8eee-000000000009", columns: 2 };
const nodes = [picture(1, group), picture(2, group), picture(3)];

async function numbers(element: Parameters<typeof prerender>[0]) {
  const { prelude } = await prerender(element);
  const out = (await new Response(prelude).text()).replace(/<!-- -->/g, "").replace(/<[^>]*>/g, " ");
  return [...out.matchAll(/Slika\s+([A-Z]?\d+)/g)].map((m) => m[1]);
}

it("gives both pictures of a group its number on the teacher's view", async () => {
  const document = { schemaVersion: 5, sources: [], nodes: nodes as unknown as DocumentNodeV4[] } as unknown as CanonicalDocumentV4;
  expect(await numbers(createElement(V4Blocks, { document }))).toEqual(["1", "1", "2"]);
});

it("does the same on the sheet", async () => {
  expect(await numbers(createElement(PaperSheet, { label: "Rad", nodes: nodes.map((rich) => ({ type: "paragraph", id: rich.id, children: [], rich })) as unknown as DocumentNodeV3[] }))).toEqual(["1", "1", "2"]);
});
