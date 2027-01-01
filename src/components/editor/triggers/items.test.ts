import { describe, expect, it, vi } from "vitest";

import { getSchema } from "@tiptap/core";

import { FIXTURE_V4 } from "../../../../packages/editor-core/src/document/document/fixture-v4";
import { canonicalToTiptapV4 } from "../../../../packages/editor-core/src/editor/interop-v4";
import { createEditorExtensionsV4 } from "../../../../packages/editor-core/src/editor/schema";
import { findForbiddenTerms } from "../../../../scripts/forbidden-terms/terms";
import { blockedHere, moveItem, triggerAt, triggerItems, type Source } from "./items";
import { editorTriggersHr } from "./messages.hr";

describe("editor triggers", () => {
  it("finds only a standalone trigger immediately before the caret", () => {
    expect(triggerAt("A (@Ča", 12)).toEqual({ mode: "at", query: "Ča", from: 9, to: 12 });
    expect(triggerAt("/", 1)).toEqual({ mode: "slash", query: "", from: 0, to: 1 });
    expect(triggerAt("\uFFFC/po", 4)?.from).toBe(1);
    for (const text of ["ime@domena", "https://domena/put", "@a-b", "@petnaestznakova", "@upit "]) {
      expect(triggerAt(text, text.length), text).toBeNull();
    }
  });

  it("filters sources by word prefix, keeps page notes and passes the author's query through", () => {
    const cite = vi.fn();
    const addSource = vi.fn();
    const source: Source = { id: "demo", label: "Čavlović (2026)", title: "Ogledni izvor", search: "Ana Čavlović",
      notes: [{ id: "bilješka", page: "14", text: "Ogledna bilješka" }] };
    const items = triggerItems({ mode: "at", query: "ča", from: 0, to: 3 }, [source], { cite, addSource }, vi.fn());
    expect(items.map(({ label }) => label)).toEqual(["Čavlović (2026)", "Čavlović (2026), str. 14", "Dodaj novi izvor…"]);
    items[1]?.run?.();
    items[2]?.run?.();
    expect(cite).toHaveBeenCalledWith("demo", "14");
    expect(addSource).toHaveBeenCalledWith("Ča");
  });

  it("runs /podrijetlo through the host's command (ED-34, P2-9) and greys it without one", () => {
    const podrijetlo = vi.fn();
    const slash = { mode: "slash" as const, query: "podr", from: 0, to: 5 };
    const [given] = triggerItems(slash, [], { commands: { podrijetlo } }, vi.fn());
    expect(given).toMatchObject({ id: "podrijetlo", label: "/podrijetlo", disabled: false });
    given?.run?.();
    expect(podrijetlo).toHaveBeenCalledOnce();
    expect(triggerItems(slash, [], {}, vi.fn())[0]?.disabled).toBe(true);
  });

  it("runs /tablica through the host's command and greys it without one", () => {
    const tablica = vi.fn();
    const slash = { mode: "slash" as const, query: "tabl", from: 0, to: 5 };
    const [given] = triggerItems(slash, [], { commands: { tablica } }, vi.fn());
    expect(given).toMatchObject({ id: "tablica", label: "/tablica", disabled: false, hint: "s brojem i izvorom" });
    given?.run?.();
    expect(tablica).toHaveBeenCalledOnce();
    expect(triggerItems(slash, [], {}, vi.fn())[0]?.disabled).toBe(true);
  });

  it("keeps unavailable commands visible and cycles through usable entries only", () => {
    const items = triggerItems({ mode: "slash", query: "", from: 0, to: 1 }, [], {}, vi.fn());
    expect(items[0]).toMatchObject({ label: "/navod", disabled: true });
    expect(items.find(({ id }) => id === "tablica")?.disabled).toBe(true);
    // ED-03 (NF2-P5): a grey command says why, beside its name; an offered one does not.
    for (const item of items.filter(({ disabled }) => disabled)) expect(item.hint).toMatch(/ \((nije u pilotu(, dolazi s novom shemom teksta)?|uključuje se u Dodacima editora|sada nije dostupno)\)$/);
    // ED-24 (NF2-P25): /tablica and /slika say they wait for the new text schema; other grey commands do not.
    expect(items.find(({ id }) => id === "tablica")?.hint).toBe("s brojem i izvorom (nije u pilotu, dolazi s novom shemom teksta)");
    expect(items.find(({ id }) => id === "slika")?.hint).toBe("s brojem, naslovom i izvorom (nije u pilotu, dolazi s novom shemom teksta)");
    expect(items.find(({ id }) => id === "fusnota")?.hint).toBe("objašnjenje na dnu (nije u pilotu)");
    const offered = triggerItems({ mode: "slash", query: "", from: 0, to: 1 }, [], { cite: vi.fn() }, vi.fn());
    expect(offered.find(({ id }) => id === "navod")).toMatchObject({ disabled: false, hint: "isto kao @" });
    expect(moveItem(items, -1, 1)).toBe(1);
    expect(items[moveItem(items, 1, -1)]?.id).toBe("popis");
    expect(moveItem([{ id: "demo", label: "", hint: "", disabled: true }], -1, 1)).toBe(-1);
    expect(findForbiddenTerms(JSON.stringify(editorTriggersHr), "hr")).toEqual([]);
  });

  const found = (query: string) => triggerItems({ mode: "slash", query, from: 0, to: query.length + 1 }, [], {}, vi.fn()).map(({ id }) => id);

  it.each([
    ["bilješka", "fusnota"], ["biljeska", "fusnota"], ["tabela", "tablica"], ["jednadzba", "formula"], ["JEDNADŽBA", "formula"],
    ["kazalo", "sadržaj"], ["sadrzaj", "sadržaj"], ["kod", "kôd"], ["link", "poveznica"], ["literatura", "navod"], ["lista", "numerirano"],
    ["stranica", "prijelom"], ["odlomak", "tekst"], ["unutar", "uretku"], ["referenca", "navod"], ["crtez", "slika"],
  ])("NAR-3: /%s finds %s, with or without its signs", (query, id) => {
    expect(found(query)[0]).toBe(id);
  });

  it("puts the command named by the query before the ones that only know the word, and finds nothing for nonsense", () => {
    expect(found("naslov")).toEqual(["naslov", "naslovnica", "poglavlje", "potpoglavlje"]);
    expect(found("citat")[0]).toBe("citat");
    expect(found("xyz")).toEqual([]);
    expect(found("")).toEqual(Object.keys(editorTriggersHr.command));
  });

  // ED-POB-04, ED-POB-104: the "/" menu searches the same other names as "Svi alati".
  it.each([
    ["caption", "tablica"], ["footnote", "fusnota"], ["hyperlink", "poveznica"], ["bibliografija", "navod"],
    ["heading", "naslov"], ["toc", "sadržaj"], ["hiperveza", "poveznica"], ["simbol", "znak"], ["numbering", "numerirano"],
  ])("finds the Word and LibreOffice name /%s", (query, id) => {
    expect(found(query)).toContain(id);
  });

  it("does not list every insert for the word of the action", () => {
    for (const query of ["umetni", "insert"]) expect(found(query), query).toEqual([]);
  });

  it("knows an alias only for a command it has, and every name can be typed after the slash", () => {
    for (const id of Object.keys(editorTriggersHr.aliases)) expect(editorTriggersHr.command).toHaveProperty([id]);
    for (const name of [...Object.keys(editorTriggersHr.command), ...Object.values(editorTriggersHr.aliases).flat()]) {
      expect(triggerAt(`/${name}`, name.length + 1)?.query, name).toBe(name);
    }
  });

  it("NAR-7: says why an insert of the toolbar is grey", () => {
    const items = triggerItems({ mode: "slash", query: "", from: 0, to: 1 }, [], {}, vi.fn());
    expect(items.find(({ id }) => id === "formula")?.hint).toBe("u svom retku (sada nije dostupno)");
    expect(items.find(({ id }) => id === "kemija")?.hint).toContain("uključuje se u Dodacima editora");
    expect(items.find(({ id }) => id === "prijelom")?.hint).toBe("novi list u Wordu (sada nije dostupno)");
  });
});

describe("a command where the caret stands", () => {
  const schema = getSchema(createEditorExtensionsV4());
  const text = { type: "text", text: "Ogledni redak" };
  const at = (block: object, pos = 1) => schema.nodeFromJSON({ type: "doc", content: [block] }).resolve(pos);
  const plain = at({ type: "paragraph", content: [text] });
  const formula = at({ type: "paragraph", content: [text, { type: "inlineFormula", attrs: { tex: "x" } }] });
  const box = at({ type: "box", attrs: { kind: "definition" }, content: [{ type: "paragraph", content: [text] }] }, 2);

  it("offers every block in a plain paragraph", () => {
    for (const id of ["naslov", "poglavlje", "potpoglavlje", "citat", "tekst", "numerirano", "popis"] as const) expect(blockedHere(id, plain), id).toBeNull();
  });

  it("greys a heading in a paragraph with a formula and says why", () => {
    const [heading] = triggerItems({ mode: "slash", query: "naslov", from: 0, to: 7 }, [], {}, vi.fn(), formula);
    expect(heading).toMatchObject({ id: "naslov", disabled: true });
    expect(heading?.hint).toContain(editorTriggersHr.textOnly);
    expect(blockedHere("popis", formula)).toBeNull();
  });

  it("greys a change of the block in a box, and keeps the inserts", () => {
    for (const id of ["naslov", "citat", "numerirano", "popis"] as const) expect(blockedHere(id, box), id).toBe(editorTriggersHr.inBox);
    for (const id of ["provjera", "tekst"] as const) expect(blockedHere(id, box), id).toBeNull();
  });
});

describe("ED-POB-126: a place in the work after @", () => {
  const schema = getSchema(createEditorExtensionsV4());
  const doc = schema.nodeFromJSON(canonicalToTiptapV4(FIXTURE_V4));
  const start = (type: string) => {
    let found = -1;
    doc.descendants((node, pos) => { if (found < 0 && node.type.name === type) found = pos + 1; });
    return doc.resolve(found);
  };
  const paragraph = start("paragraph");
  const source: Source = { id: "demo", label: "Tablić (2026)", title: "Ogledni izvor", search: "Ana Tablić" };
  const ask = (query: string, at = paragraph, refer: ((id: string) => void) | undefined = vi.fn()) =>
    triggerItems({ mode: "at", query, from: 0, to: query.length + 1 }, [source], { refer }, vi.fn(), at);
  const labels = (query: string, at = paragraph) => ask(query, at).map(({ label }) => label);
  const id = (type: string) => FIXTURE_V4.nodes.find((node) => node.type === type)!.id;

  it("takes more words only after a kind of place", () => {
    for (const query of ["slika kompost", "Tablica 1", "poglavlje 1.2", "tablica ", "jednadzba 1", "kod 1"]) {
      const text = `Vidi @${query}`;
      expect(triggerAt(text, text.length), query).toEqual({ mode: "at", query, from: 5, to: text.length });
    }
    for (const text of ["@Marić kaže", "ime@slika kompost", "@slika jedan dva tri četiri"]) expect(triggerAt(text, text.length), text).toBeNull();
  });

  it("finds a place by its kind, number and caption, and writes the reference to it", () => {
    const refer = vi.fn();
    const [figure] = ask("slika kompost", paragraph, refer);
    expect(figure?.label).toBe("Slika 1. Kompostište u dvorištu");
    figure?.run?.();
    expect(refer).toHaveBeenCalledWith(id("image"));
    expect(labels("tablica 1")).toEqual(["Tablica 1. Kućno kompostiranje po gradovima"]);
    expect(labels("tablica 7")).toEqual([]);
  });

  it("treats a full kind as a filter even when another caption names it and the requested kind is absent", () => {
    const table = doc.nodeAt(start("table").pos - 1)!;
    const image = doc.nodeAt(start("image").pos - 1)!;
    const at = (nodes: typeof table[]) => schema.topNodeType.create(null, [paragraph.parent, ...nodes]).resolve(1);
    const wrongTable = table.type.create({ ...table.attrs, title: "Slika komposta" }, table.content);
    const wrongImage = image.type.create({ ...image.attrs, title: "Tablica komposta" }, image.content);
    const both = at([wrongTable, wrongImage]);
    expect(labels("slika kompost", both)).toEqual(["Slika 1. Tablica komposta"]);
    expect(labels("tablica kompost", both)).toEqual(["Tablica 1. Slika komposta"]);
    expect(labels("slika kompost", at([wrongTable]))).toEqual([]);
    expect(labels("slika", at([wrongTable]))).toEqual([editorTriggersHr.addSource]);
    expect(labels("kompost", both)).toEqual(["Tablica 1. Slika komposta", "Slika 1. Tablica komposta", editorTriggersHr.addSource]);
  });

  it("keeps the sources beside the places, a fully named kind first", () => {
    expect(labels("tablica")).toEqual(["Tablica 1. Kućno kompostiranje po gradovima", editorTriggersHr.addSource]);
    // The start of a word may be an author's name: Enter then cites the source, as before.
    expect(labels("tabl")).toEqual(["Tablić (2026)", "Tablica 1. Kućno kompostiranje po gradovima", editorTriggersHr.addSource]);
    // A word of the caption finds every place that carries it, in the order of the work.
    expect(labels("kućno")).toEqual(["1. Kućno kompostiranje", "Tablica 1. Kućno kompostiranje po gradovima", editorTriggersHr.addSource]);
  });

  it("cites the author whose name begins as a kind of place", () => {
    const author: Source = { id: "sliskovic", label: "Slišković (2026)", title: "Ogledni izvor", search: "Iva Slišković" };
    const found = triggerItems({ mode: "at", query: "sli", from: 0, to: 4 }, [author], { refer: vi.fn() }, vi.fn(), paragraph);
    expect(found.map(({ label }) => label).slice(0, 2)).toEqual(["Slišković (2026)", "Slika 1. Kompostište u dvorištu"]);
  });

  it("names a formula by its number, not by its source", () => {
    const [formula] = ask("formula 1");
    expect(formula?.label).toBe("Formula (1)");
    expect(formula?.tex).toBeTruthy();
  });

  it("stays a source list for a short query, in a heading and where references are not written", () => {
    for (const query of ["", "ta"]) expect(ask(query).some((item) => item.id.startsWith("target:")), query).toBe(false);
    expect(labels("slika kompost", start("heading"))).toEqual([]);
    expect(triggerItems({ mode: "at", query: "tablica", from: 0, to: 8 }, [], {}, vi.fn(), paragraph).map((item) => item.id)).toEqual(["add"]);
  });
});
