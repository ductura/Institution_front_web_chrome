// @vitest-environment jsdom
// ED-POB-129: the lists are offered only for a work with something to list, and never with a file without the marker.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import ListsChoice from "./ListsChoice";
import { oglAlatiHr } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const offers = vi.hoisted(() => vi.fn(async () => true));
vi.mock("../../../../../../src/client/work-export", () => ({ offersExportLists: offers }));
vi.mock("../../../../../../src/components/editor/LocalDocument.tsx", () => ({ useLocalDocumentId: () => "rad" }));

let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.replaceChildren(); offers.mockClear(); });

const editorOf = (...names: string[]) => ({
  state: { doc: { descendants: (visit: (node: { type: { name: string } }) => void) => names.forEach((name) => visit({ type: { name } })) } },
}) as never;

const show = async (editor: never, disabled = false) => {
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () => root!.render(createElement(ListsChoice, { editor, checked: true, disabled, onChange: () => {} })));
};
const box = () => document.querySelector<HTMLInputElement>("input[type=checkbox]");

describe("ED-POB-129: the choice of lists in the export window", () => {
  it("asks nothing and shows nothing for a work with nothing to list", async () => {
    await show(editorOf("paragraph", "heading"));
    expect(offers).not.toHaveBeenCalled();
    expect(box()).toBeNull();
  });

  it("is offered when the work has a formula", async () => {
    await show(editorOf("paragraph", "formula"));
    expect(box()?.checked).toBe(true);
    expect(document.body.textContent).toContain(oglAlatiHr.export.lists.note);
  });

  it("is off and says why beside a file without the colors of the marker", async () => {
    await show(editorOf("table"), true);
    expect(box()).toMatchObject({ checked: false, disabled: true });
    expect(document.body.textContent).toContain(oglAlatiHr.export.lists.notPlain);
  });

  it("says that the index of terms is not in the PDF", async () => {
    const marked = { type: { name: "text" }, marks: [{ type: { name: "indexTerm" } }] };
    await show({ state: { doc: { descendants: (visit: (node: unknown) => void) => visit(marked) } } } as never);
    expect(document.body.textContent).toContain(oglAlatiHr.export.indexWordOnly);
    expect(box()).toBeNull();
  });
});
