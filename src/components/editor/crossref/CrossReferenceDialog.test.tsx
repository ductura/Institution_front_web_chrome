import { renderToStaticMarkup } from "react-dom/server";
import { Schema, type Node as ProseMirrorNode } from "@tiptap/pm/model";
import { expect, it } from "vitest";

import { CrossReferenceDialog } from "./CrossReferenceDialog";

const targetId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const otherId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const read = { mode: "read", anchor: null, targetId, onFollow() {}, onClose() {} } as const;
const schema = new Schema({
  nodes: {
    doc: { content: "block+" },
    heading: { group: "block", content: "text*", attrs: { nodeId: { default: null }, level: { default: 1 } } },
    paragraph: { group: "block", content: "text*", attrs: { nodeId: { default: null } } },
    text: {},
  },
});
const heading = (id: string, title: string) => schema.node("heading", { nodeId: id }, schema.text(title));
const work = (...blocks: ProseMirrorNode[]) => schema.node("doc", undefined, blocks);

it("shows the target's current number after it moves", () => {
  const target = heading(targetId, "Ogledno poglavlje");
  const other = heading(otherId, "Drugo ogledno poglavlje");
  const before = renderToStaticMarkup(<CrossReferenceDialog {...read} document={work(target, other)} />);
  const html = renderToStaticMarkup(<CrossReferenceDialog {...read}
    document={work(other, target)} />);
  expect(before).toContain("Poglavlje 1. Ogledno poglavlje");
  expect(html).toContain("Poglavlje 2. Ogledno poglavlje");
  expect(html).toContain("Idi na cilj");
});

it("shows a broken reference when the block becomes a paragraph", () => {
  const html = renderToStaticMarkup(<CrossReferenceDialog {...read}
    document={work(schema.node("paragraph", { nodeId: targetId }), heading(otherId, "Ogledno poglavlje"))} />);
  expect(html).toContain("Ono na što referenca upućuje više ne postoji.");
  expect(html).not.toContain("Idi na cilj");
});

it("offers first-level manuscript chapters only when the host includes them", () => {
  const title = "Sintetičko glavno poglavlje";
  const document = work(heading(targetId, title), heading(otherId, "Sintetičko drugo poglavlje"));
  const insert = {
    mode: "insert", document,
    onInsert: () => true, onClose() {},
  } as const;
  expect(renderToStaticMarkup(<CrossReferenceDialog {...insert} />)).not.toContain(title);
  const expanded = renderToStaticMarkup(<CrossReferenceDialog {...insert} includeFirstLevelChapters />);
  expect(expanded).toContain(title);
  expect(expanded).toContain("Sintetičko drugo poglavlje");
});

it("offers the click on the sheet only where the host answers for it", () => {
  const insert = { mode: "insert", includeFirstLevelChapters: true, onInsert: () => true, onClose() {}, document: work(heading(targetId, "Ogledno poglavlje")) } as const;
  expect(renderToStaticMarkup(<CrossReferenceDialog {...insert} onPick={() => {}} />)).toContain("Odaberi na listu");
  expect(renderToStaticMarkup(<CrossReferenceDialog {...insert} />)).not.toContain("Odaberi na listu");
  expect(renderToStaticMarkup(<CrossReferenceDialog {...insert} document={work(schema.node("paragraph"))} onPick={() => {}} />)).not.toContain("Odaberi na listu");
});
