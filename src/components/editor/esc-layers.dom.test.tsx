// @vitest-environment jsdom
// ED-OGL-23: one Esc, one layer, the innermost first, and the focus back at what opened it (sample app.js:211).
import { act, useEffect, useRef, useState, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Editor } from "@tiptap/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createEditorExtensionsV2 } from "@/editor";
import { Popover } from "@ductura/ui";

import { addEscFinal, escFree, openEscLayer, takeEsc, useEscLayer } from "./esc-layers";
import { togglesFocus } from "./layout-prefs/focus-mode";
import { enableBlockEscape, useSheetEsc } from "./use-sheet-esc";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** jsdom has neither a top layer nor the key's native `cancel`: the open modal dialogs are listed here. */
let modals: HTMLElement[] = [];
const cleanups: (() => void)[] = [];
const roots: Root[] = [];
beforeEach(() => {
  const all = document.querySelectorAll.bind(document);
  vi.spyOn(document, "querySelectorAll").mockImplementation(((selector: string) =>
    selector === "dialog:modal" ? modals : all(selector)) as typeof document.querySelectorAll);
});
afterEach(() => {
  act(() => { while (roots.length) roots.pop()!.unmount(); });
  while (cleanups.length) cleanups.pop()!();
  vi.restoreAllMocks();
  modals = [];
  document.body.innerHTML = "";
});

function esc(target: EventTarget = document.activeElement ?? document.body, init: KeyboardEventInit = {}): KeyboardEvent {
  const event = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true, ...init });
  act(() => { target.dispatchEvent(event); });
  return event;
}
function button(name: string): HTMLButtonElement {
  const el = document.createElement("button");
  el.textContent = name;
  document.body.append(el);
  return el;
}
/** A layer outside React: it is open until its close runs. */
function layer(name: string, closed: string[], options?: Parameters<typeof openEscLayer>[1]) {
  const gone = openEscLayer(() => { closed.push(name); gone(); }, options);
  cleanups.push(gone);
  return gone;
}
function render(node: ReactNode) {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  roots.push(root);
  act(() => root.render(node));
  return root;
}

describe("Esc layers", () => {
  it("closes one layer per press, the innermost first, and returns the focus to each opener", () => {
    const closed: string[] = [];
    const outerOpener = button("outer");
    outerOpener.focus();
    layer("popover", closed);
    const innerOpener = button("inner");
    innerOpener.focus();
    layer("menu", closed);
    button("item").focus();

    expect(esc().defaultPrevented).toBe(true);
    expect(closed).toEqual(["menu"]);
    expect(document.activeElement).toBe(innerOpener);
    esc();
    expect(closed).toEqual(["menu", "popover"]);
    expect(document.activeElement).toBe(outerOpener);
    expect(esc().defaultPrevented).toBe(false);
    expect(closed).toHaveLength(2);
  });

  it("closes a menu in a dialog first, then leaves the dialog its own Esc, and only then the layer under it", () => {
    const closed: string[] = [];
    layer("bubble", closed);
    const dialog = document.createElement("dialog");
    document.body.append(dialog);
    modals = [dialog];
    const field = document.createElement("textarea");
    document.body.append(field);
    field.focus();
    layer("menu in the dialog", closed);

    expect(esc(field).defaultPrevented).toBe(true);
    expect(closed).toEqual(["menu in the dialog"]);
    // The next press is the dialog's: its native cancel comes only when the key is not prevented.
    expect(esc(field).defaultPrevented).toBe(false);
    expect(closed).toHaveLength(1);
    modals = [];
    esc(document.body);
    expect(closed).toEqual(["menu in the dialog", "bubble"]);
  });

  it("does not let a Popover of the design system take the Esc of a dialog above it", () => {
    const closed = vi.fn();
    function Box() {
      const anchor = useRef<HTMLButtonElement>(null);
      useEscLayer(true, closed, { popover: true, returnTo: () => anchor.current });
      return <><button ref={anchor}>Radnje</button><Popover open anchor={anchor} label="Radnje" onClose={closed} floating={false} /></>;
    }
    render(<Box />);
    const dialog = document.createElement("dialog");
    document.body.append(dialog);
    modals = [dialog];
    expect(esc(dialog).defaultPrevented).toBe(false);
    expect(closed).not.toHaveBeenCalled();
    modals = [];
    esc(document.body);
    expect(closed).toHaveBeenCalledTimes(1);
    expect(document.activeElement?.textContent).toBe("Radnje");
  });

  it("leaves everything open while an input method composes, also under Safari's late key", () => {
    const closed: string[] = [];
    const step = vi.fn(() => true);
    cleanups.push(addEscFinal(step));
    const page = vi.fn();
    document.addEventListener("keydown", page, true);
    cleanups.push(() => document.removeEventListener("keydown", page, true));
    const gone = layer("menu", closed);
    esc(document.body, { isComposing: true });
    esc(document.body, { keyCode: 229 });
    expect(closed).toEqual([]);
    // A Popover listening on the document must not hear it either.
    expect(page).not.toHaveBeenCalled();
    gone();
    esc(document.body, { isComposing: true });
    expect(step).not.toHaveBeenCalled();
    esc(document.body);
    expect(step).toHaveBeenCalledTimes(1);
  });

  it("closes one layer only while the key is held", () => {
    const closed: string[] = [];
    layer("popover", closed);
    layer("menu", closed);
    esc();
    esc(document.body, { repeat: true });
    expect(closed).toEqual(["menu"]);
  });

  it("keeps the repeats of a held key from a dialog under the layer it closed", () => {
    const closed: string[] = [];
    cleanups.push(addEscFinal(() => false));
    modals = [document.createElement("dialog")];
    layer("menu in the dialog", closed);
    esc();
    expect(closed).toEqual(["menu in the dialog"]);
    // Prevented, the repeat brings no native cancel; a new press does.
    expect(esc(document.body, { repeat: true }).defaultPrevented).toBe(true);
    expect(esc().defaultPrevented).toBe(false);
  });

  it("gives a dialog the Esc before a background layer that stands behind it, also one opened after the dialog", () => {
    const closed: string[] = [];
    modals = [document.body.appendChild(document.createElement("dialog"))];
    layer("offer", closed, { background: true, behindDialogs: true });
    expect(esc().defaultPrevented).toBe(false);
    expect(closed).toEqual([]);
    modals = [];
    expect(esc().defaultPrevented).toBe(true);
    expect(closed).toEqual(["offer"]);
  });

  it("takes a background layer only when no control used the key, and before the final step", () => {
    const closed: string[] = [];
    const step = vi.fn(() => true);
    cleanups.push(addEscFinal(step));
    layer("find", closed, { background: true, returnTo: false });
    const field = button("reply");
    field.addEventListener("keydown", (event) => event.preventDefault(), { once: true });
    field.focus();
    esc(field);
    expect(closed).toEqual([]);
    esc(field);
    expect(closed).toEqual(["find"]);
    expect(step).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(field);
    esc(field);
    expect(step).toHaveBeenCalledTimes(1);
  });

  it("keeps the final step for an Esc nobody used, outside an open dialog", () => {
    const step = vi.fn(() => true);
    cleanups.push(addEscFinal(step));
    document.addEventListener("keydown", takeEsc);
    esc();
    document.removeEventListener("keydown", takeEsc);
    expect(step).not.toHaveBeenCalled();
    modals = [document.createElement("dialog")];
    esc();
    expect(step).not.toHaveBeenCalled();
    modals = [];
    expect(esc().defaultPrevented).toBe(true);
    expect(step).toHaveBeenCalledTimes(1);
  });

  it("keeps the stack right when a layer opens late or unmounts without closing", () => {
    const closed: string[] = [];
    function Late({ name, late = false }: { name: string; late?: boolean }) {
      const [open, setOpen] = useState(!late);
      useEffect(() => { setOpen(true); }, []);
      useEscLayer(open, () => { closed.push(name); setOpen(false); });
      return null;
    }
    render(<Late name="first" />);
    const second = render(<Late name="second" late />);
    act(() => second.unmount());
    esc();
    expect(closed).toEqual(["first"]);
    const event = esc();
    expect(closed).toEqual(["first"]);
    expect(event.defaultPrevented).toBe(false);
    expect(escFree(event)).toBe(true);
  });
});

describe("the end of the chain in the sheet", () => {
  const TEXT = "Ogledni tekst.";
  function sheet() {
    const place = document.createElement("div");
    document.body.append(place);
    const editor = new Editor({ element: place, extensions: createEditorExtensionsV2(),
      content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: TEXT }] }] } });
    cleanups.push(() => editor.destroy());
    return editor;
  }
  /** Focus mode as EditorPanelLayout keeps it, and the reading of EditorPageWork. */
  function Shell({ editor, startReading = false }: { editor: Editor; startReading?: boolean }) {
    const [reading, setReading] = useState(startReading);
    const [focus, setFocus] = useState(true);
    const [leave] = useState(() => () => setReading(false));
    useSheetEsc(editor as never, reading, leave);
    useEffect(() => {
      const key = (event: KeyboardEvent) => {
        if (!togglesFocus(event, focus, false)) return;
        takeEsc(event);
        setFocus(false);
      };
      document.addEventListener("keydown", key);
      return () => document.removeEventListener("keydown", key);
    }, [focus]);
    return <span data-shell={`${focus ? "focus" : "plain"} ${reading ? "reading" : "writing"}`} />;
  }
  const shell = () => document.querySelector("[data-shell]")!.getAttribute("data-shell");

  it("from the text goes out of focus mode, then out of the sheet, although ProseMirror prevents every Esc", () => {
    const editor = sheet();
    render(<Shell editor={editor} />);
    act(() => { editor.view.focus(); });
    expect(document.activeElement).toBe(editor.view.dom);
    expect(esc().defaultPrevented).toBe(true);
    expect(shell()).toBe("plain writing");
    expect(document.activeElement).toBe(editor.view.dom);
    esc();
    expect(document.activeElement).toBe(document.body);
    expect(editor.getText()).toBe(TEXT);
  });

  it("selects the current block only after focus and reading, then lets the writer leave", () => {
    const editor = sheet();
    render(<Shell editor={editor} startReading />);
    cleanups.push(enableBlockEscape(editor.view.dom));
    act(() => { editor.view.focus(); });
    esc();
    expect(shell()).toBe("plain reading");
    esc();
    expect(shell()).toBe("plain writing");
    expect(editor.state.selection.empty).toBe(true);
    esc();
    expect(editor.state.selection).toMatchObject({ from: 1, to: 1 + TEXT.length });
    expect(document.activeElement).toBe(editor.view.dom);
    expect(editor.getText()).toBe(TEXT);
    esc();
    expect(document.activeElement).toBe(document.body);
  });

  it("leaves Escape to the composing sheet even when the key itself has no IME flag", () => {
    const editor = sheet();
    render(<Shell editor={editor} />);
    const dom = editor.view.dom;
    cleanups.push(enableBlockEscape(dom));
    act(() => { editor.view.focus(); });
    esc(); // leave focus mode
    act(() => { dom.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true })); });
    expect(editor.view.composing).toBe(true);
    const before = editor.state.selection;
    const during = esc();
    expect(document.activeElement).toBe(dom);
    expect(during.defaultPrevented).toBe(false);
    act(() => { dom.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true })); });
    expect(editor.view.composing).toBe(false);
    expect(esc(dom, { isComposing: true }).defaultPrevented).toBe(false);
    expect(esc(dom, { keyCode: 229 }).defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(dom);
    expect(editor.state.selection.eq(before)).toBe(true);
    esc();
    expect(editor.state.selection).toMatchObject({ from: 1, to: 1 + TEXT.length });
    expect(editor.getText()).toBe(TEXT);
  });

  it("keeps an existing selection and removes the block shortcut on teardown", () => {
    const editor = sheet();
    render(<Shell editor={editor} />);
    const disable = enableBlockEscape(editor.view.dom);
    esc(document.body);
    act(() => { editor.view.focus(); editor.commands.setTextSelection({ from: 2, to: 5 }); });
    esc();
    expect(editor.state.selection).toMatchObject({ from: 2, to: 5 });
    disable();
    act(() => { editor.view.focus(); editor.commands.setTextSelection(3); });
    esc();
    expect(document.activeElement).toBe(document.body);
    expect(editor.state.selection.empty).toBe(true);
  });

  it("leaves focus mode before reading, one press each", () => {
    render(<Shell editor={sheet()} startReading />);
    expect(shell()).toBe("focus reading");
    esc(document.body);
    expect(shell()).toBe("plain reading");
    esc(document.body);
    expect(shell()).toBe("plain writing");
  });

  it("does not leave the text again on the Esc that brought the focus there from the toolbar", () => {
    const editor = sheet();
    render(<Shell editor={editor} />);
    esc(document.body);
    const tool = button("Podebljano");
    tool.addEventListener("keydown", () => editor.view.focus());
    tool.focus();
    esc(tool);
    expect(document.activeElement).toBe(editor.view.dom);
  });

  it("stays in the text when something in the sheet used the key", () => {
    const editor = sheet();
    render(<Shell editor={editor} />);
    esc(document.body);
    act(() => { editor.view.focus(); });
    const used = vi.fn(() => true);
    editor.view.setProps({ handleKeyDown: used });
    esc();
    expect(used).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(editor.view.dom);
  });
});
