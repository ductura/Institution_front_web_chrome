// ED-PRAVOPIS: the spelling check of the open work, shared by the host and "Prikaz ▾ → Pisanje".
import { describe, expect, it, vi } from "vitest";
import { Schema } from "@tiptap/pm/model";
import { EditorState } from "@tiptap/pm/state";

import { hitsOf, menuState, SpellingController, spellingPlugin } from "@/components/editor/spelling";
import { editorSpellingHr } from "@/components/editor/spelling/messages.hr";

import { spellingItems } from "../toolbar/view-menu";
import { activeSpelling, setActiveSpelling, spellingVersion, subscribeSpelling } from "./active-spelling";

const schema = new Schema({ nodes: { doc: { content: "paragraph+" }, paragraph: { content: "text*", group: "block" }, text: {} } });
const docOf = (text: string) => schema.node("doc", null, [schema.node("paragraph", null, [schema.text(text)])]);

const memory = (): Pick<Storage, "getItem" | "setItem"> => {
  const kept = new Map<string, string>();
  return { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, v) };
};

async function loaded(known: string[]): Promise<SpellingController> {
  const c = new SpellingController({ workId: "rad-1", storage: memory(), load: async () => ({ correct: (w) => known.includes(w), suggest: (w) => [`${w}a`] }) });
  await c.ensureLoaded();
  return c;
}

describe("active spelling", () => {
  it("shares the page's controller and tells the menu when it changes", async () => {
    const c = await loaded([]);
    const seen = vi.fn();
    const off = subscribeSpelling(seen);
    const before = spellingVersion();
    setActiveSpelling(c);
    expect(activeSpelling()).toBe(c);
    c.toggle();
    expect(spellingVersion()).toBeGreaterThan(before + 1);
    expect(seen).toHaveBeenCalled();
    off();
    setActiveSpelling(null, c);
    expect(activeSpelling()).toBeNull();
  });

  it("does not clear a newer controller when the old host leaves", async () => {
    const old = await loaded([]);
    const fresh = await loaded([]);
    setActiveSpelling(old);
    setActiveSpelling(fresh);
    setActiveSpelling(null, old);
    expect(activeSpelling()).toBe(fresh);
    setActiveSpelling(null, fresh);
  });
});

describe("spelling plugin on the live editor", () => {
  it("marks unknown words while writing and none in a read-only view", async () => {
    const c = await loaded(["dobar", "tekst"]);
    const writing = EditorState.create({ doc: docOf("dobar tekts"), plugins: [spellingPlugin(c, () => true)] });
    expect(hitsOf(writing).map((h) => h.word)).toEqual(["tekts"]);
    const reading = EditorState.create({ doc: docOf("dobar tekts"), plugins: [spellingPlugin(c, () => false)] });
    expect(hitsOf(reading)).toEqual([]);
  });
});

describe("Prikaz › Pisanje", () => {
  it("lists nothing without a check on the page", () => {
    expect(spellingItems(null, editorSpellingHr.next)).toEqual([]);
  });

  it("ticks Pravopis with its count and offers the next word only when one is marked", async () => {
    const c = await loaded(["dobar"]);
    const state = EditorState.create({ doc: docOf("dobar tekts"), plugins: [spellingPlugin(c, () => true)] });
    const editor = { state } as unknown as Parameters<typeof menuState>[1];
    const [toggle, next] = spellingItems(menuState(c, editor), editorSpellingHr.next);
    expect(toggle).toEqual({ id: "spellToggle", label: "✓ Pravopis (1 za pogledati)" });
    expect(next).toEqual({ id: "spellNext", label: "Sljedeća pravopisna pogreška", disabled: false });

    c.toggle();
    const [off, none] = spellingItems(menuState(c, null), editorSpellingHr.next);
    expect(off!.label).toBe("Pravopis (isključen)");
    expect(none!.disabled).toBe(true);
  });
});
