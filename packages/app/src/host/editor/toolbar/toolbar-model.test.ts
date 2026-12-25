import { describe, expect, it, vi } from "vitest";
import { editorToolbarHr } from "@ductura/ui";

import { TOOL_DESCRIPTIONS, TOOL_GROUPS } from "./tool-tip";
import { currentHeadingId, outlineEntries, progressWords, toolbarGroups, type ToolbarCommands, type ToolbarState } from "./toolbar-model";

const state: ToolbarState = { canUndo: true, canRedo: false, block: "heading2", bold: true, italic: false, bulletList: false, numberedList: false, quote: false, editable: true };
const run = (): ToolbarCommands => ({
  undo: vi.fn(), redo: vi.fn(), setBlock: vi.fn(), toggleBold: vi.fn(), toggleItalic: vi.fn(), toggleBulletList: vi.fn(), toggleNumberedList: vi.fn(), toggleQuote: vi.fn(),
});

describe("toolbarGroups", () => {
  it("carries every action of E§3.6 with names, in toolbar order", () => {
    const groups = toolbarGroups(state, run());
    const ids = groups.flatMap((g) => [...(g.choice?.options.map((o) => o.value) ?? []), ...g.actions.map((a) => a.id)]);
    expect(ids).toEqual(["undo", "redo", "paragraph", "heading1", "heading2", "heading3", "bold", "italic", "bulletList", "numberedList", "quote"]);
    expect(groups.map((g) => g.id)).toEqual(["history", "block", "text", "blocks"]);
    expect(groups.find((g) => g.id === "block")!.actions).toEqual([]);
  });
  it("names the keys of both lists and the quote", () => {
    const actions = toolbarGroups(state, run(), false).flatMap((group) => group.actions);
    const keys = (id: string) => actions.find((action) => action.id === id)!.shortcut;
    expect([keys("bulletList"), keys("numberedList"), keys("quote")]).toEqual(["Control+Shift+8", "Control+Shift+7", "Control+Shift+9"]);
  });
  it.each([[false, "Control+B"], [true, "Meta+B"]] as const)("uses the shared platform in toolbar hints", (mac, shortcut) => {
    const commands = run();
    const bold = toolbarGroups(state, commands, mac).flatMap((group) => group.actions).find((action) => action.id === "bold")!;
    expect(bold.shortcut).toBe(shortcut);
    bold.onSelect();
    expect(commands.toggleBold).toHaveBeenCalledOnce();
  });
  it("makes the style control the sample's button opening Stil odlomka when the host can open it (ED-OGL-12)", () => {
    const commands = { ...run(), openStyle: vi.fn() };
    const block = toolbarGroups(state, commands).find((g) => g.id === "block")!;
    expect(block.choice).toBeUndefined();
    expect(block.actions).toHaveLength(1);
    const button = block.actions[0]!;
    expect(button).toMatchObject({ label: editorToolbarHr.heading2, popup: "dialog", disabled: false });
    expect(button.visual).toBeTruthy();
    button.onSelect();
    expect(commands.openStyle).toHaveBeenCalledTimes(1);
    expect(commands.setBlock).not.toHaveBeenCalled();
    expect(toolbarGroups({ ...state, block: "paragraph" }, commands).find((g) => g.id === "block")!.actions[0]!.label).toBe(editorToolbarHr.paragraph);
    expect(toolbarGroups({ ...state, block: null }, commands).find((g) => g.id === "block")!.actions[0]!.label).toBe(editorToolbarHr.blockStyle);
    expect(toolbarGroups({ ...state, editable: false }, commands).find((g) => g.id === "block")!.actions[0]!.disabled).toBe(true);
  });
  it("follows the selection: pressed, and undo/redo only when there is something to undo", () => {
    const groups = toolbarGroups(state, run());
    const all = groups.flatMap((g) => g.actions);
    const get = (id: string) => all.find((a) => a.id === id)!;
    const choice = groups.find((g) => g.id === "block")!.choice!;
    expect(choice.value).toBe("heading2");
    expect(toolbarGroups({ ...state, block: "paragraph" }, run()).find((g) => g.id === "block")!.choice!.value).toBe("paragraph");
    expect(toolbarGroups({ ...state, block: null }, run()).find((g) => g.id === "block")!.choice!.value).toBeNull();
    expect(get("bold").pressed).toBe(true);
    expect(get("undo").disabled).toBe(false);
    expect(get("redo").disabled).toBe(true);
  });
  it("offers underline after italic only when the host supplies it, and follows selection and editability", () => {
    const toggleUnderline = vi.fn();
    const commands = { ...run(), toggleUnderline };
    const actions = toolbarGroups({ ...state, underline: true }, commands).find((g) => g.id === "text")!.actions;
    expect(actions.map((a) => a.id)).toEqual(["bold", "italic", "underline"]);
    const action = actions.find((a) => a.id === "underline")!;
    expect(action).toMatchObject({ label: "Podcrtano", pressed: true, disabled: false });
    expect(action.shortcut).toMatch(/^(Control|Meta)\+U$/u);
    action.onSelect();
    expect(toggleUnderline).toHaveBeenCalledOnce();
    const locked = toolbarGroups({ ...state, editable: false }, commands);
    expect(locked.flatMap((g) => g.actions).find((a) => a.id === "underline")?.disabled).toBe(true);
  });
  it("ED-OGL-17: offers Precrtano, Indeks, Eksponent and Ukloni oblikovanje after underline, only when the host supplies them", () => {
    const commands = { ...run(), toggleUnderline: vi.fn(), toggleStrike: vi.fn(), toggleSub: vi.fn(), toggleSup: vi.fn(), clearFormatting: vi.fn() };
    const actions = toolbarGroups({ ...state, strike: true, sub: false, sup: true, formatOff: { sub: true } }, commands).find((g) => g.id === "text")!.actions;
    expect(actions.map((a) => a.id)).toEqual(["bold", "italic", "underline", "strike", "sub", "sup", "clean"]);
    const get = (id: string) => actions.find((a) => a.id === id)!;
    expect(get("strike")).toMatchObject({ label: "Precrtano", pressed: true, disabled: false });
    expect(get("sub")).toMatchObject({ label: "Indeks", pressed: false, disabled: true });
    expect(get("sup")).toMatchObject({ label: "Eksponent", pressed: true, disabled: false });
    // Ukloni oblikovanje is a command, not a state: no aria-pressed, as the sample's updateTools.
    expect(get("clean")).toMatchObject({ label: "Ukloni oblikovanje", disabled: false });
    expect(get("clean").pressed).toBeUndefined();
    // No shortcut of their own: workspace.js binds none.
    expect(["strike", "sub", "sup", "clean"].map((id) => get(id).shortcut)).toEqual([undefined, undefined, undefined, undefined]);
    get("strike").onSelect(); get("sup").onSelect(); get("clean").onSelect();
    expect([commands.toggleStrike, commands.toggleSup, commands.clearFormatting].every((fn) => fn.mock.calls.length === 1)).toBe(true);
    // Only the commands given: a v4 work without strike gets Indeks and Eksponent.
    const v4 = toolbarGroups(state, { ...run(), toggleSub: vi.fn(), toggleSup: vi.fn() }).find((g) => g.id === "text")!.actions;
    expect(v4.map((a) => a.id)).toEqual(["bold", "italic", "sub", "sup"]);
    const locked = toolbarGroups({ ...state, editable: false }, commands).find((g) => g.id === "text")!.actions;
    expect(locked.filter((a) => ["strike", "sub", "sup", "clean"].includes(a.id)).every((a) => a.disabled)).toBe(true);
    // The tool tip and Prilagodi alate have a sentence and a group for each.
    for (const id of ["strike", "sub", "sup", "clean"]) {
      expect(TOOL_DESCRIPTIONS[id], id).toBeTruthy();
      expect(TOOL_GROUPS[id], id).toBe("Pisanje");
    }
  });
  it("is fully disabled while the work is not editable", () => {
    const groups = toolbarGroups({ ...state, editable: false }, run());
    expect(groups.flatMap((g) => g.actions).every((a) => a.disabled)).toBe(true);
    expect(groups.find((g) => g.id === "block")!.choice!.disabled).toBe(true);
  });
  it("calls the editor command of the button", () => {
    const commands = run();
    const groups = toolbarGroups(state, commands);
    const all = groups.flatMap((g) => g.actions);
    groups.find((g) => g.id === "block")!.choice!.onChange("heading3");
    all.find((a) => a.id === "quote")!.onSelect();
    expect(commands.setBlock).toHaveBeenCalledWith("heading3");
    expect(commands.toggleQuote).toHaveBeenCalledOnce();
  });
});

describe("outline", () => {
  it("numbers headings by level and resets the deeper counters", () => {
    const entries = outlineEntries([
      { id: "a", level: 1, title: "Uvod" }, { id: "b", level: 2, title: "Cilj" }, { id: "c", level: 2, title: "Metoda" },
      { id: "d", level: 3, title: "Uzorak" }, { id: "e", level: 1, title: "Rasprava" }, { id: "f", level: 2, title: "Prvo" },
    ]);
    expect(entries.map((e) => e.number)).toEqual(["1", "1.1", "1.2", "1.2.1", "2", "2.1"]);
  });
  it("finds the heading that holds the cursor", () => {
    const heads = [{ id: "a", pos: 0 }, { id: "b", pos: 50 }];
    expect(currentHeadingId(heads, 10)).toBe("a");
    expect(currentHeadingId(heads, 50)).toBe("b");
    expect(currentHeadingId(heads, -1)).toBeNull();
  });
});

describe("progressWords", () => {
  it("counts the body without footnotes", () => {
    expect(progressWords([{ kind: "paragraph", text: "jedan dva tri" }, { kind: "footnote", text: "a b c d" }])).toBe(3);
  });
});
