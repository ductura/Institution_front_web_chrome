// F4-EDI-R05: the pure parts of the conflict decision. The dialog is JSX, which the unit project does not
// render; it is checked to be mounted from the sheet and to run only the three choices of the task.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it, vi } from "vitest";

import { messagesEn } from "@/lib/i18n/messages.en";
import { messagesHr } from "@/lib/i18n/messages.hr";

import { conflictParts, documentText, outcomeMessage, resolveConflict, shownFor } from "./conflict-resolution";

const source = (file: string) => readFileSync(fileURLToPath(new URL(file, import.meta.url)), "utf8");

describe("documentText", () => {
  it("joins the text of each block, blocks apart by a blank line", () => {
    const doc = { schemaVersion: 1, nodes: [
      { id: "a", type: "paragraph", children: [{ text: "Prvi " }, { text: "odlomak" }] },
      { id: "b", type: "paragraph", children: [{ text: "Drugi" }] },
    ] };
    expect(documentText(doc as never)).toBe("Prvi odlomak\n\nDrugi");
  });
  it("shows a citation's source and locator and the source records, so a difference in them is seen", () => {
    const doc = (locator: string, title: string) => ({ schemaVersion: 3, nodes: [
      { id: "a", type: "paragraph", children: [{ text: "Tvrdnja " }, { type: "citation", sourceId: "s1", locator }] },
    ], sources: [{ id: "s1", title }] });
    const a = documentText(doc("str. 4", "Ogledna knjiga") as never);
    expect(a).toContain("[s1, str. 4]");
    expect(a).toContain("Ogledna knjiga");
    expect(documentText(doc("str. 9", "Ogledna knjiga") as never)).not.toBe(a);
    expect(documentText(doc("str. 4", "Druga knjiga") as never)).not.toBe(a);
  });
  it("is empty for a document with no blocks", () => {
    expect(documentText({ schemaVersion: 1, nodes: [] } as never)).toBe("");
  });

  // KR-V4-WEB (review of web#1196): every content of a v4 work is shown, so a difference only there is seen.
  describe("a v4 work", () => {
    const P = "11111111-1111-4111-8111-111111111111";
    const T = "22222222-2222-4222-8222-222222222222";
    const text = (value: string) => ({ type: "text", text: value, marks: [] });
    const v4 = (over: { cover?: object; nodes?: object[] } = {}) => ({
      schemaVersion: 4, sources: [], ...over.cover ? { cover: over.cover } : {},
      nodes: over.nodes ?? [{ type: "paragraph", id: P, children: [text("Ogledni odlomak")] }],
    });
    const table = (rows: string[][], title?: string, source?: string) => ({
      type: "table", id: T, rows, header: true, stripes: false, landscape: false,
      ...title === undefined ? {} : { title }, ...source === undefined ? {} : { source },
    });
    const differs = (a: object, b: object) => {
      expect(documentText(a as never)).not.toBe(documentText(b as never));
      expect(conflictParts(documentText(a as never), documentText(b as never)).some((part) => part.kind !== "same")).toBe(true);
    };

    it("shows the rows of a table, its title and its source", () => {
      const doc = v4({ nodes: [table([["Godina", "Broj"], ["2025", "12"]], "Ogledna tablica", "Ogledni izvor")] });
      expect(documentText(doc as never)).toBe("Godina | Broj\n2025 | 12\nOgledna tablica\nOgledni izvor");
      differs(doc, v4({ nodes: [table([["Godina", "Broj"], ["2025", "13"]], "Ogledna tablica", "Ogledni izvor")] }));
      differs(doc, v4({ nodes: [table([["Godina", "Broj"], ["2025", "12"]], "Druga tablica", "Ogledni izvor")] }));
      differs(doc, v4({ nodes: [table([["Godina", "Broj"], ["2025", "12"]], "Ogledna tablica", "Drugi izvor")] }));
    });

    it("shows a block formula and an inline formula as $tex$", () => {
      const block = (tex: string) => v4({ nodes: [{ type: "formula", id: P, tex }] });
      expect(documentText(block("a^2 + b^2") as never)).toBe("$a^2 + b^2$");
      differs(block("a^2 + b^2"), block("a^2 - b^2"));
      const inline = (tex: string) => v4({ nodes: [{ type: "paragraph", id: P, children: [text("Vrijedi "), { type: "inlineFormula", tex }] }] });
      expect(documentText(inline("x = 1") as never)).toBe("Vrijedi $x = 1$");
      differs(inline("x = 1"), inline("x = 2"));
    });

    it("shows the cover as a block of its own, before the text", () => {
      const doc = v4({ cover: { study: "Ogledni studij", place: "Ogledni grad", date: "2026." } });
      expect(documentText(doc as never)).toBe("Ogledni studij\nOgledni grad\n2026.\n\nOgledni odlomak");
      differs(doc, v4({ cover: { study: "Ogledni studij", place: "Drugi grad", date: "2026." } }));
      differs(doc, v4());
    });

    it("shows the title and source of an image, and the language and caption of a code block", () => {
      const image = (title: string) => v4({ nodes: [{ type: "image", id: P, widthPercent: 50, align: "center", landscape: false, title, source: "Ogledni autor" }] });
      expect(documentText(image("Ogledna slika") as never)).toBe("Ogledna slika\nOgledni autor");
      differs(image("Ogledna slika"), image("Druga slika"));
      const code = (caption: string) => v4({ nodes: [{ type: "codeBlock", id: P, children: [text("x = 1")], language: "python", caption }] });
      expect(documentText(code("Ogledni ispis") as never)).toBe("x = 1\npython\nOgledni ispis");
      differs(code("Ogledni ispis"), code("Drugi ispis"));
    });

    it("shows the paragraphs of a box apart", () => {
      const doc = v4({ nodes: [{ type: "box", id: P, kind: "note", children: [
        { type: "paragraph", id: T, children: [text("Prvi")] }, { type: "paragraph", id: P, children: [text("Drugi")] },
      ] }] });
      expect(documentText(doc as never)).toBe("Prvi\nDrugi");
    });
  });
});

describe("conflictParts", () => {
  const sayOf = (kind: string, parts: ReturnType<typeof conflictParts>) =>
    parts.filter((part) => part.kind === kind).map((part) => part.text.trim());

  it("marks what only the server has as added and what only this device has as removed", () => {
    const parts = conflictParts("Moj ogledni uvod", "Uvod s drugog uređaja");
    expect(sayOf("removed", parts)).toEqual(["Moj", "ogledni", "uvod"]);
    expect(sayOf("added", parts)).toEqual(["Uvod", "s", "drugog", "uređaja"]);
    expect(sayOf("same", parts)).toEqual([]);
    const shared = conflictParts("Moj uvod ostaje", "Njihov uvod ostaje");
    expect(sayOf("same", shared)).toEqual(["uvod", "ostaje"]);
  });

  it("changes nothing for equal texts, and the parts read back as the server's text", () => {
    expect(conflictParts("isti tekst", "isti tekst").every((part) => part.kind === "same")).toBe(true);
    const parts = conflictParts("a b c d", "a x c y d");
    expect(parts.filter((part) => part.kind !== "removed").map((part) => part.text).join("")).toBe("a x c y d");
    expect(parts.filter((part) => part.kind !== "added").map((part) => part.text).join("")).toBe("a b c d");
  });

  it("shows a middle too large for a word table whole, still readable both ways", () => {
    const a = Array.from({ length: 2500 }, (_, i) => `a${i}`).join(" ");
    const b = Array.from({ length: 2500 }, (_, i) => `b${i}`).join(" ");
    const parts = conflictParts(`start ${a} end`, `start ${b} end`);
    expect(parts.filter((part) => part.kind !== "removed").map((part) => part.text).join("")).toBe(`start ${b} end`);
    expect(parts.filter((part) => part.kind !== "added").map((part) => part.text).join("")).toBe(`start ${a} end`);
  });
});

describe("the dialog's two choices", () => {
  it("offers exactly the owner's two choices, in both languages", () => {
    const hr = messagesHr.editor.conflictDialog;
    expect(hr.takeServer).toBe("Uzmi verziju s poslužitelja");
    expect(hr.keepLocal).toBe("Zadrži tekst s ovog uređaja");
    expect(messagesEn.editor.conflictDialog.takeServer).toBeTruthy();
    expect(messagesEn.editor.conflictDialog.keepLocal).toBeTruthy();
  });

  it("is mounted from the sheet only while the notice says conflict, and sends through the session", () => {
    const sheet = source("LocalDocument.tsx");
    expect(sheet).toContain("{value.conflict && notice === \"conflict\" ? <ConflictDialog offer={value.conflict} /> : null}");
    // Every choice takes the server's version first; the kept text is typed in after the load as an ordinary change.
    expect(sheet).toContain("evidence.adoptServer(true, only, keep ?? undefined)");
    expect(sheet).toContain("applyKeptDocument(editor, keep.document, sheet)");
    // A sticky load holds the lock and the session (review c.4712144263), or the dialog could read nothing.
    expect(sheet).toMatch(/if \(sticky\) \{\s+await new Promise<void>\(\(resolve\) => \{\s+release = resolve;/);
    const dialog = source("ConflictDialog.tsx");
    expect(dialog).toContain('choose("server")');
    expect(dialog).toContain('choose("mine")');
    expect(dialog).toContain('choose("both")');
    // No request of its own: the new commit goes out through the evidence session and its drain.
    expect(dialog).not.toMatch(/fetch\(|callMigrationRoute|\/api\//);
  });
});

describe("ED-86: what the dialog says when a choice did not apply", () => {
  for (const [language, t] of [["hr", messagesHr.editor.conflictDialog], ["en", messagesEn.editor.conflictDialog]] as const) {
    it(`${language}: done says nothing; refused, no answer and an ended sign-in each say their own cause`, () => {
      expect(outcomeMessage("done", t)).toBeUndefined();
      expect(outcomeMessage("refused", t)).toBe(t.refused);
      expect(outcomeMessage("unavailable", t)).toBe(t.failed);
      expect(outcomeMessage("signed-out", t)).toBe(t.signedOut);
      expect(new Set([t.refused, t.failed, t.signedOut]).size).toBe(3);
    });
  }

  it("an ended sign-in keeps the text and asks to sign in, never says the server is down", () => {
    const hr = messagesHr.editor.conflictDialog.signedOut;
    expect(hr).toMatch(/prijava istekla/);
    expect(hr).toMatch(/Tekst je ostao na uređaju/);
    expect(hr).not.toMatch(/ne odgovara/);
  });

  it("an ended sign-in while the server's version is read has its own sentence, not 'not available'", () => {
    for (const t of [messagesHr.editor.conflictDialog, messagesEn.editor.conflictDialog]) {
      expect(new Set([t.unavailable, t.signedOutRead, t.signedOut]).size).toBe(3);
    }
    expect(messagesHr.editor.conflictDialog.signedOutRead).toMatch(/Prijava je istekla/);
    expect(messagesHr.editor.conflictDialog.signedOutRead).toMatch(/Tekst ostaje na uređaju/);
  });
});

describe("ED-86: shownFor, the dialog's view of the server's version as it was read", () => {
  const doc = (text: string) => ({ schemaVersion: 1, nodes: [{ id: "a", type: "paragraph", children: [{ text }] }] }) as never;

  it("an ended sign-in shows signed-out, whatever the sheet holds", () => {
    expect(shownFor("signed-out", doc("Moj ogledni uvod"))).toEqual({ kind: "signed-out" });
    expect(shownFor("signed-out", null)).toEqual({ kind: "signed-out" });
  });

  it("no answer, or no sheet, shows unavailable", () => {
    expect(shownFor(null, doc("Moj ogledni uvod"))).toEqual({ kind: "unavailable" });
    expect(shownFor(doc("Uvod s drugog uređaja"), null)).toEqual({ kind: "unavailable" });
  });

  it("both versions show the difference", () => {
    const shown = shownFor(doc("Uvod s drugog uređaja"), doc("Moj ogledni uvod"));
    expect(shown.kind).toBe("ready");
  });
});

describe("ED-POB-16: resolveConflict, the order of a choice", () => {
  const mine = { schemaVersion: 1, nodes: [] } as never;
  const meta = {} as never;
  const run = (point: Awaited<ReturnType<Parameters<typeof resolveConflict>[1]["keepServer"]>>, local: never | null = mine) => {
    const order: string[] = [];
    const adopt = vi.fn(async () => { order.push("adopt"); return { kind: "adopted" as const, meta, keptOver: 3 }; });
    const keepServer = vi.fn(async () => { order.push("point"); return point; });
    return { order, adopt, keepServer, deps: { reviewedRevision: 6, local: () => local, keepServer, adopt } };
  };

  it("both: names the server's version first, then takes exactly that revision together with the local text", async () => {
    for (const kind of ["saved", "alreadySaved"] as const) {
      const { order, adopt, deps } = run({ kind, revision: 7 });
      expect(await resolveConflict("both", deps)).toBe("done");
      expect(order).toEqual(["point", "adopt"]);
      expect(adopt).toHaveBeenCalledWith(mine, 7);
    }
  });

  it("both: without a confirmed point nothing is taken, and a member who is not the holder is told so", async () => {
    for (const [kind, outcome] of [["signedOut", "signed-out"], ["unavailable", "unavailable"], ["noSavedRevision", "not-holder"]] as const) {
      const { adopt, deps } = run({ kind });
      expect(await resolveConflict("both", deps)).toBe(outcome);
      expect(adopt).not.toHaveBeenCalled();
    }
    const t = messagesHr.editor.conflictDialog;
    expect(outcomeMessage("not-holder", t)).toBe(t.notHolder);
    expect(t.notHolder).not.toMatch(/poslužitelj ne odgovara/);
  });

  it("both: an unreadable sheet makes no point, and a refused take stays refused", async () => {
    const unread = run({ kind: "saved", revision: 7 }, null);
    expect(await resolveConflict("both", unread.deps)).toBe("unavailable");
    expect(unread.order).toEqual([]);
    const { deps } = run({ kind: "saved", revision: 7 });
    expect(await resolveConflict("both", { ...deps, adopt: async () => ({ kind: "refused", code: "other_revision" }) })).toBe("refused");
  });

  it("server takes the latest revision without a checkpoint or a kept text", async () => {
    const { order, adopt, deps } = run({ kind: "saved", revision: 7 });
    expect(await resolveConflict("server", deps)).toBe("done");
    expect(order).toEqual(["adopt"]);
    expect(adopt).toHaveBeenCalledWith(null, undefined);
  });

  it("mine takes only the reviewed revision without a checkpoint and refuses an unseen change", async () => {
    const { order, adopt, deps } = run({ kind: "saved", revision: 7 });
    expect(await resolveConflict("mine", deps)).toBe("done");
    expect(order).toEqual(["adopt"]);
    expect(adopt).toHaveBeenCalledWith(mine, 6);
    const moved = vi.fn(async () => ({ kind: "refused" as const, code: "other_revision" }));
    expect(await resolveConflict("mine", { ...deps, adopt: moved })).toBe("refused");
    expect(moved).toHaveBeenCalledWith(mine, 6);
    expect(deps.keepServer).not.toHaveBeenCalled();
  });

  it("mine never falls back to the newest version for an invalid revision", async () => {
    const { deps, order } = run({ kind: "saved", revision: 7 });
    for (const reviewedRevision of [NaN, -1, 1.5]) {
      expect(await resolveConflict("mine", { ...deps, reviewedRevision })).toBe("unavailable");
    }
    expect(order).toEqual([]);
  });
});

describe("v5 conflict details", () => {
  const id = "11111111-1111-4111-8111-111111111111";
  const imageId = "22222222-2222-4222-8222-222222222222";
  const draft = (text = "Dva sata", paragraph = {}, image = {}) => ({
    schemaVersion: 5, sources: [], nodes: [
      { type: "paragraph", id, children: [{ type: "text", text, marks: [] }], ...paragraph },
      { type: "image", id: imageId, widthPercent: 50, align: "center", landscape: false, ...image },
    ],
  });
  const compare = (server: ReturnType<typeof draft>, device = draft()) => {
    const shown = shownFor(server as never, device as never);
    if (shown.kind !== "ready") throw new Error("expected ready");
    return shown;
  };
  it("shows alignment and indent relative to paragraph defaults", () => {
    expect(compare(draft(undefined, { align: "center", indent: 2 })).details).toEqual([
      { block: 1, field: "align", local: "left", server: "center" },
      { block: 1, field: "indent", local: "0", server: "2" },
    ]);
  });
  it("matches a moved image by id and keeps both its width and alternative text", () => {
    const server = draft(undefined, {}, { widthPercent: 75, alt: "Karta" });
    server.nodes.reverse();
    expect(compare(server).details).toEqual([
      { block: 2, field: "width", local: "50%", server: "75%" },
      { block: 2, field: "alt", local: "", server: "Karta" },
    ]);
  });
  it("distinguishes spaces even if the word comparison has no changes", () => {
    const shown = compare(draft("Dva  sata"));
    expect(shown.parts.every((part) => part.kind === "same")).toBe(true);
    expect(shown.details).toEqual([{ block: 1, field: "spacing", local: "Dva·sata", server: "Dva··sata" }]);
  });
  it("keeps the existing word comparison and skips unrelated blocks", () => {
    const server = draft("Tri sata", { indent: 2 });
    server.nodes[0]!.id = "33333333-3333-4333-8333-333333333333";
    expect(compare(server).parts.map((part) => part.kind)).toEqual(["added", "removed", "same"]);
    expect(compare(server).details).toEqual([]);
    expect(compare(draft()).details).toEqual([]);
  });
});
