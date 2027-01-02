import { getSchema } from "@tiptap/core";
import { expect, it, vi } from "vitest";
import { createEditorExtensionsV2 } from "@/editor";
import { LEKTA, MAX_SOURCES } from "../../lekta/izvori/model";
import { sourceKey, type ReadResult } from "./read-source";
import { createOwnSources, type Deps } from "./store";

const schema = getSchema(createEditorExtensionsV2());
const documentOf = (...texts: string[]) => schema.nodeFromJSON({ type: "doc", attrs: { sources: [] },
  content: texts.map((text) => ({ type: "paragraph", content: text ? [{ type: "text", text }] : [] })) });
const SHARED = "ogledna rečenica o mjerenju protoka vode u gradskom vodovodu tijekom ljetnih mjeseci pokazuje stabilan rast potrošnje";
const file = (name: string, text = name) => new File([text], name, { lastModified: text.length });
const read = async (f: File): Promise<ReadResult> => ({ ok: true, source: { key: sourceKey(f), name: f.name, unit: "paragraph", read: 1, pages: null, parts: [{ n: 1, text: await f.text() }] } });
const idle: Deps["door"] = { analyze: () => new Promise(() => {}), cancel: vi.fn(() => true) };

it("compares with two sources of the same name and names the one that has the text", async () => {
  const store = createOwnSources({ read, door: LEKTA });
  await store.add([file("biljeske.txt", "Sasvim drugi sadržaj o prometu."), file("biljeske.txt", `${SHARED} prema podacima.`)]);
  expect(store.get().sources).toHaveLength(2);
  await store.compare(documentOf(`${SHARED} u svim četvrtima. Izmjereno je 77 kW.`));
  const outcome = store.get().outcome;
  expect(outcome).toMatchObject({ kind: "done", matches: [{ source: 1, block: 0 }], numbers: [{ raw: "77 kW" }] });
});

it("does not add the same file twice, and says which file did not fit on the list", async () => {
  const store = createOwnSources({ read, door: idle });
  const files = Array.from({ length: MAX_SOURCES }, (_, i) => file(`i${i}.txt`));
  await store.add([...files, files[0]!, file("viska.txt")]);
  expect(store.get().sources).toHaveLength(MAX_SOURCES);
  expect(store.get().failures).toEqual([{ name: "viska.txt", reason: "tooMany" }]);
});

it("forgets everything at a sign-out, also a file that was being read", async () => {
  let finish = (_: ReadResult) => {};
  const store = createOwnSources({ read: () => new Promise((resolve) => { finish = resolve; }), door: idle });
  const adding = store.add([file("a.txt"), file("b.txt")]);
  await vi.waitFor(() => expect(store.get().reading).toBe("a.txt"));
  store.clear();
  finish(await read(file("a.txt")));
  await adding;
  expect(store.get()).toEqual({ sources: [], failures: [], reading: null, comparing: false, outcome: null });
});

it("drops the result of a comparison that was stopped or ended by a sign-out", async () => {
  for (const end of ["stop", "clear"] as const) {
    let finish = () => {};
    const door = { cancel: vi.fn(() => true), analyze: async (...args: Parameters<typeof LEKTA.analyze>) => { await new Promise<void>((r) => { finish = r; }); return LEKTA.analyze(...args); } };
    const store = createOwnSources({ read, door });
    await store.add([file("a.txt", SHARED)]);
    const running = store.compare(documentOf(SHARED));
    expect(store.get().comparing).toBe(true);
    store[end]();
    finish();
    await running;
    expect(door.cancel).toHaveBeenCalledOnce();
    expect(store.get().comparing).toBe(false);
    expect(store.get().outcome).toEqual(end === "stop" ? { kind: "stopped" } : null);
  }
});

it("says that there is no text yet, that it took too long, and that it failed", async () => {
  const outcomeOf = async (error: Error, ...texts: string[]) => {
    const store = createOwnSources({ read, door: { ...idle, analyze: async () => { throw error; } } });
    await store.add([file("a.txt")]);
    await store.compare(documentOf(...texts));
    return store.get().outcome?.kind;
  };
  expect(await outcomeOf(new Error("x"), "")).toBe("noWork");
  expect(await outcomeOf(new Error("Provjera traje predugo."), "Tekst.")).toBe("tooLong");
  expect(await outcomeOf(new Error("x"), "Tekst.")).toBe("failed");
});
