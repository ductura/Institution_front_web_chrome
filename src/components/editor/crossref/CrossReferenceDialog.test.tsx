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

it("lists a broken reference with the words before it, and only where it can be repaired", () => {
  const linked = new Schema({
    nodes: {
      doc: { content: "block+" },
      heading: { group: "block", content: "text*", attrs: { nodeId: { default: null }, level: { default: 1 } } },
      paragraph: { group: "block", content: "inline*", attrs: { nodeId: { default: null } } },
      crossReference: { group: "inline", inline: true, atom: true, attrs: { targetId: {} } },
      text: { group: "inline" },
    },
  });
  const reference = (id: string) => linked.node("crossReference", { targetId: id });
  const document = linked.node("doc", undefined, [
    linked.node("heading", { nodeId: targetId }, linked.text("Ogledno poglavlje")),
    linked.node("paragraph", undefined, [linked.text("Vidi "), reference(targetId), linked.text(" i sintetički prikaz "), reference(otherId)]),
    linked.node("paragraph", undefined, [reference(otherId)]),
  ]);
  const insert = { mode: "insert", document, includeFirstLevelChapters: true, onInsert: () => true, onClose() {} } as const;
  const html = renderToStaticMarkup(<CrossReferenceDialog {...insert} onRepair={() => {}} />);
  expect(html).toContain("Pokvarena upućivanja");
  expect(html).toContain("Iza „Vidi i sintetički prikaz”");
  expect(html).toContain("Na početku odlomka");
  expect(renderToStaticMarkup(<CrossReferenceDialog {...insert} />)).not.toContain("Pokvarena upućivanja");
});
